// types.ts: the words the rest of the code uses. Times are milliseconds since 1970 (Date.now()).

export type Depth = "deep" | "shallow";
export type Mode = "hour" | "free";
/**
 * Four columns are on the board. Two aren't: "later" holds what doesn't fit yet and deadlines
 * still far away, and "dropped" what you decided not to do.
 */
export type Column = "inbox" | "shallow" | "deep" | "done" | "later" | "dropped";

/**
 * Something that happened. Each device writes its own events to its own log, one line each, and
 * never changes a line once written. Everything else (the timers, the board, the month) is worked
 * out from them, so no fact is stored twice, and two devices can't contradict each other.
 * `zone` is minutes east of UTC where it happened, so a trip doesn't move past work around the day.
 */
export type Event = { at: number; zone: number; device: string } & (
  // Work
  | { kind: "start"; session: string; mode: Mode; depth: Depth; project: string; detail: string; card: string; goal: number }
  | { kind: "pause"; session: string }
  | { kind: "resume"; session: string }
  | { kind: "more"; session: string; minutes: number } // "5 more minutes"
  | { kind: "stop"; session: string } // `at` can be in the past: "I stopped at 14:10"
  | { kind: "note"; session: string; text?: string; project?: string; detail?: string; skill?: string; stuck?: boolean }
  | { kind: "away"; session: string; from: number; to: number } // take this stretch out: it wasn't work
  | { kind: "void"; session: string } // started by mistake: don't count it
  // Eyes and presence
  | { kind: "eyes"; rested: boolean } // an eye alarm rang; did the keyboard go still?
  | { kind: "here"; from: number; to: number } // a stretch at the computer
  // The board
  | { kind: "card"; card: string; title: string; column: Column; project: string; detail: string; due: string; link: string; order: number }
  | { kind: "change"; card: string; title?: string; column?: Column; project?: string; detail?: string; due?: string; link?: string; order?: number; undo?: boolean }
  | { kind: "project"; project: string; color?: number; active?: boolean }
  | { kind: "rename"; what: Tag; from: string; to: string } // also how two spellings of a tag become one
);

export type Tag = "project" | "detail" | "skill";

/** An event before the tracker adds when, where and on which device. */
export type Happening = Event extends infer E ? (E extends Event ? Omit<E, "at" | "zone" | "device"> : never) : never;

/** A stretch of work. `to` is null while it's still running. */
export interface Span {
  from: number;
  to: number | null;
}

/** What the "start", "pause", "note"... events of one session add up to (timeline.ts). */
export interface Session {
  id: string;
  mode: Mode;
  depth: Depth;
  project: string;
  detail: string;
  card: string;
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

/** What the "card" and "change" events of one card add up to (cards.ts). */
export interface Card {
  id: string;
  title: string;
  column: Column;
  project: string;
  detail: string;
  due: string; // "2027-01-15", or "" for none
  link: string; // a note in Obsidian or a web page, or ""
  /** Its place in the column: smaller is higher. */
  order: number;
  created: number;
  /** When it came into its column. */
  moved: number;
  /** When it was finished, the time zone there, and the column it came from. Null if it isn't. */
  done: { at: number; zone: number; from: Column } | null;
}

export interface Project {
  name: string;
  color: number; // 1 to 5: which of the five project colors
  active: boolean;
}
