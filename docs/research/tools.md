# Build, adopt, or mix?

Research report, 22 December 2026. Topic: does an existing tool already do this job, and if not, which stack should a small one use?

Each claim is marked with how I know it:

- **Read**: I read it in the source code, official docs, changelog or issue tracker linked next to it.
- **Measured**: I ran it on this machine today.
- **Recalled**: general knowledge that I did not check.
- **Inferred**: my conclusion from things I read or measured.

## 1. Short answer

**Mix.** No tool I examined does the job. Build a small core, and take finished parts from elsewhere for everything around it.

Two tools come close, and each fails on requirements the user called fixed:

- **Super Productivity** (20.4.0, 18 Dec 2026) is the best finished app. It has no column limits, keeps its data in a browser database instead of Markdown, stores only time per day and not the individual work sessions, counts its break reminder only while a task is being tracked, and keeps the running timer separate on each device on purpose.
- **TaskNotes** for Obsidian (5.2.0, 8 Dec 2026) has the right data: one Markdown note per task, with the start and end of every session. It shows column limits but does not enforce them, allows several timers at once, has no eye alarm and no sanity checks, and works only while Obsidian is open.

**The rule that would change this answer:** if the user accepts column limits that only warn, and Markdown as an *export* instead of the source of truth, then nobody should build a tracker. Super Productivity plus a separate eye-break app plus one small script would do.

**If building:** Bun and TypeScript, no framework, no runtime npm packages, one background service per computer, and the interface as a web page. The three desktop parts that looked risky (the hotkey, knowing when the user is away, and a screen-covering eye break) all worked in a test session of the same KWin version, with very little code.

## 2. How the candidates score

"Own" is what a small purpose-built tracker would do by design, so that column is a target and not evidence.

| Requirement | Super Productivity 20.4.0 | TaskNotes 5.2.0 in Obsidian | Vikunja 2.9.1 | Own |
| --- | --- | --- | --- | --- |
| Fixed capacity (9 / 4 / 3), enforced | No, no limit field exists | Shown only, turns red when exceeded | **Yes**, the server refuses the move | Yes |
| Done grows, nothing comes back | Partly: done cards can't be dragged back, but a checkbox reopens them, and archived tasks leave the board | Partly: status can be changed back | Partly (inferred) | Yes |
| Eye alarm every 20 minutes, always | No, counts only tracked time | No | No | Yes |
| 55 + 5 cycle with a written close-out | Partly: 55/5 can be set, no prompt to write | Partly: 55/5 can be set, no prompt found | No | Yes |
| Free timers | Yes | Yes | Paid feature | Yes |
| Deep / shallow | With tags | With a status or a tag | With columns | Yes |
| Pause by hotkey on Plasma Wayland | Partly, needs a workaround | Partly, only while Obsidian is open | No | Yes |
| Pause the same timer from the phone | No, except with its own sync server (experimental) | Partly (inferred), through a synced note | No | Yes |
| Offline on both computers, then merge | Yes, with known sync bugs | Yes, through Obsidian Sync | No offline editing found | Yes |
| "10 minutes without a timer" check | Yes, off by default | No | No | Yes |
| "Forgot to pause" check | Mostly: pauses when idle on the desktop | No | No | Yes |
| Project + detail tags | Yes | Yes | Partly | Yes |
| Private, encrypted sync, no cloud | Yes, WebDAV on the own network, optional encryption | Partly: Obsidian Sync; the separate phone app needs another hosted service | Self-hosted server | Yes |
| Markdown is the source of truth | **No** | **Yes** | No | Yes |
| Calendar for deadlines | Yes | Yes | Yes | To build |
| Works from day one, kept alive by others | **Yes** | **Yes** | Yes | **No** |

## 3. The candidates in detail

### 3.1 Super Productivity

