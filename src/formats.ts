// formats.ts: how things look in the Markdown files, and back.
//
// Two shapes, both easy to read in Obsidian and to change by hand:
//
//   A list line, for the logs and projects.md:
//     - 2026-12-22 09:00:12 -06:00 | start | session: tbzk5l7q | mode: hour | depth: deep
//
//   A note with settings on top, for each card and for settings.md:
//     ---
//     title: Write article 1
//     column: deep
//     ---
//     Anything you like.
//
// Two rules keep hand edits safe: what the tracker can't read, it reports and never deletes;
// and what it doesn't know (a field you added in Obsidian), it leaves as it is.
import type { Column, Depth, Event, Mode, Project, Task } from "./types";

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
  if (!m) return null;
  const zone = (m[4] === "-" ? -1 : 1) * (Number(m[5]) * 60 + Number(m[6]));
  const at = Date.parse(`${m[1]}T${m[2]}${m[3] ?? ":00"}Z`) - zone * 60_000;
  return Number.isNaN(at) ? null : { at, zone };
}

export const isDate = (text: unknown): text is string =>
  typeof text === "string" && /^\d{4}-\d\d-\d\d$/.test(text) && new Date(`${text}T00:00:00Z`).toISOString().startsWith(text);

// ---- List lines --------------------------------------------------------------------------

/** One line of text: no line breaks, and no " | ", which separates the parts. */
export const oneLine = (text: string) => text.replace(/\s+/g, " ").replace(/ ?\| ?/g, " / ").trim();

function join(parts: string[], fields: Record<string, string | number | boolean | undefined>): string {
  const named = Object.entries(fields)
    .filter(([, value]) => value !== undefined && value !== "")
    .map(([name, value]) => `${name}: ${typeof value === "boolean" ? (value ? "yes" : "no") : oneLine(String(value))}`);
  return `- ${[...parts, ...named].join(" | ")}`;
}

/** The parts of "- a | b | name: value". Null when it isn't a list line. */
function split(line: string): string[] | null {
  const m = /^\s*[-*] +(.*\S)\s*$/.exec(line);
  return m ? m[1]!.split(/ *\| */) : null;
}

function fieldsOf(parts: string[]): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const part of parts) {
    const colon = part.indexOf(":");
    if (colon > 0) fields[part.slice(0, colon).trim()] = part.slice(colon + 1).trim();
  }
  return fields;
}

// ---- The log -----------------------------------------------------------------------------

export function writeEvent(event: Event): string {
  const time = writeTime(event.at, event.zone);
  switch (event.kind) {
    case "start":
      return join([time, "start"], {
        session: event.session, mode: event.mode, depth: event.depth, project: event.project,
        detail: event.detail, task: event.task, minutes: event.goal ? event.goal / 60_000 : undefined,
      });
    case "pause": case "resume": case "stop": case "void":
      return join([time, event.kind], { session: event.session });
    case "more":
      return join([time, "more"], { session: event.session, minutes: event.minutes });
    case "away":
      return join([time, "away"], { session: event.session, from: writeTime(event.from, event.zone), to: writeTime(event.to, event.zone) });
    case "note":
      return join([time, "note"], {
        session: event.session, project: event.project, detail: event.detail, skill: event.skill,
        stuck: event.stuck, text: event.text,
      });
    case "eyes":
      return join([time, "eyes"], { rested: event.rested });
    case "here":
      return join([time, "here"], { from: writeTime(event.from, event.zone), to: writeTime(event.to, event.zone) });
  }
}

/** The event on this line, "not a line" for headings and text, or "unreadable". */
export function readEvent(line: string, device: string): Event | "not a line" | "unreadable" {
  const parts = split(line);
  if (!parts) return "not a line";
  const time = readTime(parts[0]!);
  if (!time) return "unreadable";
  const kind = parts[1] ?? "";
  const f = fieldsOf(parts.slice(2));
  const base = { at: time.at, zone: time.zone, device };
  const session = f.session ?? "";
  if (kind === "eyes") return { ...base, kind, rested: f.rested === "yes" };
  if (kind === "here" || kind === "away") {
    const from = readTime(f.from ?? "")?.at;
    const to = readTime(f.to ?? "")?.at;
    if (from === undefined || to === undefined) return "unreadable";
    return kind === "here" ? { ...base, kind, from, to } : session ? { ...base, kind, session, from, to } : "unreadable";
  }
  if (!session) return "unreadable";
  switch (kind) {
    case "start": {
      const mode: Mode = f.mode === "free" ? "free" : "hour";
      const minutes = Number(f.minutes ?? 55);
      return {
        ...base, kind, session, mode, depth: f.depth === "deep" ? "deep" : "shallow",
        project: f.project ?? "", detail: f.detail ?? "", task: f.task ?? "",
        goal: mode === "hour" ? (minutes > 0 ? minutes : 55) * 60_000 : 0,
      };
    }
    case "pause": case "resume": case "stop": case "void":
      return { ...base, kind, session };
    case "more":
      return { ...base, kind, session, minutes: Number(f.minutes) > 0 ? Number(f.minutes) : 5 };
    case "note":
      return {
        ...base, kind, session,
        ...(f.text !== undefined && { text: f.text }), ...(f.project !== undefined && { project: f.project }),
        ...(f.detail !== undefined && { detail: f.detail }), ...(f.skill !== undefined && { skill: f.skill }),
        ...(f.stuck !== undefined && { stuck: f.stuck === "yes" }),
      };
    default:
      return "unreadable"; // perhaps from a newer version of the tracker
  }
}

