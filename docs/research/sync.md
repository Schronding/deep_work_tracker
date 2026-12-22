# Sync, merging offline records, and backups

Researched 22 December 2026, for one person with two computers (one always on, one that sleeps), NixOS, and data kept in Markdown files.

**How to read the marks.** **[M]** measured (the test is named). **[R]** read in official documentation or source code. **[Rc]** recalled from memory, not checked. **[I]** inferred: my judgement from the above.

**Limits of the tests.** Both "computers" were two folders, or two copies of a program, on one machine. A wrong clock was imitated by setting file times. "Offline" meant paused. Nothing ran over a real network.

**Test names.**

| Name | Test |
|---|---|
| R1-R7 | rsync scenarios |
| U1-U8, U9 | Unison scenarios; its merge program |
| S1-S7 | Syncthing scenarios |
| M1, M2 | per-field merge over Syncthing; separate logs over Syncthing |
| K | rsync killed during a copy |
| L1, L2 | delay, Unison and Syncthing |

## Short answer

1. **Do not use two-way rsync.** It lost edits and still reported success (exit code 0). [M: R1, R2, R5]
2. **A one-way mirror on each computer can work**, if the tracker does the merging and remembers the last version it saw from the other side. Without that memory it cannot tell "they changed it" from "I changed it". [I]
3. **Syncthing is the ready-made alternative.** In every "both edited" test it kept both versions, even with a wrong clock. [M: S1, S2, S7] It adds a background service with its own settings and web page.
4. **Keep one writer per log file, and one file per card.** Logs then cannot conflict. [M: M2]
5. **Store events, not finished sessions.** [I]
6. **No computer needs to hold the master copy.** The always-on one is a good place for backups. [I]
7. **Sync is not backup.** Use restic, on a second disk, and practise restoring. An off-site copy of a few megabytes fits several free allowances. [R]

## What each tool did

| Scenario | rsync 3.5.2, two-way with `--update` | Unison 2.54.0 | Syncthing 2.1.7 | git | Obsidian Sync (docs only) |
|---|---|---|---|---|---|
| Same file edited on both | Newer replaced older; older edit gone [M: R1] | Skipped both, reported a conflict until resolved [M: U1] | Newer kept the name; older became a "conflict copy" [M: S1] | Not tested | Merges Markdown text, or makes a conflict file, as set per device [R] |
| Different files edited | Both arrived [M: R3] | Both arrived [M: U2] | Both arrived [M: S3] | Not tested | Not tested |
| Delete, other side unchanged | Without `--delete` the file came back [M: R4] | Deleted on both [M: U3] | Delete travels [R] | Not tested | Not tested |
| Delete on one, edit on other | Not tested | Conflict, edit kept [M: U4] | Edit after delete: file survived. Edit before delete: **only the conflict copy survived** [M: S4] | Not tested | Not tested |
| Rename on one, edit on other | Both names exist [M: R6] | New name copied; old name flagged as conflict [M: U5] | Both names exist [M: S5] | Not tested | Not tested |
| Slow clock on one | 10 minutes slow: the later edit was destroyed [M: R2] | Same loss if told `prefer newer` [M: U7] | 10 minutes slow: the "wrong" side won, the other kept as a copy [M: S2] | Not tested | Not tested |
| Same second, same size, different text | Saw no difference; sides stayed different [M: R7] | Conflict [M: U8] | Conflict copy [M: S7] | Not tested | Not tested |
| `--delete`, laptop copies first | A new file on the other side was destroyed [M: R5] | - | - | - | - |
| Copy cut off half way | Old file intact; a 17 MB temporary file stayed, and the next two-way pass copied it across [M: K] | Temporary file, then swapped in; safe to interrupt [R] | Temporary file, then swapped in; kept up to a day [R]. My kill test failed to run | Not tested | Not tested |
| Delay until a change arrives | When you next run it | 0.5 to 1.0 s in watch mode [M: L1] | See below [M: L2] | When you commit and exchange | Not tested |

**Syncthing delay** [M: L2], by the setting `fsWatcherDelayS` (how long it gathers changes before looking):

