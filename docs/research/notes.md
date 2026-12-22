# Markdown files as the source of truth, shared with Obsidian, and what to record

Researched 22 December 2026.

How each claim is marked:

- **[read]** seen in a document or in program code, without running it.
- **[measured]** shown by a test, listed under "The tests".
- **[recalled]** from memory, not checked.
- **[inferred]** my conclusion from the other evidence.

"Settings block" means the lines between two `---` marks at the top of a note (also called frontmatter or properties). It is written in YAML, a simple text format. A "vault" is a folder that Obsidian opens.

## Short answer

1. **Plain Markdown logs are enough.** Ten years of invented data loaded and added up in about half a second, so no database or index is needed. [measured, M9]
2. **Safest shape: one event per line, only ever added, one log per device.** Totals, the board and reports are worked out from those lines. [measured M12, M13; inferred]
3. **Do not let both Obsidian and the tracker change settings blocks.** Changing one property in Obsidian rewrites the whole block, and can silently cut or change other values. [measured, M1]
4. **Obsidian has a kanban view but no calendar.** The tracker must make its own. [read]
5. **The present code has faults that hand edits and two computers can trigger.** See "The format in use now".

## Evidence

### What Obsidian does today

The behaviour tests ran the real Obsidian 1.15.1 on throwaway folders. 1.16 was in early access; its behaviour was not tested.

