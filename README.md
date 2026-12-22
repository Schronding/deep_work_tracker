# Deep Work tracker

A board, a timer and an eye alarm for one person who works long days at a Linux computer. It writes everything in plain Markdown files in your own folder. No account, no cloud, no database.

- **Eye alarm** every 20 minutes at the screen, over any window, whether a timer runs or not. A second sound says when to look back.
- **Hours** of 55 minutes of work, then 5 to rest and write what you did.
- **Free timers** for cooking, cleaning and the like.
- **A board** with room for 9, 4 and 3 cards, and a Done list that only grows.
- **A calendar** for deadlines, and **a month** that shows where the time went and which skill is worth learning.

## Set it up

It needs NixOS (or Nix) with KDE Plasma 6 and Bun 1.4. No admin rights:

```
bun src/main.ts install
```

Run the same line again to repair it. `deepwork uninstall` removes it and keeps your data. To look around with invented data first: `bun run demo`.

## Use it

| | |
|---|---|
| `Meta+F12` | opens the page |
| `Pause` or `Meta+Space` | pauses and resumes, from any window |
| Click a card | its tags, deadline, link, and where to move it |
| Click a session in the list | its note, or a correction |

In a terminal, `deepwork` lists the commands.

**On a second computer:** install it there too. Then, on the one that sleeps, set `DEEPWORK_PEER` in `~/.config/deepwork.env` and run `install` again. It needs SSH from that computer to the other without typing a password: try it with `deepwork sync`. From then on they meet once a minute, and what either one wrote is on both.

## Your data

In `~/DeepWork`, which can be opened as a vault in Obsidian. Its own `README.md` explains each file. Backups, one a day, are in `~/DeepWork-backups`: to go back, open an archive and copy out the file you need.

## The code

About 3,500 lines of TypeScript, and nothing to download when it runs. Each file starts by saying what it does. In the order worth reading:

| File | What it does |
|---|---|
| `src/types.ts` | the words the rest uses, above all the list of events |
| `src/timeline.ts`, `src/cards.ts` | turn events into sessions, and into the board |
| `src/alarms.ts` | when to ring |
| `src/tracker.ts`, `src/commands.ts` | what you can do, and what happens then |
| `src/store.ts`, `src/formats.ts`, `src/settings.ts` | the files |
| `src/desktop.ts`, `src/presence.ts` | notifications, sounds, and whether you're there |
| `src/month.ts`, `src/report.ts` | the month's numbers |
| `src/server.ts`, `src/guard.ts` | the page's server, and who may use it |
| `src/sync.ts`, `src/backup.ts`, `src/install.ts` | the other computer, backups, setting up |
| `web/` | the page |

After a change: `bun test`, then `deepwork restart`. What it has to do is in `docs/requirements.md`.
