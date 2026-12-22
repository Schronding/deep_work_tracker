# Plan

## v1: built

Board, hours, free timers, eye alarm, the two questions, calendar, month and review, corrections, backups, the installer, and copying between two computers.

**First two weeks:** use the eye alarm, the timer and the note. Leave the rest until it's wanted. Then decide by the rule in `stack.md`.

**End of January:** the first review. Check whether the month answers "what did I do, for what, how often?". If a number changes nothing you do, take it out.

## Next: the look

It works, but it should be nicer to look at. That waits for what the user finds while trying it. All the colors, sizes and shapes are in `web/style.css`, the colors at the top.

## v2: when v1 has been used for a month

1. **The phone, an iPhone.** Pause, resume, free timers and a quick thought. The design, tried with a prototype, is in `research/phone.md`; `src/guard.ts` already knows how to let one phone in.
   - The same page, added to the home screen from Safari. It has to open without signal.
   - Every tap is kept on the phone, with an id so none counts twice. On an iPhone, taps made without signal leave only when the page is opened again.
   - Pausing without opening the page: a Shortcut, from the lock screen or by tapping the back of the phone twice.
   - The tracker has to run before anyone logs in at the desktop. Today it starts at login.
2. **A copy outside the house**, encrypted before it leaves, if you want one: `research/sync.md`.
3. **Only if missed:** an eye break that covers the whole screen. 25 lines, tried: `research/tools.md`.

## Left out on purpose

Repeating tasks, subtasks, estimates, priorities, automatic tracking of windows, teams, streaks, and moving cards from inside Obsidian.
