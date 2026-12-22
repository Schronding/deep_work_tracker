# Progress on R-16, 22 December 2026

From Brendan, for the user and the local model. The work stopped at a usage limit, partway through.

**There's no app to run yet.** The core is written and tested. The page, the command, the installer, and the documents R-16 asks for (requirements, stack recommendation, v1/v2 plan, test plan) are not.

## What was done

- Read the first attempt in this repo and moved it to `old/`. Nothing was deleted.
- Read the definitions, the scoreboard and the "how deep is this task" chapters in the book.
- Measured alarms, hotkeys and idle detection in a virtual machine with the same Plasma (6.8.4): `docs/measured.md`.
- Wrote the core in TypeScript on Bun, with no runtime packages:

| File | What it does | Checked by |
|---|---|---|
| `src/timeline.ts` | turns every device's events into sessions; the offline merge | tests, 400 random histories |
| `src/alarms.ts` | when to ring: eyes, end of the hour, "are you working?", 24 hours | tests that play whole days |
| `src/store.ts`, `src/formats.ts` | the Markdown files | tests: power cut, hand edits, two computers apart |
| `src/month.ts`, `src/days.ts` | the month's numbers | a month worked out by hand, 150 random ones |
| `src/guard.ts` | keeps out other accounts and other web pages | tests, and tried with a second account |
| `src/desktop.ts` | notifications, sounds, stillness | tried by hand only |
| `src/board.ts` | column limits | no test yet |

All 84 tests pass (`bun test`). For the merge, the alarms, the formats and the guard, rules were also broken on purpose to see that a test notices.

## What was measured, and matters

- In full screen, Plasma hides normal notifications. An eye alarm must be a "critical" one, and must close itself.
- "What did you do?" can be typed inside the notification: one click, one line, Enter.
- Hotkeys, the Pause key included, install without admin rights and without logging out.
- Other accounts on the computer can reach a local web app, so the tracker checks who is asking.

## What was decided (open to change)

1. **Stack:** one small Bun program per computer, a plain web page, and Markdown files. No database, no framework, no cloud. The comparison with existing tools, Super Productivity above all, isn't finished, so this isn't yet a recommendation.
2. **Truth:** each device adds lines to a log only it writes; each card is one file that never moves and is never deleted. So logs can't conflict, and two versions of a card get merged with both texts kept.
3. **Merge rule:** you do one thing at a time. Starting or resuming anything pauses what was running, on any device.
4. **Where the files live:** in a folder of their own, outside the notes.
5. **Board:** 9, 4 and 3 are hard limits. A thought that doesn't fit, or a far deadline, waits as a card in "Later", off the board.
6. **The hour:** ends by itself at 55 minutes of work, so a forgotten one can't grow. An eye alarm due in its last 3 minutes waits for the end.
7. **Skills worth learning:** each note can name a skill and say "I got stuck". The month lists them by times stuck, then by how many projects they serve.

## Not confirmed

- Seven research agents were covering the 12 questions. None had finished, and nothing here rests on them. Still without sources: 55/5 against other rhythms, the 20-20-20 evidence, limits for one person, why trackers get abandoned, Syncthing against rsync, the phone.
- Two computers were simulated in tests (as Syncthing and as rsync would copy). No real sync tool has run.
- Nothing has run on the real desktop, laptop or a phone.

## What's left, in order

1. Finish the research, and correct the decisions above where it disagrees.
2. The program that joins the parts, the page (board, timer, calendar, month), the command and the installer.
3. The end-to-end walkthrough in a browser, and the whole tracker in the Plasma virtual machine.
4. The four documents.
5. Later: sync between the computers, then the phone.

## Questions for the user

- Is the phone an iPhone or an Android? It decides how the pause button gets there.
- Can `old/` be deleted? It stays in git's history.
