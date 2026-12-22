# Alarms, idle detection and hotkeys on KDE Plasma 6.8 (Wayland)

Research of 22 December 2026. Versions: KWin, Plasma and kscreenlocker 6.8.4, swayidle 1.9.1, libnotify 0.8.9, PipeWire 1.6.12, WirePlumber 0.5.19, Bun 1.4.4.

How each claim is marked:

- **[measured: VM]**: the virtual machine run in [measured.md](../measured.md).
- **[measured: sandbox]**: an isolated headless KWin and Plasma shell, with a silent virtual sound output and injected keys and mouse.
- **[read]**: seen in source code or a web page. File paths are inside that version's source.
- **[recalled]**: from memory, not checked. **[inferred]**: reasoning from the facts, not tested.

## Short answer

- **Eye alarm:** send a *critical* notification, play the sound yourself with `pw-play`, and close the notification by its number after 20 seconds. This is what `src/desktop.ts` does.
- **Is someone there:** the present method is wrong while a video plays. A video holds an *idle inhibitor* (a request not to treat the computer as idle). `swayidle` then reports neither stillness nor, in one case, the person's return.
- **Hotkey:** a `.desktop` file (the small file that describes an app to the desktop) with a default key. `Pause` and `Meta+Space` are free. It does not work on the lock screen.
- **Scheduler:** one long-running systemd user service. Not a browser tab.
- **Ready-made eye tools:** each has a problem on this setup. Building the eye part is reasonable.

## 1. Notifications

| Question | Answer | Mark |
|---|---|---|
| Normal urgency over full screen or in Do Not Disturb (DND) | Hidden | [measured: VM, sandbox] |
| Critical urgency in both | Shown. KWin stacks it in layer 7, above the full-screen window in layer 5 | [measured: sandbox]; `kwin src/window.cpp:536-572` [read] |
| On the lock screen | Neither shows | [measured: VM] |
| How long a normal one stays | Its requested time; Plasma's default is 5 s | [measured: VM]; `libnotificationmanager/kcfg/notificationsettings.kcfg` [read] |
| How long a critical one stays | Until closed. The requested time is forced to 0 | `libnotificationmanager/notification.cpp:560-566` [read]; [measured: VM] |
| Does full screen count as DND | Yes, by default | `kcfg/donotdisturbsettings.kcfg` [read]; [measured: sandbox] |
| Screen sharing, mirrored screens | Also turn DND on by default. Critical still shows by default | `xdg-desktop-portal-kde src/screencast.cpp`, the two kcfg files above [read]; not tested |

A user can turn off "critical notifications in Do Not Disturb"; then the alarm is hidden (`applets/notifications/global/Globals.qml:446-448` [read]).

**Closing.** `CloseNotification` with the number from `notify-send -p` works [measured: VM, sandbox]. So does sending SIGINT to a waiting `notify-send --wait` [measured: sandbox]. `--wait -t 2000` on a critical one does not close it: the program exits and the popup stays [measured: sandbox].

