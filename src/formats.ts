// formats.ts: how an event looks in the log, and back. One line each, easy to read in Obsidian
// and to correct by hand:
//
//   - 2026-12-22 09:00:12 -06:00 | start | session: tbzk5l7q | mode: hour | depth: deep
//
// Two rules keep hand edits safe. What the tracker can't read, it reports with its line number,
// and never guesses or deletes. And a field it doesn't know, it leaves alone.
import type { Column, Depth, Event, Mode, Tag } from "./types";

// ---- Times -------------------------------------------------------------------------------

const two = (n: number) => String(n).padStart(2, "0");

/** Minutes east of UTC on this computer at that time: -360 in Mexico City. */
export const zoneAt = (ms: number) => -new Date(ms).getTimezoneOffset();

/** "2026-12-22 09:00:12", the wall clock in that zone. */
export function wallClock(ms: number, zone: number): string {
  return new Date(ms + zone * 60_000).toISOString().slice(0, 19).replace("T", " ");
}

export function writeTime(ms: number, zone: number): string {
  const size = Math.abs(zone);
  return `${wallClock(ms, zone)} ${zone < 0 ? "-" : "+"}${two(Math.floor(size / 60))}:${two(size % 60)}`;
}

export function readTime(text: string): { at: number; zone: number } | null {
  const m = /^(\d{4}-\d\d-\d\d)[ T](\d\d:\d\d)(:\d\d)? ?([+-])(\d\d):?(\d\d)$/.exec(text.trim());
  if (!m || !isDate(m[1])) return null;
  const zone = (m[4] === "-" ? -1 : 1) * (Number(m[5]) * 60 + Number(m[6]));
  const at = Date.parse(`${m[1]}T${m[2]}${m[3] ?? ":00"}Z`) - zone * 60_000;
  return Number.isNaN(at) ? null : { at, zone };
}

/** A real day: JavaScript itself would quietly turn 31 February into 3 March. */
export function isDate(text: unknown): text is string {
  if (typeof text !== "string" || !/^\d{4}-\d\d-\d\d$/.test(text)) return false;
  const day = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(day.getTime()) && day.toISOString().startsWith(text);
}

// ---- Lines ---------------------------------------------------------------------------------

/** One line of text: no line breaks, and no " | ", which separates the parts. */
export const oneLine = (text: string) => text.replace(/\s+/g, " ").replace(/ ?\| ?/g, " / ").trim();

type Value = string | number | boolean | undefined;

export function writeEvent(event: Event): string {
  const { at, zone, device: _, kind, ...rest } = event;
  const fields: Record<string, Value> = rest;
  if ("from" in event && event.kind !== "rename") {
    fields.from = writeTime(event.from, zone);
    fields.to = writeTime(event.to, zone);
  }
  if (event.kind === "start") {
    delete fields.goal;
    if (event.goal) fields.minutes = event.goal / 60_000;
  }
  // An empty field says something only where it can clear what was there before.
  const clears = kind === "note" || kind === "change";
  const parts = Object.entries(fields)
    .filter(([, value]) => value !== undefined && (value !== "" || clears))
    .map(([name, value]) => `${name}: ${typeof value === "boolean" ? (value ? "yes" : "no") : oneLine(String(value))}`.trim());
  return `- ${[writeTime(at, zone), kind, ...parts].join(" | ")}`;
}

/** The event on this line, "not a line" for headings and text, or "unreadable". */
export function readEvent(line: string, device: string): Event | "not a line" | "unreadable" {
  const m = /^\s*(?:[-*+] +|(?=\d{4}-\d\d-\d\d[ T]\d))(.*\S)\s*$/.exec(line); // a forgotten dash is fine
  if (!m) return "not a line";
  const [when = "", kind = "", ...parts] = m[1]!.split(/ *\| */);
  const time = readTime(when);
  if (!time) return "unreadable";

  const given: Record<string, string> = {};
  for (const part of parts) {
    const colon = part.indexOf(":");
    if (colon > 0) given[part.slice(0, colon).trim().toLowerCase()] = part.slice(colon + 1).trim();
  }
  try {
    return { ...time, device, ...read(kind.trim().toLowerCase(), given) } as Event;
  } catch {
    return "unreadable";
  }
}

const COLUMNS: Column[] = ["inbox", "shallow", "deep", "done", "later", "dropped"];

/** Reads the fields of one kind of event. Throws when one is missing or makes no sense. */
function read(kind: string, given: Record<string, string>): object {
  const text = (name: string) => given[name] ?? "";
  const needed = (name: string) => given[name] || fail();
  const one = <T extends string>(name: string, of: readonly T[]): T => of.find((x) => x === given[name]?.toLowerCase()) ?? fail();
  const number = (name: string) => (given[name] && Number.isFinite(Number(given[name])) ? Number(given[name]) : fail());
  const yes = (name: string) => (/^(yes|true)$/i.test(text(name)) ? true : /^(no|false)$/i.test(text(name)) ? false : fail());
  const time = (name: string) => readTime(text(name))?.at ?? fail();
  const day = (name: string) => (text(name) === "" || isDate(given[name]) ? text(name) : fail());
  /** Only the fields that are there: { title: "x" } but not { title: undefined }. */
  const some = (readers: Record<string, (name: string) => unknown>) =>
    Object.fromEntries(Object.entries(readers).filter(([name]) => given[name] !== undefined).map(([name, reader]) => [name, reader(name)]));

  switch (kind) {
    case "start": {
      const mode = one<Mode>("mode", ["hour", "free"]);
      return {
        kind, session: needed("session"), mode, depth: one<Depth>("depth", ["deep", "shallow"]),
        project: text("project"), detail: text("detail"), card: text("card"), goal: mode === "hour" ? number("minutes") * 60_000 : 0,
      };
    }
    case "pause": case "resume": case "stop": case "void":
      return { kind, session: needed("session") };
    case "more":
      return { kind, session: needed("session"), minutes: number("minutes") };
    case "note":
      return { kind, session: needed("session"), ...some({ text, project: text, detail: text, skill: text, stuck: yes }) };
    case "away":
      return { kind, session: needed("session"), from: time("from"), to: time("to") };
    case "eyes":
      return { kind, rested: yes("rested") };
    case "here":
      return { kind, from: time("from"), to: time("to") };
    case "card":
      return {
        kind, card: needed("card"), title: needed("title"), column: one("column", COLUMNS), project: text("project"),
        detail: text("detail"), due: day("due"), link: text("link"), order: number("order"),
      };
    case "change": {
      const column = () => one("column", COLUMNS);
      return { kind, card: needed("card"), ...some({ title: needed, column, project: text, detail: text, due: day, link: text, order: number, undo: yes }) };
    }
    case "project":
      return { kind, project: needed("project"), ...some({ color: number, active: yes }) };
    case "rename":
      return { kind, what: one<Tag>("what", ["project", "detail", "skill"]), from: needed("from"), to: needed("to") };
    default:
      return fail(); // perhaps from a newer version of the tracker
  }
}

function fail(): never {
  throw new Error("unreadable");
}