| Setting | Arrival time |
|---|---|
| 10 (default) | 7 to 16 s, median 8 s |
| 1 | 2.3 s |
| 0.1 | 1.4 s |

After restarting the "laptop" service, a waiting change arrived in 2 to 12 s. Deletes are held a further minute. [R: [Syncthing syncing](https://docs.syncthing.net/users/syncing.html)]

Other points:

- Syncthing "conflict copies" are ordinary files and are themselves synced. [R: same page]
- Unison can call your own merge program. A small field-by-field one worked. [M: U9] Versions 2.52 and newer work together. [R: [Unison manual](https://github.com/bcpierce00/unison)]
- **git** was not tested. Its built-in "union" merge keeps lines from both sides, often in random order, and by default an unclean shutdown can lose recent work. [R: git manual, `gitattributes` and `core.fsync`]
- **Obsidian Sync** is from its [help pages](https://github.com/obsidianmd/obsidian-help) only. [R]
- **Mutagen** was not tested. Its safe two-way mode records conflicts rather than losing data [R: [docs](https://mutagen.io/documentation/synchronization)].

## Three ways to lay out the data

| Layout | Conflicts | Verdict [I] |
|---|---|---|
| (a) One database file (SQLite) | Offline work on both sides means two different databases. Plain rsync of one in use can give a corrupt copy [R: [SQLite](https://sqlite.org/rsync.html)]. Its `sqlite3_rsync` tool copies safely but one way only [R] | Avoid |
| (b) One board file and one log file, shared | Every offline session on both sides edits the same file [I, from the "same file" row] | Avoid |
| (c) One file per card; one log per device | Logs never conflict: 100 lines from each side, no conflict copies [M: M2]. A card conflicts only if both change that card | **Use** |

### Merge rules

- **One writer per file.** ActivityWatch's sync does this so as to need no conflict handling. [R: [aw-sync](https://github.com/ActivityWatch/aw-server-rust/tree/master/aw-sync)]
- **Grow-only set.** If things are only added, merging is just "take everything". Both sides reach the same result in any order. [R: [Shapiro et al.](https://inria.hal.science/inria-00555588/document)] Log lines are such a set. [I]
- **Last writer wins, per field.** Each field carries its own time; the later one wins. It depends on the clocks: a wrong clock picks the wrong winner. [I] In a test, both sides merged the same conflicts while disconnected and ended with identical files: 5 cases, 0 failures. [M: M1]
- **Done wins.** A finished card stays finished, whatever the times say. [M: M1]
- **Column limits cannot be guaranteed offline.** Each side can fill the last free place. [I; the paper above says the like of a counter that must stay positive] After merging, show the column as over its limit and refuse new cards there.
- **Two timers started offline.** Put all events in time order. A start or resume pauses whatever was running. No minute counts twice, and every device computes the same answer. [I] This is what `src/timeline.ts` does.
- [Hybrid logical clocks](https://cse.buffalo.edu/tech-reports/2014-04.pdf) (times with a counter added) are more than one person needs. [I]

## Events or finished sessions?

| | Events (start, pause, resume, stop, note) | Finished intervals |
|---|---|---|
| Pause on one device, resume on the other | One more line in that device's log | Both must edit the same record |
| Crash | The start is already saved | An unfinished interval may exist nowhere |
| Later correction | Add a line | Edit the record; risk of conflict |
| Reading it in a notes app | Longer, needs adding up | Easier |
| Month analysis | Replay first | Ready to add up |

All rows [I]. At about 20 sessions a day, replaying is cheap.

Prior art [R]: [klog](https://github.com/jotaen/klog/blob/main/Specification.md) stores ranges and allows one open range per day record. [hledger's timeclock](https://hledger.org/hledger.html) stores clock-in and clock-out lines, and ignores time zones. The [Timewarrior sync server](https://github.com/timewarrior-synchronize/timew-sync-server) splits overlapping intervals. [Super Productivity](https://github.com/super-productivity/super-productivity) syncs a log of operations; its own notes say its running timer is per device and overlapping time on one task counts twice.

## The mirror plan

> Each computer keeps a one-way rsync mirror of the other's data folder. The laptop starts both copies over SSH, and the tracker merges from the mirror into its own folder.

**Does it avoid the losses seen with two-way rsync?** rsync never writes into a live folder, so it cannot itself destroy an edit (R1, R2) or a new file (R5). [I] The risk moves into the tracker's merge. The plan as a whole has not been tested.

It must get these right [I unless marked]:

1. **A remembered base.** Keep the last version of each card seen from the other side. If theirs equals the base, do nothing. If only theirs changed, take it. If both changed, merge field by field against the base. Without this, an old mirror copy looks like a second edit: removed text returns, and a field changed on one side can be dropped.
2. **Times.** Keep `-a`, which carries file times over. [R] A merge writes a new file with a new time, so do not let file times alone decide who is newer. Better: put a time on each changed field. Leave `--update` off the mirror, so the mirror always matches the source.
3. **Same size, same second.** Use `--checksum`, which compares contents. [R] `column: deep` and `column: done` are the same length.
4. **Partial copies.** rsync replaces one file at a time [R] but not the folder as a whole. A card may arrive without its log line, and a log may end in half a line. Exclude hidden files, so temporary files are ignored [M: K shows they stay]. Never save a conclusion drawn from a half-arrived set.
5. **Logs.** Copy only the *other* device's log folder. The mirror also holds an old copy of your own. Write it whole (temporary file, then rename), and never replace a longer log with a shorter one.
6. **Deletions.** `--delete` is safe on the mirror, and only there. A vanished card must not delete or recreate anything by itself: if it is in the base and unchanged here, it was deleted on one side; keep the app's "dropped" column as the real way to remove. A missing or empty mirror means "no news".
7. **Renames.** A rename looks like one delete and one new card. Put a fixed identifier inside each card.
8. **Same title on both sides.** Two new cards can get the same file name while apart. With identifiers, keep both.
9. **Wrong clocks.** rsync does not need the clocks to agree here. The tracker does: the current code ignores events dated in the future, so a fast clock on one side hides them on the other until time catches up.
10. **Silence.** Show "last successful copy: ..." on the page, and report a failed copy.

**Compared with Syncthing, for a non-expert** [I]:

| | Mirror plan | Syncthing |
|---|---|---|
| Extra moving parts | Two rsync commands and a timer; uses SSH | A service on each computer, device IDs, a web page |
| Who keeps both versions | Your code | Syncthing, without being asked |
| Deletes | Never spread unless the tracker does it | Spread on their own |
| When it breaks | Silent unless the tracker says so | Its web page shows status [Rc] |
| Delay | The timer interval (not measured) | About 8 s by default [M: L2] |
| Code to test | More: base, merge, deletions | Less, but conflict copies must still be handled |

I would take the mirror plan, because nothing outside the tracker changes live files. If the merge code proves hard to get right, take Syncthing.

## Backups

Sync copies mistakes and deletions, so it is not a backup. [I; see R1, R5]

| Choice | Notes |
|---|---|
| **restic 0.20.0** (use) | Encrypted, keeps dated snapshots, has a NixOS module [R] |
| Borg 1.4.5 | Also good; version 2 is still a beta [R] |
| Dated archive files | Simplest; you write the clean-up and checking yourself [I] |
| git history | Good for seeing changes; on the same disk it is not a backup [I] |

**Restore test**, monthly [I]: restore the newest snapshot into a new, empty folder with `restic restore latest --target`, compare it with the live data, and open it with the tracker. `restic check` checks the structure; adding `--read-data` also reads every stored byte. [R: [restic docs](https://restic.readthedocs.io/en/stable/045_working_with_repos.html)] No backup or restore was run in this research.

### Off-site copy, if ever wanted

Prices checked 22 December 2026. restic encrypts before upload. [R]

| Service | Free | Paid | Note |
|---|---|---|---|
| [Backblaze B2](https://www.backblaze.com/cloud-storage/pricing) | First 10 GB | from $6.95/TB a month | No date on the page |
| [BorgBase](https://www.borgbase.com/) | 10 GB, 2 repositories | from $30 a year | restic and Borg, append-only option |
| [Cloudflare R2](https://developers.cloudflare.com/r2/pricing/) | 10 GB-month | $0.0185/GB-month for subscriptions from 1 January 2027 | Page dated 15 December 2026 |
| [Hetzner Storage Box](https://www.hetzner.com/storage/storage-box/) | none | from €3.20 a month for 1 TB, without VAT | |
| [Tarsnap](https://www.tarsnap.com/) | none | $0.25/GB-month, plus $0.25/GB transferred | Prepaid |

For a few megabytes the cheapest is free. [I] I would pick BorgBase for append-only (the computer can add backups but not erase them), or B2.

## Recommended settings

**Copying** (flags from the rsync 3.5.2 manual [R]; this combination is **not tested**). Run on the laptop from a timer, for example every minute:

```
rsync -a --checksum --delete --fsync --exclude='.*' \
  desktop:DATA/ MIRROR-OF-DESKTOP/
rsync -a --checksum --delete --fsync --exclude='.*' \
  DATA/ desktop:MIRROR-OF-LAPTOP/
```

**Backup**, on the always-on computer (option names [R]; the numbers are my choice [I]):

```nix
services.restic.backups.tracker = {
  user = "YOU";              # the default is root
  paths = [ "/path/to/DATA" ];
  repository = "/path/on/another/disk";
  passwordFile = "/path/to/password-file";
  initialize = true;
  timerConfig = { OnCalendar = "daily"; Persistent = true; };
  pruneOpts = [
    "--keep-daily 14" "--keep-weekly 8" "--keep-monthly 24"
  ];
  runCheck = true;
  checkOpts = [ "--read-data" ];
};
```

Keep a copy of the password somewhere else. Without it the backups cannot be read. [Rc]

**If Syncthing is chosen instead** (`services.syncthing`):

- `user` set to you; `openDefaultPorts = false` (the default [R]); open TCP 22000 on the private network only.
- Under `settings.options`: `globalAnnounceEnabled`, `localAnnounceEnabled`, `relaysEnabled`, `natEnabled`, `crashReportingEnabled` all `false`; `urAccepted = -1` (no usage reports); `listenAddresses` set to the private address only.
- On the folder: `fsWatcherDelayS = 1`, `maxConflicts = -1` (keep every conflict copy [R]).
- Protect the web page with a user name **and** password; a password alone does not switch protection on. [R: source]
- Out of the box it starts with public discovery and relays on [M: log]. The NixOS module applies your settings after the service starts [R], so a first start may briefly reach public servers [I].

## Avoid

- Two-way rsync, with or without `--update` or `--delete`.
- "Newest file wins" anywhere, including Unison's `prefer newer`.
- One shared database, board or log file.
- Two sync tools on the same folder. [I]
- Calling a synced copy a backup.

## Tests the build should reproduce

1. Each side changes a different field of one card.
2. Both change the same field; also with one clock 10 minutes slow.
3. One side removes text, the other leaves the card alone.
4. One side finishes a card, the other moves it later.
5. Delete against edit, in both orders; also a conflict copy whose original is gone.
6. Rename against edit.
7. Both create a card with the same title.
8. Copy killed half way: hidden temporary file, half a log line, card without its log.
9. Mirror empty, missing, or older than last time.
10. Same size and same second, different content.
11. Events dated in the future.
12. Two timers started offline.
13. Restore from backup into an empty folder and open it.

## What could not be confirmed

- The mirror plan has not been run at all.
- git, Mutagen and Obsidian Sync were not tested.
- No real network, no two real machines, no real power cut. A killed program is only a stand-in.
- Syncthing: the tests for a kill during a copy, its web page's exposure, and its fastest settings did not complete. Given an address that did not exist yet, it kept retrying; whether it connects once the address appears was not seen.
- Backup and restore were not run.
- Whether the free storage plans need a payment card.
