# Progress on R-16, 22 December 2026

For the user and the local model. **The first version is finished**: the app, the installer and the documents. It hasn't run on the real computers yet, only on a virtual one with the same Plasma.

## Where things are

| | |
|---|---|
| How to install and use it | `README.md` |
| Requirements, with the answers to R-16's questions | `docs/requirements.md` |
| Stack, and when to stop and use something else | `docs/stack.md` |
| What's in v1, v2, and left out | `docs/plan.md` |
| Test plan | `docs/tests.md` |
| Research, with sources and how sure each claim is | `docs/research/` |
| What was measured on Plasma | `docs/measured.md` |

## What was done

- **Research:** seven reports. Their sources are linked; where only a summary could be read, they say so.
- **The app:** board, 55-minute hours, free timers, eye alarm, the two questions ("are you working?", "still going?"), calendar, month with a review, corrections, daily backups, and copying between two computers.
- **Checked by:** 123 automatic tests, one of them a whole day in a real browser. On a virtual computer with Plasma: installing, the hotkeys, the alarms over a full-screen window, a crash, a power cut, copying over SSH, uninstalling.
- **An independent review** of the finished code found 7 faults. All were real, and all are fixed, each with a test. The worst: time with the computer switched off counted as work, half-typed text could vanish, and another account on the computer could get in.

## What was decided (open to change)

1. **Everything is a line in a log**, cards too. This changed today: cards were separate files, and the research showed how those lose edits. The price: cards are moved on the tracker's page, not in Obsidian.
2. **Your data is in its own folder**, `DeepWork`, outside any notes vault. Obsidian can open it as a second one.
3. **The limits refuse a card, never a thought.** What doesn't fit waits in Later.
4. **The end of the hour is an eye alarm too:** look away first, then write.
5. **No scores, streaks or missed days.**
6. **rsync, as you wanted,** but it only carries copies. The tracker puts them together.

## Not confirmed

- **Sound.** The virtual computer has no speakers. The right program ran at the right moments; nobody has heard it.
- **The real computers:** their graphics, more than one screen, a Bluetooth headset, real sleep.
- **Whether you'll use it.** `docs/stack.md` has a rule for that, after two weeks.
- No study supports 9, 4 and 3, or 55/5 over other rhythms. They're sensible starts, and `settings.md` changes them.

## What the user answered

- The phone is an iPhone: `docs/plan.md` says what that changes.
- `old/`, the first attempt, is deleted. It's still in git's history.
- It works, but the look falls short of what they expected. They're trying it, and will say what to change.