**Buttons and replies.** They vanish when the sending program leaves D-Bus (the desktop's message bus), so `notify-send -A` must stay running [measured: VM]; `libnotificationmanager/abstractnotificationsmodel.cpp:62-87` [read]. Inline reply (a text field in the popup) works [measured: VM]. A click normally closes the popup; the `resident` hint keeps it (`Globals.qml:619-642` [read]).

**History and hints.** Expired notifications stay in the history without buttons (`abstractnotificationsmodel.cpp:180-195` [read]). The `transient` hint asks to skip history ([spec](https://specifications.freedesktop.org/notification-spec/latest-single) [read]).

**Refusals.** Plasma rejects a notification identical to the previous one if it comes within 1 s (`libnotificationmanager/server_p.cpp:220-231` [read]; `notify-send` exit code 1 [measured: sandbox]).

**On-screen text** (the volume-style overlay, D-Bus `org.kde.osdService showText`) shows above everything, even in DND, but only for 1.8 s per call ([measured: sandbox]; `shell/qml/OsdItem.qml:19` [read]).

## 2. Sound

With a full-screen window Plasma turns DND on and **mutes the notification sound channel** (`Globals.qml:35-66` [read]). It unmuted it when the window closed [measured: sandbox].

| Sound path | No full screen | Full-screen window |
|---|---|---|
| Notification with a `sound-name` hint | Heard | **Silent** |
| `pw-play` (default role "Music") | Heard | **Heard** |
| `pw-play --media-role Notification` | Heard | **Silent** |

All [measured: sandbox], by recording the silent output. KDE's usual sound library, libcanberra, labels its sounds as event sounds (`libcanberra src/pulse.c:157-158` [read]), the same channel, so expect silence [inferred].

**Sleeping Bluetooth headset (not tested).** WirePlumber suspends an idle output after 5 s by default (`src/scripts/node/suspend-node.lua:133` [read]). PipeWire's Bluetooth output discards audio until the link is up again (`spa/plugins/bluez5/media-sink.c:2323-2329` [read]). So the start of a short sound may be lost [inferred]. The headset may also sleep on its own.

## 3. Is someone at the computer?

| Source | Result |
|---|---|
| D-Bus `GetSessionIdleTime` | Fails with "not supported" on Wayland: [measured: VM, sandbox]; `kscreenlocker interface.cpp:125-126` [read] |
| logind `IdleHint` | Stays "no" [measured: VM] |
| logind `LockedHint` | Turns "yes" on lock [measured: VM] |
| `ScreenSaver.ActiveChanged` signal | Sent on lock, on two object paths [measured: sandbox] |
| logind `PrepareForSleep` signal | swayidle listens to it (`main.c:482-491` [read]); not tested |
| Wayland `ext-idle-notify-v1`, version 2 | Offered by KWin [measured: VM, sandbox] |

### What goes wrong with a video

The protocol has two kinds of watcher. The **ordinary** one obeys inhibitors. The **input-only** one (new in version 2) looks only at keyboard and mouse. swayidle 1.9.1 uses the ordinary one for its timeouts (`main.c:578-595, 615, 656` [read]).

KWin's rules (`kwin src/idledetector.cpp:51-74` [read]): an inhibitor stops the countdown; input is ignored while it lasts; when it ends, the full countdown restarts.

Results with a 3 s timeout [measured: sandbox]. A Chromium video also blocked swayidle [measured: VM].

| Situation | Ordinary watcher and swayidle | Input-only watcher |
|---|---|---|
| No video, no input | Idle | Idle |
| Video playing, no input | **Never idle** | Idle |
| Video just closed | Idle 3 s after closing | Idle |
| Already idle, a video starts, mouse moves | **No "resumed"** | Resumed at once |
| Then the video closes and the mouse moves | Resumed | |

So there are two failures:

1. **The person leaves during a video.** No "still" ever arrives. The tracker counts them as present.
2. **Stillness, then a video starts by itself** (autoplay, an incoming call), then they return. No "moving" arrives until the video has stopped *and* they touch something. The tracker thinks they are away the whole time.

swayidle also removes its watchers, without sending "resume", when a program holds a logind idle lock (`main.c:252-280, 362-371` [read]).

### A better method

Use both watchers, in a small helper program. The sandbox did this with Python and pywayland [measured: sandbox].

- Input-only says active: present.
- Input-only says still, ordinary also idle: really still.
- Input-only says still, ordinary not idle: something like a video is playing. Count it as eyes on the screen.
- Each time input returns, create the ordinary watcher again, so it cannot stay stuck on "idle" [inferred from `idledetector.cpp`; not tested].
- For "did they stop typing during the 20 s?" use input-only.
- Treat a locked screen as away.

No method here can tell "watching a film" from "left the room with a film playing" [inferred].

## 4. Sleep, clocks and timers

Sleep was **simulated**: a small library loaded into each program moved the wall clock forward by one hour. A real suspend was not tried.

| Runtime | A 5 s timer across the one-hour "sleep" |
|---|---|
| Bun 1.4.4 | Fired after 5 s of awake time; `Date.now()` had advanced 3605 s |
| Node 24.22.3 | Same |
| Python 3.14.10 (`asyncio.sleep`) | Same |

All [measured: sandbox]. So a 1 s tick that compares `Date.now()` with the last tick detects sleep. That is what `alarms.ts` does.

### Background browser tabs

About 8 minutes per browser, tab hidden behind another, on a virtual X screen [measured: sandbox].

| Timer | Chromium 158 | Firefox 161 |
|---|---|---|
| Repeating 1 s | Normal for about 60 s after hiding, then **every 60 s** | 1 s throughout |
| Chain of 5 s timeouts | Normal for about 60 s, then **every 60 s** | 5 s throughout |
| 1 s timer in a Web Worker (a background thread) | 1 s throughout | 1 s throughout |
| One 240 s timeout set at load | 580 ms late | 504 ms late |

[Chrome's article](https://developer.chrome.com/blog/timer-throttling-in-chrome-88) gives 5 minutes before this heavy slowing [read]; Chromium 158's source uses 60 s for pages that have finished loading (`scheduler/common/features.h` [read]). With Energy Saver on, Chrome may also freeze a tab hidden and silent for over 5 minutes that uses much CPU ([article](https://developer.chrome.com/blog/freezing-on-energy-saver) [read]; not tested). A tab can also be closed or discarded, so alarms belong in the service [inferred].

## 5. Hotkeys

- A `.desktop` file in `share/applications` with `X-KDE-Shortcuts` (on the main entry and its Actions) is registered at login [measured: VM].
- Added to `~/.local/share/applications` during a session, it was not noticed until a `doRegister` D-Bus call. The exact command is in [measured.md](../measured.md) [measured: VM].
- `share/kglobalaccel`: a file with only an Action shortcut was not registered [measured: VM]. A main-entry shortcut there was [measured: sandbox].
- A system-wide `kglobalshortcutsrc` was ignored [measured: sandbox].
- On NixOS without Home Manager: install the `.desktop` file as a system package [inferred from the above].
- A command shortcut added in System Settings is also a `.desktop` file, marked `X-KDE-GlobalAccel-CommandShortcut` (`plasma-desktop kcms/keys/globalaccelmodel.cpp:120` [read]).
- The other route, the XDG GlobalShortcuts portal, shows a dialog the user must accept (`xdg-desktop-portal-kde src/globalshortcuts.cpp:304-329` [read]).
- **Conflicts:** if two entries claim one key, only the earliest registered gets it (`kglobalacceld src/globalshortcutsregistry.cpp:346-355` [read]; not tested).
- **Lock screen:** `Pause` did nothing while locked [measured: sandbox].
- **Speed:** command ran 282 ms after the key press [measured: sandbox].

| Keys | Status |
|---|---|
| `Pause`, `Meta+F8`, `Meta+F11`, `Meta+F12` | Free [measured: VM] |
| `Meta+Space` | Free and worked [measured: sandbox] |
| `Meta+F1`-`F7`, `F9`, `F10`, `Meta+1`-`9`, `Meta+W/T/G/D/A/Q/V/B/L` | Taken by default [measured: VM] |

`Meta+Space` is easy with one hand; many laptops have no `Pause` key [recalled].

## 6. Running it under systemd

`graphical-session.target` (systemd's "the desktop is up" marker) becomes active after Plasma's splash screen. By then the user services have `WAYLAND_DISPLAY`, `DISPLAY` and `XDG_CURRENT_DESKTOP` [measured: VM].

Proposed unit [inferred; not tested as a unit]:

```ini
[Unit]
PartOf=graphical-session.target
After=graphical-session.target
StartLimitIntervalSec=0

[Service]
ExecStart=<bun> <tracker entry file>
Restart=on-failure
RestartSec=5

[Install]
WantedBy=graphical-session.target
```

- `PartOf` stops it at logout; `WantedBy` starts it at the next login.
- `StartLimitIntervalSec=0` means systemd never gives up restarting.
- **Set the service's program search path.** NixOS gives a service a short default one [recalled]. Add `libnotify`, `swayidle`, `pipewire` and a shell: swayidle runs its commands through `sh` (`main.c:156-157` [read]). `desktop.ts` only logs a missing program, so the failure would be quiet.
- A NixOS rebuild restarts user units whose definition changed (`switch-to-configuration-ng src/main.rs` [read]). A code edit alone would not [inferred].

A systemd timer every 20 minutes does not fit: the count depends on presence, and buttons need a running sender [inferred].

## 7. Ready-made eye-break tools

| Tool (version in nixpkgs) | Problems |
|---|---|
| Safe Eyes 3.5.0 | Its Wayland idle module fails to import with pywayland 0.4.19 [measured: sandbox], [#906](https://github.com/slgobinath/safeeyes/issues/906), fixed upstream. Open: freezes daily on GNOME ([#911](https://github.com/slgobinath/safeeyes/issues/911)), crashes before the break screen ([#806](https://github.com/slgobinath/safeeyes/issues/806)). On KDE it skips breaks while DND is on, which includes full screen [read] |
| Stretchly 1.19.0 | Idle detection on Wayland returned zero ([#1261](https://github.com/hovancik/stretchly/issues/1261), open). [Releases](https://github.com/hovancik/stretchly/releases) list a fix in 1.21.0, newer than the package. Its README also lists a multi-screen placement problem and it pauses in DND [read] |
| RSIBreak 0.13.0 | Asks "how long idle?" (`src/rsiidletime.cpp`), which the Wayland plugin cannot answer and returns 0 (`kidletime src/plugins/wayland/poller.cpp:185-188`). [Bug 422033](https://bugs.kde.org/show_bug.cgi?id=422033) is open [read] |

Workrave is also packaged; it was not examined.

## What to adopt

1. Critical notification, own sound with `pw-play`, close by number.
2. A two-watcher presence helper instead of plain swayidle.
3. A locked screen counts as away.
4. A `.desktop` file for pause/resume.
5. One systemd user service with an explicit program path.
6. On stopping, close any open alarm: a critical popup otherwise stays [inferred].

## What to avoid

- Sound through notification hints or the "Notification" role.
- `GetSessionIdleTime`, `IdleHint`, and RSIBreak-style polling.
- Timers in a browser page.
- Trusting `-t` to close a critical notification.

## What could not be confirmed

- Any sound on real speakers, and any Bluetooth headset.
- A real suspend, for timers or for swayidle afterwards.
- The full-screen results with a real video player or game, and with screen sharing.
- The two-watcher logic as written above, especially re-creating the watcher.
- The systemd unit, restart after a Plasma crash, and logout then login.
- Browser behaviour beyond 8 minutes or with Energy Saver.
- What Plasma does with a repeated alarm while the old one is still open.
