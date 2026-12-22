# Stack

**Recommendation: build this small one, and stop if it isn't used.** If the eye alarm, the timer and the log aren't in daily use two weeks after installing, stop and use Super Productivity with Sane Break instead.

## Why build

No tool does the job. The closest:

- **Super Productivity** (20.4) is the best finished app, phone included. But it has no column limits, keeps time per day and not the sessions, counts eye breaks only while a task is tracked, and its data isn't Markdown.
- **TaskNotes** for Obsidian (5.2) has the right data. But its limits only turn red, several timers can run at once, there's no eye alarm, and it stops when Obsidian closes.

If you'd accept limits that only warn, and Markdown as an export, use Super Productivity: others keep it alive.

## The parts

| Part | Choice | Why |
|---|---|---|
| Language | TypeScript | the page needs it anyway, so the rules are written once |
| Runs on | Bun 1.4 | runs it as it is, and brings the bundler, tests and a browser driver: no packages |
| Page | a plain web page | opens anywhere, later on the phone too; no framework to update |
| Data | Markdown logs | readable in Obsidian, in 20 years, and without the tracker |
| Started by | a systemd user service | runs without a browser, and comes back after a crash |
| Alarms | `notify-send` and `pw-play` | Plasma's own notifications; its sounds are muted in full screen, `pw-play` isn't |
| Are you there? | `hypridle` | the only packaged tool found that tells "watching a video" from "gone" |
| Hotkeys | a `.desktop` file | Plasma registers them without admin rights |
| Between computers | rsync over SSH | already there; safe because each log has one writer |

**Left out:** Astro, Tauri and Electron (hundreds of packages for nothing needed here), SQLite, Docker, any cloud.

**Know this about Bun:** it belongs to Anthropic, the company behind the AI that wrote this. It's open source (MIT). Its own features are in a few places (`Bun.serve`, `Bun.build`, `Bun.Glob`, `Bun.spawn`, `Bun.Archive`), so moving to Node would be a few days' work at most.