- **Version and licence:** 20.4.0 of 18 Dec 2026, MIT. The pinned nixpkgs has 20.1.0, built on Electron 44. (Read, `nix eval`)
- **Where the data lives:** a browser database (IndexedDB) under `~/.config/superProductivity/`, with plain JSON backups every 5 minutes. (Read, [3.06 User Data](https://github.com/super-productivity/super-productivity/blob/v20.4.0/docs/wiki/3.06-User-Data.md))
- **Size:** about 379,000 lines of TypeScript without tests, and 2,138 packages in its lockfile. (Measured)

**What it covers well.** Projects and tags, deadlines, planner and calendar feeds, Pomodoro with free durations, open-ended timers, an idle dialog that asks what you were doing, a reminder when you work without a timer, apps for Linux, Android and iOS, offline use, and optional encryption on top of any WebDAV server. The Nix package correctly builds the small helper that detects idleness on Wayland. (Read)

**What it fails, with evidence:**

1. **No column limits.** The board model has filters, sorting and a column count, but no limit field ([boards.model.ts](https://github.com/super-productivity/super-productivity/blob/v20.4.0/src/app/features/boards/boards.model.ts)). Searching its issue tracker for "WIP limit" returned 0 results. (Read)
2. **The break reminder is not an eye alarm.** "Only time when a task is actively being tracked counts." After it fires, the counter resets only when you pause tracking, reset it by hand, start a focus break, or track nothing for 10 minutes ([4.16 Break Reminders](https://github.com/super-productivity/super-productivity/blob/v20.4.0/docs/wiki/4.16-Break-Reminders.md), confirmed in `take-a-break.service.ts`). A 20-second look away would mean stopping the work timer every 20 minutes. (Read)
3. **No session history.** "The app keeps durations, not the start and end time of each tracking session" ([4.14 How Time Is Logged](https://github.com/super-productivity/super-productivity/blob/v20.4.0/docs/wiki/4.14-How-Time-Is-Logged.md)). The only way to keep them is to send each session to a CalDAV calendar. So "what did I do in that hour" and "which hours are my deep ones" cannot be answered from its data. (Read)
4. **Not Markdown.** A bundled plugin, sync.md, mirrors one project's checklist to a Markdown file. It carries no time data. (Read, plugin source)
5. **The phone can't pause the desktop's timer.** The maintainers' own note says "The running task is per-device on purpose" ([plan of 28 Oct 2026](https://github.com/super-productivity/super-productivity/blob/v20.4.0/docs/plans/2026-10-28-survey-cross-device-time-tracking.md)). An opt-in, experimental feature can stop a timer remotely. It needs their SuperSync server (self-hosting takes Docker and PostgreSQL) and a live connection on both sides. (Read)
6. **Global hotkeys break after a restart on current Plasma.**
   - Since version 6.7.4, KDE activates such shortcuts only when the app registers them again in every session ([KDE bug 523063](https://bugs.kde.org/show_bug.cgi?id=523063)).
   - Electron skipped that step. The fix is in Chromium 158, which reaches Electron 46, planned for 5 Jan 2027 ([issue 9928](https://github.com/super-productivity/super-productivity/issues/9928), [issue 3789](https://github.com/super-productivity/super-productivity/issues/3789), [Electron schedule](https://releases.electronjs.org/schedule)).
   - The pinned package uses Electron 44, so it should be affected. (Inferred, not reproduced)
   - A workaround exists and is documented: bind `xdg-open superproductivity://task-toggle-start` as a Plasma command shortcut.

**Sync quality.** The maintainers published their own stress test, which deserves credit. In September 2026, with three simulated devices, tracked time was lost in 61 of 90 random runs. By 3 October it was 23 of 120 ([issue 10382](https://github.com/super-productivity/super-productivity/issues/10382)). The test is deliberately harsh, covers their own server and not WebDAV, and does not say how often real users lose time. The database can also be wiped after a disk-full event because of a Chromium bug; the JSON backups recover it ([issue 11049](https://github.com/super-productivity/super-productivity/issues/11049)). (Read)

### 3.2 TaskNotes and Obsidian's own features

- **Version and licence:** 5.2.0 of 8 Dec 2026, MIT. It is a community plugin, so it is not in nixpkgs. It needs Obsidian 1.13.1; the pin has 1.15.1. (Read)
- **Where the data lives:** one Markdown note per task inside the vault.
- **Size:** about 161,000 lines, 21 direct dependencies (one fetched straight from a git address), 1,051 packages in its lockfile. (Measured)

**What it covers well.** This is the data model the user described. Each session is stored in the note's frontmatter ([field reference](https://tasknotes.dev/settings/property-types-reference/)):

```yaml
timeEntries:
  - startTime: "2026-12-22T15:00:00Z"
    endTime: "2026-12-22T15:55:00Z"
    description: "Wrote section 2"
```

A running timer is an entry without `endTime`. There are board, calendar and agenda views, a Pomodoro timer with free durations, a local HTTP API with pause and resume, and a published format specification with tests. (Read)

**What it fails, with evidence:**

1. **Limits are only shown.** "When the current count is above the configured limit, the count uses the error color" ([Kanban view](https://tasknotes.dev/views/kanban-view/)). In the source, the limit is used in the two places that draw the counter and nowhere in the drop handling. (Read)
2. **Several timers can run at once.** "Active sessions on different tasks can exist at the same time." A request to stop the others automatically has been open since March 2026 ([issue 1670](https://github.com/callumalpass/tasknotes/issues/1670)). (Read)
3. **It lives and dies with Obsidian.** Reminders arrive only "while Obsidian is running", and the HTTP API is desktop-only and starts with Obsidian. So it can't ring on its own. (Read)
4. **A hotkey through Obsidian's command line has a catch.** "If Obsidian is not running, the first command you run launches Obsidian" ([CLI help](https://obsidian.md/help/cli)). So a press of the key can open Obsidian in the middle of something else. (Inferred, not tested)
5. **Its phone app needs another cloud service.** TaskNotes App works through mdbase Connect, which is in beta, and the guide says to stop using Obsidian Sync on that vault ([guide](https://tasknotes.dev/guides/tasknotes-app/)). The default collection type is readable by that service; a private type is not ([security page](https://mdbase.dev/security/)). Using TaskNotes inside Obsidian's own phone app avoids this. (Read)
6. **No eye alarm, no idle detection, no sanity checks.** Nothing of the kind is in the source. (Read)
7. **A fresh bug on Wayland.** Reordering by drag fails on native Wayland with Obsidian 1.15.1, the pinned version, and works with `--ozone-platform=x11` ([issue 2860](https://github.com/callumalpass/tasknotes/issues/2860), 20 Dec 2026). One report, on GNOME, unconfirmed.

A second vault only for productivity could stay open all day. Obsidian Sync Standard covers 1 vault and Plus covers 10 ([plans](https://obsidian.md/help/sync/plans)).

**Obsidian without plugins.** Since 1.14.0 (2 Sep 2026) the core Bases feature has its own kanban layout: columns come from a property, and dragging a card changes that property ([changelog](https://obsidian.md/changelog/2026-09-02-desktop-v1.14.0/), [help](https://obsidian.md/help/bases/views/kanban)). The help page mentions no limits, and I found no timers. This is useful for a build: cards stored as one note each, with a `status` property, get a second board inside Obsidian for free.

**The older Kanban plugin** is looking for maintainers. Its last release was in May 2024. (Read)

### 3.3 Boards

| Tool | In the pin | Column limits | Why not |
| --- | --- | --- | --- |
| Vikunja 2.9.1, AGPL | 2.8.0 | **Enforced**: the server returns an error ([tasks.go](https://github.com/go-vikunja/vikunja/blob/v2.9.1/pkg/models/tasks.go)) | Needs its server; data in a database; time tracking belongs to Vikunja Pro, which needs a licence key and was waitlist-only in July 2026 ([post](https://vikunja.io/changelog/vikunja-2.4.0-pro-and-a-new-api)) |
| WeKan 13.79 | No | Hard or soft, per list (source) | Needs a server; no eye alarm; not Markdown |
| Kanboard 1.2.60, MIT | 1.2.52 | Highlighted only | Needs a PHP server; not Markdown |
| Planka 2.3.1, own licence | No | None found in the list model | Needs a server; has a stopwatch on cards |
| Kanri 0.8.2 | 0.8.2 | None found | No timers found; last release Sept 2025 |
| Tasks.md 3.3.0 | No | None mentioned | Markdown files, but no timer mentioned |
| Kanban Pro | No | None mentioned | Local Markdown tickets, made for AI agents; no timer mentioned |
| Lunatask | Not checked | Yes ("work-in-progress limit") | Hosted, encrypted service, US$6 to 8 a month; not Markdown. The closest commercial idea |

So limits are truly enforced only by tools that need a server and a database.

### 3.4 Time logs

None of these has a board, an eye alarm or a phone app that fits. They are useful as models.

- **Timewarrior 1.10.0** (MIT, in the pin). Starting a new activity ends the previous one, which is exactly "one thing at a time". Plain text files, one per month. (Measured)
- **klog 7.2** (MIT, in the pin). A readable text format with `start`, `stop`, `pause`, `switch` and `note`. A running timer is written `10:00 - ?`. It rejects a file with frontmatter, so it cannot read Markdown notes. (Measured)
- **hledger 1.52.4** (GPL-3, in the pin). Its timeclock format with `project:detail` names gave a two-level report at once: hours per project, then per detail. (Measured)
- **KTimeTracker 6.0.0** (GPL-2, in the pin). KDE's own; detects idleness in a way that suits Wayland (source). No board, no limits.
- **ActivityWatch** (MPL-2, 0.13.2 in the pin, 0.14.5 upstream). Records which windows were used, automatically. It could one day check the log against reality, but it plans nothing. On Plasma Wayland it needs the separate `awatcher` 0.4.0, also in the pin.
- **Solidtime** (only its desktop client, 0.3.2, is in the pin) and **Kimai** (2.72.0 in the pin) are billing-style time tools that need a server. I did not examine them further.
- **KDE's KClock, KTimer and KTeaTime** are plain timers. (Recalled)

### 3.5 Eye-break tools

This is the user's main reason for the app, so these matter most. **Most of them have a real problem on Plasma Wayland.**

| Tool | In the pin | State on Plasma Wayland |
| --- | --- | --- |
| **Sane Break 0.10.8** (13 Dec 2026, GPL-3) | **No** | The best fit. Its default is exactly 20 seconds every 20 minutes. The docs say KDE Plasma Wayland works "out of the box". It first shows a small banner, then covers the screen once you stop typing. Has a command line and hook scripts. One main author, about 13,000 lines of C++, 7 open issues. All its build inputs are in the pin; I did not build it. |
| Safe Eyes 3.7.0 (GPL-3) | 3.5.0 | An open crash on KDE Wayland, "about five crashes in a week" for the first reporter and a second report on Plasma 6.6.4 ([issue 806](https://github.com/slgobinath/SafeEyes/issues/806)). The Nix package also lacks the `pywayland` module, so its idle detection cannot work there. |
| RSIBreak 0.13.0 (GPL-2) | 0.13.0 | **Broken.** It asks KDE's library how long the user has been idle, and on Wayland that call always returns 0 (read in RSIBreak 0.13.0 and KIdleTime 6.32.0). The bug is still open ([422033](https://bugs.kde.org/show_bug.cgi?id=422033)). |
| Stretchly 1.22.1 (BSD-2) | 1.19.0 | Idle detection on Wayland needs the user in the `input` group, which lets any program they run read the keyboard. Several monitors are also a known problem (README). |
| Workrave 1.11.1 (GPL-3) | 1.10.54 | KDE Wayland was fixed only in 1.11.1 (23 July 2026), and the pin is older. |

I found no break reminder built into Plasma itself.

## 4. The two honest cases

### The strongest case for adopting

Super Productivity works today, on every device, phone included. It is offline-first, encrypts its sync, already has the "are you working?" reminder and the idle dialog, and hundreds of details that a home-made tool will lack for a long time. Someone else fixes the bugs. The user has already had one attempt that never ran, and building a productivity app is a tempting way to avoid deep work.

The additions would be small:

1. Sane Break for the eyes.
2. A Plasma shortcut that runs `xdg-open superproductivity://task-toggle-start`.
3. One script that polls the local API (`GET /status`), writes each start and stop to a Markdown log, and warns when a column is over its limit.

What would still be missing: real limits, Markdown as the source of truth, sessions tracked on the phone (they arrive only as time per day), and pausing the desktop from the phone.

### The strongest case for building

What the existing tools miss is not a list of extras. It is the core of the request: the eye alarm that always runs, limits that say no, one timer that can be paused from anywhere, and files the user owns and can read. No single addition fixes these from outside, because they depend on where the data lives.

The core is also small: cards and sessions in files, one rule for capacity, one running session, one page. The desktop parts I expected to be hard were not (section 6.3).

### Verdict

Build the core in thin slices that are each useful alone, starting with the eye alarm. Reuse finished parts for sync, backups, hotkeys and viewing. Keep the files in a format that another tool can read, so stopping never means losing data.

**A stop rule to agree on in advance:** if the first slice (eye alarm, timer, session log) is not in daily use two weeks after it first runs, stop building and switch to Super Productivity plus Sane Break.

## 5. What to borrow

- **From TaskNotes: the field names.** `title`, `status`, `projects`, `tags`, `due`, `timeEntries` with `startTime`, `endTime`, `description`. Its specification also has a rule worth copying: unknown fields must be preserved. The user could then open the same files in TaskNotes later, and Obsidian's own kanban can already show them.
- **From Timewarrior: starting something ends whatever was running.**
- **From klog and TaskNotes: a running session is an entry without an end**, stored in the synced files. That is what lets a phone pause a timer started on the desktop. It is also what Super Productivity decided against, because two devices may write it at the same time, so the sync design has to say who wins.
- **From Sane Break: the gentle two-step break**, and its idle default of 3 minutes. Safe Eyes pauses after 5 seconds without input, which would treat reading as a rest. The evidence for the two-step design is its author's own experience, not a study.
- **From Super Productivity: the wording and choices of its idle dialog** (it was work, it was a break, a bit of both, don't count it).

## 6. If building: the stack

### 6.1 Comparison

| Option | Outside packages | Legible? | Main traps here |
| --- | --- | --- | --- |
| **Bun 1.4.4 + TypeScript, no framework** | 0 at runtime | One language for server, page and phone | The file watcher loses events; streams close after 10 seconds; young Rust rewrite (all below) |
| Python 3.14, standard library | YAML, Markdown and file watching are not included | Very readable, but the page is still JavaScript, so the rules exist twice | No YAML reader in the standard library; browser tests need extra packages |
| Go 1.27 | YAML and file watching are not included | Readable, with a build step and a second language for the page | Not installed system-wide |
| Astro 7.5 + Node adapter | 284 | Made for content sites | Does nothing for timers, files, offline use or sync; the earlier attempt used it |
| Tauri 2.13 | 378 Rust crates | Rust plus JavaScript | Blank windows and crashes with NVIDIA, documented by Tauri; its hotkey library supports X11 only |
| Electron 45 | 284 with its packager | Same as a web page | A new major version every 8 weeks, each supported for about 6 months; hotkeys on Plasma broken until 46 |
| Plasma widget (QML) | 0 | A small, separate language | No phone; cannot read files by default; the usual way to run commands is deprecated |
| Obsidian plugin | Few | TypeScript | Runs only while Obsidian is open |

Package counts are measured from lockfiles without installing anything. Sources: [Tauri on Linux graphics](https://v2.tauri.app/develop/debug/linux-graphics/), [global-hotkey README](https://github.com/tauri-apps/global-hotkey), [Electron schedule](https://releases.electronjs.org/schedule), [Qt XMLHttpRequest](https://doc.qt.io/qt-6/qml-qtqml-xmlhttprequest.html), [KDE on data engines](https://invent.kde.org/plasma/plasma-workspace/-/issues/54).

**Why Bun with TypeScript.** The phone page must work offline, so the rules for capacity, timers and merging have to run in the browser, which means JavaScript. With Python or Go those rules would be written twice. With TypeScript they are written once. Bun also brings the YAML reader, the bundler, the test runner and a browser driver, and it is already installed on both computers.

**A bias to know about.** Bun belongs to Anthropic since December 2025 ([announcement](https://bun.com/blog/bun-joins-anthropic)), the company that makes the model writing this report. It remains MIT-licensed. To lower the risk, keep Bun-only features in one small file. Node 24 is installed too and could take over.

### 6.2 What Bun 1.4.4 really includes

| Feature | Result on this machine |
| --- | --- |
| `Bun.serve` with an HTML import | Works. It bundles the page's TypeScript and CSS without setup. The docs still call the development server "a work in progress". |
| Memory | 34 MB, or 23 MB compiled. The same tiny server: Python 21 MB, Go 5 MB. |
| Compiled to one file | 104 MB, in 0.16 seconds. Go: 8 MB. |
| `Bun.YAML` | Works. Dates and times stay plain text and `on: yes` stays text, both good. **Comments are lost** when a file is read and written back. |
| `Bun.markdown` | Works, including task lists and tables. Its output is not sanitised. |
| `bun test` with `Bun.WebView` | Works. It opened the page in a Chromium-type browser, saw the timer tick and clicked Pause. On Linux it needs a Chromium-type browser, and I had to give it the browser's path. The docs mark it as experimental. |
| `Bun.cron` | Present. Not tested. |

**Trap 1: the file watcher misses the last change.**

- Two programs appended 4,000 lines to one file. In 5 of 5 runs, a program that re-reads the file only when told about a change ended with old content. (Measured)
- Node 24 was right in 5 of 5 runs. (Measured)
- With just two writes, Bun was right in 5 of 5 as well. (Measured)
- The bug is known and confirmed ([45954](https://github.com/oven-sh/bun/issues/45954)). A second one drops changes after the clock is set back ([50166](https://github.com/oven-sh/bun/issues/50166)).
- **The cure is cheap:** checking 5,000 files for changes takes about 8 milliseconds. Use the watcher as a hint, and look at all files on a timer as well.

**Trap 2: live updates stop after 10 seconds of silence.** Bun closes quiet connections. Calling `server.timeout(request, 0)` for the live-update stream fixes it. (Measured both ways)

### 6.3 The desktop parts, tested in KWin 6.8.4

I ran the system's own KWin in a virtual session with no screen, separate from any desktop.

**The hotkey.** Plasma registers any installed application entry that contains `X-KDE-Shortcuts`, even a hidden one. No portal, no permission dialog, and the same Nix config gives it to both computers.

```ini
[Desktop Entry]
Type=Application
Name=Deep work: pause or resume
Exec=/path/to/toggle
NoDisplay=true
X-KDE-Shortcuts=Meta+F9
```

Plasma registered it with the right key, and triggering it ran the command. (Measured; triggered over D-Bus, not with a real key press.) In Nix: `makeDesktopItem` with `noDisplay = true` and `extraConfig."X-KDE-Shortcuts"`.

**Knowing when the user is away.** `swayidle` 1.9.1, in the pin, reported idle exactly 2 seconds after a 2-second limit. (Measured)

Three other ways do not work on Plasma Wayland:

- KDE's own idle library cannot be asked for the current value (source).
- `GetSessionIdleTime` always returns 0, according to a [KDE developer list post](https://mail.kde.org/pipermail/kde-devel/2026-April/004216.html).
- The system's idle hint is never set, according to the same post.

**The eye break.** 25 lines of QML cover every monitor, above all windows, without taking the keyboard. (Measured on two virtual monitors)

```qml
import QtQuick
import QtQuick.Window
import QtQml
import org.kde.layershell as LayerShell
QtObject {
    id: root
    property int left: 20
    property Timer t: Timer { interval: 1000; running: true; repeat: true; onTriggered: if (--root.left <= 0) Qt.quit() }
    property Instantiator wins: Instantiator {
        model: Qt.application.screens
        delegate: Window {
            required property var modelData
            visible: false; color: "#cc101418"
            // Without x and y, every window lands on the first monitor.
            x: modelData.virtualX; y: modelData.virtualY; width: modelData.width; height: modelData.height
            Component.onCompleted: { screen = modelData; visible = true }
            LayerShell.Window.layer: LayerShell.Window.LayerOverlay
            LayerShell.Window.anchors: LayerShell.Window.AnchorTop | LayerShell.Window.AnchorBottom | LayerShell.Window.AnchorLeft | LayerShell.Window.AnchorRight
            LayerShell.Window.exclusionZone: -1
            LayerShell.Window.keyboardInteractivity: LayerShell.Window.KeyboardInteractivityNone
            Text { anchors.centerIn: parent; color: "white"; font.pixelSize: 40; text: "Look 6 metres away: " + root.left }
        }
    }
}
```

It needs `kdePackages.layer-shell-qt` and `qt6.qtdeclarative`, both in the pin, with their folders on the QML and plugin paths. The tested version counted down from 3 and also printed each window's screen.

## 7. What to adopt

1. Build the core with Bun and TypeScript, with no framework and no runtime packages.
2. Make the eye alarm its own small service that keeps running when the tracker, the browser or Obsidian is closed. Restart it automatically.
3. Count screen time, not work time. Pause only after 3 minutes without input, or when the screen is locked. Never stop the work timer for an eye break.
4. Define the hotkey in the Nix config as shown above.
5. Use TaskNotes' field names, one Markdown file per card, and preserve unknown fields.
6. Store a running session as an entry without an end. Starting anything ends it.
7. Refuse a move into a full column. If files changed elsewhere put a column over its limit, show it as over the limit and never hide or drop a card.
8. Watch files *and* check them all every 30 seconds and when the page gets the focus.
9. Test the page with Bun's own browser driver, so no test packages are needed.

## 8. What to avoid

- RSIBreak, and Stretchly's advice to join the `input` group.
- Any tool or design where the eye alarm depends on a running timer, a browser tab or Obsidian.
- Hotkeys registered by Electron or Tauri apps on this Plasma version.
- Calling Obsidian's command line from a hotkey.
- Tauri on computers with NVIDIA graphics, unless there is a strong reason.
- Astro, or any npm tree of hundreds of packages, for a tool this small.
- `rsync` in both directions as the merge. It copies files and does not merge them, so the older edit is lost. (Recalled; the sync researcher should confirm)

## 9. What I could not confirm

- **Nothing was tested on a real desktop.** The hotkey was not pressed on a keyboard, and the overlay was not drawn by a real graphics card.
- I ran neither Super Productivity, TaskNotes, Safe Eyes nor Sane Break. Their behaviour comes from source, docs and issues.
- That the hotkey bug affects the pinned Super Productivity 20.1.0 follows from version numbers. I did not reproduce it.
- Sane Break has no Nix package in the pin or on nixpkgs master today. I did not try to write one.
- Whether Firefox 161 can install the page as an app on Linux. I found only forum posts that contradict each other.
- Logseq, Anytype and AppFlowy: I checked only that they are in the pin (1.0.0-unstable, 0.57.7, 0.15.1). My web search quota ran out before I could check Logseq's current storage format. As far as I recall, none of them has enforced limits or an eye alarm.
- Whether Super Productivity's WebDAV sync loses time as its own server's sync did in the stress test. That test does not cover WebDAV.
