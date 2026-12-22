// types.ts: the words the rest of the code uses. Times are milliseconds since 1970 (Date.now()).

export type Depth = "deep" | "shallow";
/**
 * Four columns are on the board. Two aren't: "later" holds what doesn't fit in the inbox yet and
 * deadlines still far away, and "dropped" what you decided not to do.
 */
export type Column = "inbox" | "shallow" | "deep" | "done" | "later" | "dropped";

/**
 * A card. Each one is a file, tasks/2026/write-article-1.md, that you can edit in Obsidian.
 * The file never moves and is never deleted: a card that's done or dropped only says so.
 */
export interface Task {
  id: string; // "2026/write-article-1"
  title: string;
  column: Column;
  project: string;
  detail: string;
  due: string | null; // "2027-01-15"
  created: string; // "2026-12-22"
  /** When it was finished, and whether it was deep or shallow work. Only on done cards. */
  done: string | null; // "2026-12-22 17:40"
  depth: Depth | null;
  /** Its place in the column: smaller is higher. */
  order: number;
  /** Your own text below the settings. The tracker never changes it. */
  body: string;
}

export interface Project {
  name: string;
  color: number; // 1 to 5: which of the five project colors
  active: boolean;
}

/**
 * Something that happened. Each device writes its own events to its own log, one line each,
 * and never changes a line once written. Everything about time is worked out from these.
 * `zone` is minutes east of UTC where it happened, so a trip doesn't move past work around the day.
 */
export type Event = { at: number; zone: number; device: string } & (
  | { kind: "start"; session: string; mode: Mode; depth: Depth; project: string; detail: string; task: string; goal: number }
  | { kind: "pause"; session: string }
  | { kind: "resume"; session: string }
  | { kind: "more"; session: string; minutes: number } // "5 more minutes"
  | { kind: "stop"; session: string } // `at` can be in the past: "I stopped at 14:10"
  | { kind: "note"; session: string; text?: string; project?: string; detail?: string; skill?: string; stuck?: boolean }
  | { kind: "away"; session: string; from: number; to: number } // take this stretch out: he wasn't working
  | { kind: "void"; session: string } // started by mistake: don't count it
  | { kind: "eyes"; rested: boolean } // an eye alarm rang; did the keyboard go still?
  | { kind: "here"; from: number; to: number } // a stretch at the computer
);

export type Mode = "hour" | "free";

/** A stretch of work. `to` is null while it's still running. */
export interface Span {
  from: number;
  to: number | null;
}

export interface Session {
  id: string;
  mode: Mode;
  depth: Depth;
  project: string;
  detail: string;
  task: string;
  /** The device that started or resumed it last. */
  device: string;
  started: number;
  zone: number;
  spans: Span[];
  /** How much work an hour holds: 55 minutes, plus any "5 more". 0 for free timers. */
  goal: number;
  /** When it ended, and how. Null while it's running or paused. */
  ended: number | null;
  how: "goal" | "stopped" | "replaced" | "left paused" | null;
  pauses: number;
  note: string;
  skill: string;
  stuck: boolean;
}