// ---- Notes with settings on top ----------------------------------------------------------

export interface Note {
  fields: Record<string, unknown>;
  body: string;
  /** Why the settings couldn't be read, if they couldn't. */
  problem?: string;
}

const TOP = /^---[ \t]*\r?\n(?:([\s\S]*?)\r?\n)??---[ \t]*(?:\r?\n|$)/;

export function readNote(text: string): Note {
  const m = TOP.exec(text);
  if (!m) return { fields: {}, body: text };
  const body = text.slice(m[0].length);
  const block = m[1] ?? "";
  try {
    const fields = Bun.YAML.parse(block) as unknown;
    if (fields === null || fields === undefined) return { fields: {}, body };
    if (typeof fields === "object" && !Array.isArray(fields)) return { fields: fields as Record<string, unknown>, body };
  } catch { /* below */ }
  // YAML gives up on the whole block for one slip, such as "title: Exam: statistics". Typed by
  // hand, that's an easy one to make, so read it again line by line.
  const fields: Record<string, unknown> = {};
  let problem: string | undefined;
  for (const line of block.split(/\r?\n/)) {
    const pair = /^([^\s:#-][^:]*):(?:\s+(.*))?$/.exec(line);
    if (pair) {
      const raw = (pair[2] ?? "").trim();
      try {
        fields[pair[1]!.trim()] = (Bun.YAML.parse(`x: ${raw}`) as { x: unknown }).x;
      } catch {
        fields[pair[1]!.trim()] = raw;
      }
    } else if (line.trim() && !/^\s|^- |^#/.test(line)) problem ??= `can't read this line: ${line.trim()}`;
  }
  return { fields, body, ...(problem && { problem }) };
}

/** A value as YAML would read it back unchanged. Quoted only when it has to be. */
function yaml(value: string | number): string {
  if (typeof value === "number") return String(value);
  const plain = /^[\p{L}\p{N}(][^\n\r\t]*$/u.test(value) && !/: |:$| #|\s$/.test(value);
  if (plain) {
    try {
      const back = Bun.YAML.parse(`x: ${value}`) as { x?: unknown };
      if (back.x === value || isDate(value)) return value;
    } catch { /* needs quotes */ }
  }
  return JSON.stringify(value);
}

/**
 * Changes some settings on top of a note and leaves everything else exactly as it is: the
 * other settings, their order, and your text. Null removes a setting.
 */
export function changeNote(text: string, changes: Record<string, string | number | null>): string {
  const m = TOP.exec(text);
  const lines = m?.[1]?.split(/\r?\n/) ?? [];
  const body = m ? text.slice(m[0].length) : text;
  for (const [name, value] of Object.entries(changes)) {
    const at = lines.findIndex((line) => line.startsWith(`${name}:`));
    let end = at + 1; // a setting can go on for more lines, indented or as a list
    while (at >= 0 && end < lines.length && /^(\s+\S|- )/.test(lines[end]!)) end++;
    const line = value === null ? [] : [`${name}: ${yaml(value)}`];
    if (at >= 0) lines.splice(at, end - at, ...line);
    else lines.push(...line);
  }
  return `---\n${lines.filter((line) => line !== "").join("\n")}\n---\n${body}`;
}

// ---- Cards -------------------------------------------------------------------------------

const COLUMNS: Column[] = ["inbox", "shallow", "deep", "done", "later", "dropped"];
const text = (value: unknown) => (value === null || value === undefined ? "" : value instanceof Date ? value.toISOString().slice(0, 10) : String(value));

export function readTask(id: string, file: string): Task & { problem?: string } {
  const { fields: f, body, problem } = readNote(file);
  const column = COLUMNS.includes(f.column as Column) ? (f.column as Column) : "inbox";
  const due = text(f.due).slice(0, 10);
  return {
    id, column, body,
    title: text(f.title) || id.split("/").at(-1)!,
    project: text(f.project), detail: text(f.detail),
    due: isDate(due) ? due : null,
    created: text(f.created).slice(0, 10),
    done: column === "done" ? text(f.done).replace("T", " ") || null : null,
    depth: f.depth === "deep" || f.depth === "shallow" ? (f.depth as Depth) : null,
    order: Number.isFinite(Number(f.order)) ? Number(f.order) : 0,
    ...(problem && { problem }),
  };
}

export function taskFields(task: Task): Record<string, string | number | null> {
  return {
    title: task.title, column: task.column, project: task.project || null, detail: task.detail || null,
    due: task.due, created: task.created, order: task.order, depth: task.depth, done: task.done?.replace(" ", "T") ?? null,
  };
}

/** A file name from a title: "¿Qué sigue? Artículo 1" becomes "que-sigue-articulo-1". */
export function slug(title: string): string {
  const plain = title.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  return plain.replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60).replace(/-+$/, "") || "card";
}

// ---- Projects ----------------------------------------------------------------------------

export const writeProject = (p: Project) => join([oneLine(p.name)], { color: p.color, active: p.active });
export function readProject(line: string): Project | null {
  const parts = split(line);
  if (!parts?.[0]) return null;
  const f = fieldsOf(parts.slice(1));
  const color = Number(f.color);
  return { name: parts[0], color: color >= 1 && color <= 5 ? Math.floor(color) : 1, active: f.active !== "no" };
}
