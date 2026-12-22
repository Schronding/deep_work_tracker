# Tests

`bun test` takes a few seconds. The browser walkthrough needs Chromium, and is skipped without it:

```
CHROMIUM=$(nix build --no-link --print-out-paths nixpkgs#chromium)/bin/chromium bun test
```

| What could go wrong | Checked by |
|---|---|
| The whole path: card, dragging, a full column, an hour, pause and resume, the note, Done and undo, a deadline, the month, starting again | `test/walkthrough.test.ts`, in a real browser |
| Minutes lost or counted twice, two devices offline together | `test/timeline.test.ts`: written cases, and hundreds of random histories |
| An alarm that doesn't ring, or rings in an empty room | `test/alarms.test.ts`: days played second by second |
| The board differs between computers | `test/cards.test.ts`: random changes, logs arriving in any order |
| A power cut, an edit by hand, a copy between computers | `test/store.test.ts` |
| Notifications, sleep, a power cut in the middle of an hour, corrections, limits, backups | `test/tracker.test.ts` |
| Two computers: a new disk, an old backup, the same text changed on both | `test/tracker.test.ts`, with the real rsync |
| Half a sentence lost because the page drew itself again | `test/walkthrough.test.ts` |
| Wrong totals | `test/month.test.ts`: a month added up by hand, and 150 random ones |
| Another account or web page using the tracker | `test/guard.test.ts` |

## By hand, on real Plasma

A test can't see a notification. After changing `src/desktop.ts`, `src/presence.ts` or `src/install.ts`, or after a new Plasma version:

1. `deepwork install`, then `deepwork status`: no problems listed.
2. "Try the alarm" with a video in full screen: it shows, it sounds, it leaves after 20 seconds, and a second sound follows.
3. `Pause` and `Meta+Space`: a message in the middle of the screen says what happened.
4. `work_minutes: 1` in `settings.md`, then an hour: type the note into the notification, and find it on the page.
5. Leave a video playing for 6 minutes without touching anything: the page still counts towards the next eye rest. Close it and wait 6 more: "resting".
