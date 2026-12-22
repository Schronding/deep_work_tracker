# Requirements

What the tracker must do, for whoever builds it or changes it. **v1** is built. **later** isn't. Decisions marked *yours* came with the request; the others are proposals, open to change. The evidence is in `research/`.

## 1. The board

| | Requirement | |
|---|---|---|
| B1 | Four columns: Inbox 9, Shallow work 4, Deep work 3, Done without limit. | *yours*, v1 |
| B2 | A full column refuses a card, and offers to change places with one that's there. | v1 |
| B3 | Writing down a thought is never refused. If the Inbox is full, the card goes to Later, off the board, and the page says so. | v1 |
| B4 | Nothing comes back from Done, except an undo within a minute of a slip. | *yours* + undo, v1 |
| B5 | A card has a title, a project, a detail, a deadline and a link to a note. It shows the time worked on it, how long it has been in its column, and what you wrote last time. | v1 |
| B6 | If two computers fill a column while apart, it shows as over its limit. No card is hidden or dropped. | v1 |

**Do limits help?** Doing fewer things at once does, in studies of judges, companies and software teams. No study tested a board for one person, or the numbers 9, 4 and 3: they're a sensible start, and `settings.md` changes them. The dangers are a full inbox that loses a thought (B3), stale cards that hold a place (B5 shows their age), and false "done" (Later and Dropped are honest ways out).

## 2. The timer

| | Requirement | |
|---|---|---|
| T1 | One thing at a time. Starting or resuming pauses whatever was running, on any device. | *yours*, v1 |
| T2 | An hour is 55 minutes of work, without the pauses, and ends by itself. So a forgotten one can't grow. | v1 |
| T3 | Then 5 minutes: stand and look far away first, then write one line (did, next), then the tags. | *yours* + order, v1 |
| T4 | "5 more minutes" extends it. The minutes since the end count too. | v1 |
| T5 | Free timers run until stopped. | *yours*, v1 |
| T6 | Pause and resume from any window with one key. | *yours*, v1 |
| T7 | If the computer sleeps or is switched off during an hour, that time doesn't count, and you can say you were working. A free timer goes on: you don't cook at the computer. | v1 |
| T8 | Mistakes can be corrected: it ended earlier, it never happened, work without the timer. | v1 |

**Is 55/5 right?** No ratio is proven best. Five extra minutes each hour cut eye strain without losing output in 42 data-entry workers. Typing at the screen doesn't rest the eyes, hence the order in T3.

## 3. The alarms

| | Requirement | |
|---|---|---|
| A1 | Every 20 minutes at the screen, look far away for 20 seconds. It doesn't depend on a timer, a browser or Obsidian. | *yours*, v1 |
| A2 | It shows over full-screen windows and in Do Not Disturb, makes a sound, and closes itself. A second sound says when to look back. No countdown: that would keep the eyes on the screen. | v1 |
| A3 | The count restarts after 5 minutes away. Watching a video isn't away. | v1 |
| A4 | The end of the hour is an eye alarm too. One due in its last 3 minutes waits for it. | v1 |
| A5 | 10 minutes at the computer without a timer: "Are you working?". "No" buys an hour of silence; no answer, half an hour. | *yours* + pauses, v1 |
| A6 | A timer running for 24 hours: "Still going?", asked when you're there to answer. | *yours*, v1 |
| A7 | Everything can be silenced for up to 90 minutes. It comes back by itself. | v1 |

**20-20-20** is a memorable slogan, not a measured dose: the trials are small and disagree. Slow, full blinks have better support. You will start to ignore the alarm; nobody knows how fast. So its words vary, and the month shows how often you rested.

## 4. The record

| | Requirement | |
|---|---|---|
| R1 | The truth is a log per device and month: Markdown, one line per event, only added to, written only by that device. | v1 |
| R2 | Totals, the board and the reports are worked out from it. No fact is stored twice. | v1 |
| R3 | Each line carries its time zone. Work before 4 in the morning belongs to the day before. | v1 |
| R4 | A line that can't be read is reported with its number, and never deleted or guessed. | v1 |
| R5 | A power cut costs at most the line being written. | v1 |

**Why not a database?** Ten years of invented work (292,000 lines, 24 MB) load in 0.8 seconds, and a click then takes under a tenth of a second. SQLite would be faster, but can't be read by hand, and copying it while in use can corrupt it.

**Obsidian.** The tracker writes `log/`, `board.md` and `reports/`; you write `reviews/` and `settings.md`. Each file has one writer, so nothing drifts. The price: cards are moved on the tracker's page, not in Obsidian. Obsidian still has no calendar of its own, so the tracker has one. Keep the folder out of any encrypted folder that closes by itself.

## 5. Tags and the month

| | Requirement | |
|---|---|---|
| M1 | Two tags, project and detail. At most 5 active projects. | *yours*, v1 |
| M2 | A known tag keeps its spelling. Renaming one changes the past too, and can join two. | v1 |
| M3 | A note can name a skill and say "I got stuck". The month lists skills by days stuck, then by how many projects they serve. | v1 |
| M4 | The month shows deep hours, deep days, finished cards and rested eye alarms, each beside the month before; a mark for each deep hour; projects and details. | v1 |
| M5 | Four review questions, the last one a plan: "if ... happens, then I will ...". | v1 |
| M7 | Nothing you type on the page gets lost when it draws itself again. | v1 |
| M6 | No scores, streaks, missed days or praise. After a gap it asks about nothing old. | v1 |

**Are two tags enough?** Yes, with the skill as a third, optional one. It answers "what should I learn?", which a "learning" tag hides.

## 6. Two computers, a phone, privacy

| | Requirement | |
|---|---|---|
| S1 | Each computer works alone. When they meet, each gets the other's log, with rsync over SSH and Tailscale. | *yours*, v1 |
| S2 | No computer is the master, and no line that either one wrote gets lost. One that was set up again, or went back to an old backup, gets its own past back from the other. | v1 |
| S7 | Settings and reviews are edited by hand. If both computers changed one while apart, the later settings win, and a review keeps both texts. | v1 |
| S3 | A backup a day, opened and compared after it's made. The last 14 days and the first of each month are kept. | *yours*, v1 |
| S4 | The page answers only your account and its own address, not other accounts or web pages. | v1 |
| S5 | The background program can't see the rest of your home folder. | v1 |
| S6 | The phone: the same page, through `tailscale serve`, on the home screen. Taps are saved on the phone and sent later. | later |

**rsync or Syncthing?** Plain two-way rsync lost edits and reported success. Here it only carries copies into a waiting folder, and the tracker takes them in by the rules above. Syncthing also works, with one more service to look after.

**The phone** can't ring every 20 minutes with its screen off; no web page can. That's fine: the alarm is about the computer's screen. HTTPS for it puts the computer's Tailscale name in public records, for good.

## 7. Why trackers get abandoned

Mostly the effort of recording; then guilt makes it hard to come back. The answers: starting again is one click (T3, "Again"), the note is one line inside the notification, a gap costs nothing (M6), "No" is respected (A5), and Done grows.
