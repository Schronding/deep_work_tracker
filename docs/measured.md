# Measured on 22 December 2026 in a VM with Plasma 6.8.4 (Wayland), nixpkgs 4d32be5, SDDM autologin

## Before building

- D-Bus org.freedesktop.ScreenSaver GetSessionIdleTime: "GetSessionIdleTime is not supported on this platform". Unusable on Wayland.
- KWin offers ext_idle_notifier_v1 (version 2); swayidle 1.9.1 fires "timeout" and "resume" correctly. A video playing in Chromium (wake lock) keeps it from firing; without the video it fires.
- logind IdleHint stays "no"; LockedHint turns "yes" on lock.
- Notifications: normal ones do NOT show over a full-screen window or in Do Not Disturb (Inhibited=true in both); critical ones DO in both; neither shows on the lock screen. Critical ones ignore the timeout and stay: close by id with CloseNotification. Normal ones expire on time (NotificationClosed reason 1).
- Buttons vanish when the program that sent the notification leaves the bus: a one-shot busctl call can't have buttons; `notify-send -A` stays alive and prints the id (-p) and the chosen action.
- Inline reply works: notify-send -A inline-reply="Write it" -h string:x-kde-reply-placeholder-text:... ; one click opens a text field in the popup; Enter emits NotificationReplied(id, text), read with `busctl --user --json=short monitor`; then NotificationClosed reason 3 and notify-send exits 0.
- Hotkeys: a .desktop file in share/applications with X-KDE-Shortcuts on the main entry (and on its Actions) is registered at login. Dropped in ~/.local/share/applications while the session runs, it is NOT noticed, not even after kbuildsycoca6, until: busctl --user call org.kde.kglobalaccel /kglobalaccel org.kde.KGlobalAccel doRegister as 4 NAME.desktop "" "App name" ""  and the same with unRegister. Then both shortcuts work at once. A file in share/kglobalaccel with only an Action shortcut was not registered.
- Taken by default: Meta+F1..F4 (desktops), F5, F6 (mouse), F7, F9, F10 (window overviews), Meta+1..9, Meta+W/T/G/D/A/Q/V/B/L. Free: Pause, Meta+F8, Meta+F11, Meta+F12.
- graphical-session.target becomes active only after the splash; the user manager's environment then has WAYLAND_DISPLAY, DISPLAY, XDG_CURRENT_DESKTOP=KDE.
- Bun 1.4.4: Bun.WebView drives the system Chromium headless (navigate, click, type, press, evaluate, screenshot).
- Who is asking: the kernel's list (/proc/net/tcp) names the account behind each connection to 127.0.0.1. Tried with a second account and root: both refused, the owner allowed, about 0.3 ms per request.
- src/desktop.ts was tried by hand in the same session: the eye alarm closed itself after its seconds, a typed reply came back as text, a button came back by name, and stillness was noticed. It has no automatic test yet, and no sound was heard: the VM has no speakers.

## The finished tracker, the same day

- **swayidle was replaced by hypridle** (0.1.8). With an ordinary watcher, a video that starts by itself hides your return, and after it closes the watcher stays stuck. hypridle runs two watchers, one of them for the keyboard and mouse only (`ignore_inhibit`). Its listeners print to its own output, and it works on KWin. When the input moves and the ordinary watcher doesn't follow, it has to be restarted.
- Hotkeys: `X-KDE-Shortcuts=Pause,Meta+Space` registers both keys, right after installing. Neither works on the lock screen.
- `org.kde.osdService showText` with an SVG file as its icon shows for about two seconds, over any window.
- The eye alarm showed over a full-screen window and closed itself. A note typed into "The hour is done" reached the log.
- The service runs with `ProtectHome=tmpfs`: it saw the data, the backups, its program and its settings, and not a private file next to them. `xdg-open` has to go through `systemd-run`, or the browser starts without a home folder.
- Another account got "another account" and no data.
- `kill -9`: running again after 5 seconds, with the hour still going.
- The power cut in the middle of an hour: paused at most 30 seconds before the cut, and the notification was there after the next login. A notification sent before Plasma's panel is up waits for it.
- Copying over SSH to a second account: both had everything, by hand and by the timer.
- Ten years of invented work (292,000 lines, 24 MB): read in 0.8 s, 0.08 s for a click, 1 ms for each second's check, 330 MB of memory.