| Topic | Finding | Mark and source |
|---|---|---|
| Bases (built-in database views of notes) | Layouts: table, cards, list, kanban, map (map needs a plugin) | [read] [help](https://help.obsidian.md/bases/views) |
| Kanban view | Public since 5 October 2026. Dragging a card changes a property in that note | [read] [changelog](https://obsidian.md/changelog/2026-10-05-desktop-v1.14.4/), help |
| Calendar | "Calendar view for Bases" is still only planned | [read] [roadmap](https://obsidian.md/roadmap/) |
| How it saves | Writes over the file in place, not in one step | [read] app code; [measured] M5 |
| One property changed | The whole settings block is rewritten: comments go, quotes change, `[a, b]` becomes a list on separate lines | [measured] M1 |
| Only the text below changed | Settings block left alone | [measured] M2 |
| Mistake in a settings block | Obsidian refuses to change it, and the note is missing from the Bases result | [measured] M1 |
| Another program changes an open file | Shown at once, both for added lines and for a file swapped in under a hidden temporary name | [measured] M3 |
| Same, while you have unsaved typing | The two are merged and a "modified externally" notice appears. No added line was lost | [measured] M3, M4 |
| Read-only file | Save fails with a notice. File untouched, typing not saved | [measured] M6 |
| Linked folder (symlink) inside a vault | Files listed and outside changes seen, with no sign that it is a link | [measured] M7 |
| Linked folders and files, risks | Obsidian advises against links: risk of loss or corruption. Changes to a linked single file are not noticed | [read] [help](https://help.obsidian.md/symlinks) |
| File outside any vault | Can be opened and edited; outside changes are seen | [measured] M7 |
| Opening a page in another vault | A link of the form `obsidian://open?path=...` opened it, even with that vault closed | [measured] M8 |
| Started when the vault's folder is empty | Writes a `.obsidian` folder with four files into it | [measured] M8 |
| Command line tool | Needs Obsidian running; the first command starts it | [read] [help](https://help.obsidian.md/cli) |
| Obsidian Sync conflicts | Merges Markdown by default, or makes a "(Conflicted copy ...)" file, set per device | [read] [help](https://help.obsidian.md/sync/settings) |

The empty-folder row matters for encrypted folders. Some tools refuse to open one onto a folder that is not empty, so those four files would block it. [inferred]

### Traps in YAML and in Bun's reader

All measured with Bun 1.4.4 (M10).

| You type | What comes out |
|---|---|
| `title: Fix issue #12` | `Fix issue` (` #` starts a comment) |
| `title: Thesis: chapter 2` | error; the whole block fails |
| the same key twice | the last one wins, silently (Obsidian rejects the note) |
| `id: 007`, `12e4`, `v: 1.10` | numbers 7, 120000, 1.1 |
| `tag: #thesis` | empty |
| `v: !urgent finish` | `finish` |
| `v: [[Note name]]` | a list inside a list, not a link |
| a value starting with `@`, `%`, `{`, `*` or a backtick | error |
| `no`, `yes`, `on`, `off`, dates, `09:05` | kept as text |

- Bun's error gives the line of the *program* that called the reader, not the line in the file. [measured] So the tracker must find the bad line itself.
- Other readers differ. Obsidian writes `flag: no` without quotes; Python's common YAML library reads that as false, and `22:22:22` as the number 80542. [measured, M10]
- JavaScript turns 31 February into 3 March without complaint. [measured, M11]

### Formats worth borrowing from

| Format | Borrow | Leave | Mark |
|---|---|---|---|
| [todo.txt](https://github.com/todotxt/todo.txt) | one item per line, `key:value` extras | no time log | [read] |
| [klog](https://github.com/jotaen/klog/blob/main/Specification.md) | readable time entries; an open end is written `?` | indentation rules | [read] |
| [hledger timeclock](https://github.com/simonmichael/hledger/blob/main/hledger/hledger.m4.md) | separate "in" and "out" lines | time zone is accepted but ignored | [read] |
| [Org clock](https://orgmode.org/manual/Clocking-commands.html) | plain text clock lines | stores the duration, which must be recalculated after a hand edit | [read] |
| Timewarrior ([code](https://github.com/GothenburgBitFactory/timewarrior/tree/develop/src)) | one plain file per month, swapped in whole | its own quoting rules | [read] |
| [TaskNotes](https://tasknotes.dev/spec/02-model-and-mapping/) | one note per task; do not save durations | many fields; a plugin | [read] |
| Obsidian [Kanban plugin](https://github.com/mgmeyers/obsidian-kanban) | headings as columns, checkboxes as cards | hidden JSON block; its author [asked for new maintainers](https://github.com/mgmeyers/obsidian-kanban/blob/main/MAINTAINERS.md) | [read] |
| [Tasks plugin](https://github.com/obsidian-tasks-group/obsidian-tasks) | one-line tasks | emoji or bracket codes that need the plugin | [read] |
| [Day Planner](https://github.com/ivan-lednev/obsidian-day-planner) | nothing | its time tracking is marked experimental | [read] |

### Record it, or work it out?

Record what happened and cannot be rebuilt. Never save what can be added up. [inferred]

| Record | Details that matter |
|---|---|
| Start of work | time with its UTC offset, device, deep or shallow *as chosen then*, project, detail, card, planned length |
| Pause, resume, stop | the moment it happened; if typed later, also when it was typed |
| Note | which session; the newest note wins; clearing a field must also be recorded |
| Eye alarm | rested, ignored, away or skipped |
| "Still working?" question | which question, what was answered |
| Card | created, moved, deadline changed, dropped |
| Project or tag rename | a new line, so old lines stay as they were |
| Settings | each change of hour length, day boundary or column limit |
| Mistake | a line saying "ignore that session" |
| Format version | once per file |

**Work out each time:** durations, pause counts, hours finished, daily and monthly totals, shares, streaks, how often a deadline moved, days on the board. [inferred; read for durations in TaskNotes]

A test format that records these handled a session passed between three devices, a forgotten timer, a late correction, midnight and month end, the repeated hour when clocks go back, and a voided session. Unclear cases were flagged, not guessed. [measured, M12] A monthly comparison built only from its log matched a second program written in Python. [measured, M14]

It looks like this:

```
---
format: 1
---
## 2027-02-01 Monday

- 2027-02-01 08:48:22 -06:00 start deep d39 cycle=55
- 2027-02-01 09:02:15 -06:00 eye skipped
- 2027-02-01 09:43:22 -06:00 stop
- 2027-02-01 09:47:00 -06:00 note 2027-02-01T08:48:22@desktop
  #thesis/chapter-2 | Figure is readable now. Caption missing.
```

(The note is one line in the file; it is wrapped here.)

### Markdown, JSON Lines or SQLite

JSON Lines is one small data record per line. SQLite is a database in a single file. The test set was ten years of invented data: 284,251 events (78 a day), 34,963 sessions. These are times on one computer, not a promise for others. [measured, M9]

| Store | Size | Time | Memory |
|---|---:|---:|---:|
| Markdown, one file per month and device | 16.0 MB | 442 ms read and totalled; 560 to 646 ms from a cold disk | 290 MB |
| Same, after the reader was made stricter | 16.0 MB | 550 ms | 333 MB |
| Markdown, one file per day | 16.0 MB (more disk space) | 468 ms; 875 to 927 ms cold | 291 MB |
| One month of Markdown only | | 3 to 4 ms | 28 to 30 MB |
| JSON Lines, read only, not totalled | 21.5 MB | 47 to 138 ms | 41 to 122 MB |
| SQLite, load all rows / one query | 31.5 MB | 119 ms / 50 ms | 142 / 30 MB |

- **Markdown:** readable and fixable by hand. Slowest, but fast enough. Use one file per month. [inferred]
- **JSON Lines:** faster to read, harder to read and fix by eye. [inferred]
- **SQLite:** plain rsync (a file copy tool) of a database in use can produce a corrupt copy; SQLite has its own tools for this. [read] [SQLite](https://sqlite.org/rsync.html). Taskwarrior moved to SQLite and no longer supports outside sync tools. [read] [docs](https://taskwarrior.org/docs/sync/)
- **A note per session** would be worse for Obsidian: 240 log files were indexed in 2.7 s, 46,443 small notes in 16.8 s. [measured, M8]

### Keeping hand edits and copies safe

- A stricter test reader accepted extra spaces, `*` bullets, a missing dash, unknown `key=value` fields and tab-indented continuation lines. It reported unknown words, impossible dates and stray bullets with line numbers. Its first draft lost three kinds of line silently, so these cases need tests. [measured, M11]
- Adding a line and forcing it to disk took 0.45 ms (median). 20,000 short and 6,000 long appends from four processes all arrived whole. [measured, M15]
- 21 rsync copies of a growing log were each an exact beginning of the original. [measured, M15]
- **One changeable file per card does not survive two-way copying.** Computer A moves a card while computer B retitles it. With "newer file wins" rsync, B's whole file wins and the move is undone. With a line per change in each computer's own log, both survive. [measured, M13]
- When replacing a file, write a hidden temporary file, force it to disk, then rename it over the old one. [read] [ext4 notes](https://docs.kernel.org/admin-guide/ext4.html); Obsidian handles this well [measured, M3]

### The format in use now

The present code (`src/formats.ts`, `src/store.ts`, `src/month.ts`) was given extra inputs while this report was written (M16). All rows are [measured] unless marked.

| Input | What happens |
|---|---|
| card with `due: 2027-13-01` | the card does not load; only a console message |
| pause, resume, pause within one second | the second pause is dropped as a "repeat", so work counts as running |
| `title: Fix issue #12`, `007`, `1.10` | read as `Fix issue`, `7`, `1.1` |
| `column: Deep` | card shown in the inbox, no warning |
| settings block missing its closing `---` | settings ignored, no warning |
| `depth: Deep` in a log line; `rested: true` | counted as shallow; counted as not rested |
| log line cut off after `start` and part of the session name | accepted with default values |
| log line without its dash; second line of a note | ignored, not reported |
| date 31 February in a log line | counted as 3 March |
| note cleared to empty | nothing is written, so the old text returns on the next read |
| card file momentarily empty during a change | rewritten with only the changed setting; title and text lost |
| card dragged to "done" in Obsidian | no finish date, so it is missing from the month [read in the code] |
| hour length or day boundary changed | past months are recalculated with the new value [read in the code] |

The empty-file case needs bad timing, but the moment is real: during repeated saves, about 15% of reads found the file empty and a few hundred found part of it. [measured, M5]

Cards are one changeable file each, so the two-computer problem above applies. The merge code runs only if the copy tool leaves a second file with a Syncthing-style name. Even then, from the older version it keeps only "done" and the text, so a column or deadline change made there is lost. [read]

Compared with the test format, the format in use names every field, which is easier to edit. It does not record card moves, deadline changes, renames, settings, check questions or format version. [read]

## What to adopt

1. Keep monthly Markdown logs, one per device, added to only.
2. Write card creation, moves and deadline changes to the log, and treat the log as the truth for them. Keep each card's note for your own words. Show the column in Obsidian through a generated page, so the fact is stored once. [inferred] This gives up moving cards by dragging in Obsidian.
3. One writer per file:

| File | Written by | Truth or generated | Edited by hand | Two devices |
|---|---|---|---|---|
| `log/YYYY-MM-device.md` | tracker on that device | truth | allowed; bad lines reported | cannot collide |
| card note | you; tracker creates it | truth for your text | yes | can conflict: keep both texts |
| `projects.md`, `settings.md` | you, or the tracker | truth; log each change [inferred] | yes | can conflict |
| board, calendar, deadlines page | tracker | generated | overwritten | rebuild |
| `reports/YYYY-MM.md` | tracker | generated, with totals on top | overwritten | rebuild |
| `reviews/YYYY-MM.md` | you | truth | yes | rarely |

4. Make the tracker's folder its own vault, outside any encrypted folder. Embed a report in a review with `![[reports/2027-02#At a glance]]`. A Bases table over the reports' top lines compares months without plugins. [measured, M14]
5. On bad input: keep the line, report file and line number, never guess silently. Check that dates exist.
6. Before rewriting any file, stop if it is empty or has changed since it was read. [inferred]

## What to avoid

- Settings blocks that both sides change.
- Writing into a folder that may be a closed encrypted folder, or pointing Obsidian at it while closed.
- Symlinks inside a vault.
- Saving totals or durations.
- SQLite as the file that gets copied between computers.
- Assuming Obsidian or any editor saves in one step.

## What could not be confirmed

- Behaviour of Obsidian 1.16, and of the phone apps.
- Whether Bases can limit the cards in a column. Nothing read showed a way.
- Real Obsidian Sync with files written by another program. No test ran it.
- Real use on two or more computers over a network; copies were simulated on one.
- Behaviour after a real power cut.
- Speed and size of the format in use now at ten years. The figures above are for the test format.
- How large real logs will be. The 78 events a day were invented.

## The tests

Run on invented data in throwaway folders. The scripts are not part of this repository.

| Id | What was done |
|---|---|
| M1 | Obsidian's command line tool changed one property on notes with comments, quotes, lists, `#12`, a repeated key and an unquoted colon; files compared |
| M2 | Text typed below the settings block in the open editor |
| M3 | Another program appended to and replaced an open file, with and without unsaved typing |
| M4 | 600 lines appended while 222 edits were typed into the same file |
| M5 | A second program read a 75 KB file 589,277 times while Obsidian saved it 658 times: 86,269 empty, 518 partial |
| M6 | Typed into a read-only file |
| M7 | Linked folder in a vault; single file opened from outside |
| M8 | Obsidian started on an empty folder, a small folder, and large folders; pages opened by link |
| M9 | Ten years generated and timed |
| M10 | A list of tricky inputs given to Bun's YAML reader; settings Obsidian had written, read by Python's |
| M11 | A hand-edited log with deliberate mistakes given to the test reader |
| M12 | Hard merge and clock cases |
| M13 | Two-way rsync of a card file compared with per-computer logs |
| M14 | Two invented months turned into reports, checked in Python and opened in Obsidian |
| M15 | Append timing, four writers at once, rsync during writing |
| M16 | Small inputs passed to the present `formats.ts` and `store.ts` |
