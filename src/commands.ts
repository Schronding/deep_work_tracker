// commands.ts: everything you can ask the tracker for, and the check of what arrives.
//
// To add something new: a line in Command, a case in commandFrom (what it needs), and a case in
// tracker.ts (what it does). The page, the terminal and any script then have it too.
import { isDate } from "./formats";
import type { Column, Depth, Mode, Tag } from "./types";

export type Command =
  // Timers
  | { do: "start"; mode: Mode; depth: Depth; project: string; detail: string; card: string }
  | { do: "pause" }
  | { do: "resume"; session: string }
  | { do: "toggle" } // the hotkey: pause, or resume what was paused last
  | { do: "stop"; session: string; at: number | null } // `at`: "I stopped at 14:10"
  | { do: "more"; session: string }
  | { do: "note"; session: string; text?: string; project?: string; detail?: string; skill?: string; stuck?: boolean }
  | { do: "remove"; session: string; from: number | null; to: number | null } // all of it, or one stretch
  | { do: "add time"; depth: Depth; project: string; detail: string; from: number; to: number }
  // The board
  | { do: "card"; title: string; column: Column; project: string; detail: string; due: string; link: string }
  | { do: "move"; card: string; to: Column; before: string | null; swap: string | null }
  | { do: "undo done"; card: string }
  | { do: "change"; card: string; title?: string; project?: string; detail?: string; due?: string; link?: string }
  // Projects and tags
  | { do: "project"; name: string; active: boolean }
  | { do: "rename"; what: Tag; from: string; to: string }
  // Alarms
  | { do: "quiet"; minutes: number }
  | { do: "not working" }
  | { do: "try the alarm" };

/** A command that can't be done, with the reason in words for the page. */
export class Refused extends Error {}

const COLUMNS: Column[] = ["inbox", "shallow", "deep", "done", "later", "dropped"];

/** Turns what the page (or a script) sent into a command. Anything odd is refused, not guessed. */
export function commandFrom(sent: unknown): Command {
  if (typeof sent !== "object" || sent === null) throw new Refused("That isn't a command.");
  const given = sent as Record<string, unknown>;
  const has = (name: string) => given[name] !== undefined && given[name] !== null;
  const text = (name: string, most = 200) => {
    const value = given[name] ?? "";
    if (typeof value !== "string" || value.length > most) throw new Refused(`The ${name} can have up to ${most} letters.`);
    return value;
  };
  const needed = (name: string, most?: number) => {
    if (!text(name, most).trim()) throw new Refused(`The ${name} is missing.`);
    return text(name, most);
  };
  const one = <T extends string>(name: string, of: readonly T[], normally: T): T => {
    if (!has(name)) return normally;
    return of.find((x) => x === given[name]) ?? refuse(`The ${name} can be: ${of.join(", ")}.`);
  };
  const time = (name: string) => {
    if (!has(name)) return null;
    return Number.isSafeInteger(given[name]) ? (given[name] as number) : refuse(`The ${name} isn't a time.`);
  };
  const day = (name: string) => {
    const value = text(name);
    return value === "" || isDate(value) ? value : refuse(`The ${name} date doesn't exist.`);
  };
  /** Only web pages and notes: a "javascript:" link would run in the tracker's own page. */
  const link = (name: string) => {
    const value = text(name, 1000).trim();
    return value === "" || /^(https?|obsidian):\/\//i.test(value) ? value : refuse("A link starts with https:// or obsidian://.");
  };
  const depth = () => one<Depth>("depth", ["deep", "shallow"], "shallow");
  /** Only the fields that were sent. */
  const some = (readers: Record<string, () => unknown>) =>
    Object.fromEntries(Object.entries(readers).filter(([name]) => has(name)).map(([name, read]) => [name, read()]));

  switch (given.do) {
    case "start": return { do: "start", mode: one<Mode>("mode", ["hour", "free"], "hour"), depth: depth(), project: text("project", 60), detail: text("detail"), card: text("card") };
    case "pause": return { do: "pause" };
    case "toggle": return { do: "toggle" };
    case "resume": return { do: "resume", session: needed("session") };
    case "stop": return { do: "stop", session: needed("session"), at: time("at") };
    case "more": return { do: "more", session: needed("session") };
    case "note": return {
      do: "note", session: needed("session"),
      ...some({ text: () => text("text", 2000), project: () => text("project", 60), detail: () => text("detail"), skill: () => text("skill", 60), stuck: () => given.stuck === true }),
    };
    case "remove": return { do: "remove", session: needed("session"), from: time("from"), to: time("to") };
    case "add time": return { do: "add time", depth: depth(), project: text("project", 60), detail: text("detail"), from: time("from") ?? 0, to: time("to") ?? 0 };
    case "card": return { do: "card", title: needed("title"), column: one<Column>("column", ["inbox", "shallow", "deep", "later"], "inbox"), project: text("project", 60), detail: text("detail"), due: day("due"), link: link("link") };
    case "move": return { do: "move", card: needed("card"), to: one<Column>("to", COLUMNS, "inbox"), before: has("before") ? text("before") : null, swap: has("swap") ? text("swap") : null };
    case "undo done": return { do: "undo done", card: needed("card") };
    case "change": return {
      do: "change", card: needed("card"),
      ...some({ title: () => needed("title"), project: () => text("project", 60), detail: () => text("detail"), due: () => day("due"), link: () => link("link") }),
    };
    case "project": return { do: "project", name: needed("name", 60), active: given.active !== false };
    case "rename": return { do: "rename", what: one<Tag>("what", ["project", "detail", "skill"], "detail"), from: needed("from"), to: needed("to") };
    case "quiet": return { do: "quiet", minutes: Math.min(180, Math.max(0, time("minutes") ?? 0)) };
    case "not working": return { do: "not working" };
    case "try the alarm": return { do: "try the alarm" };
    default: return refuse("The tracker doesn't know that command.");
  }
}

function refuse(why: string): never {
  throw new Refused(why);
}
