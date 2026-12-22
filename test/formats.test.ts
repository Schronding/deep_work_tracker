// The files: what's written comes back the same, and nothing a person typed gets lost.
import { describe, expect, test } from "bun:test";
import * as F from "../src/formats";
import type { Event, Task } from "../src/types";
import { randomFrom } from "./random";

const AT = Date.UTC(2026, 11, 22, 15, 0, 12);
const base = { at: AT, zone: -360, device: "desktop" };

// Text people really type, and text that breaks naive formats.
const NASTY = [
  "Finished the outline", "Exam: statistics", "a | b || c", "¿Qué sigue? Sí, artículo №1", "#hash", "a #b", "- dash", "* star",
  "no", "yes", "true", "null", "~", "007", "1.10", "1e3", "12:30", "2027-01-15", "'single'", '"double"', "it's", "back\\slash", "[x, y]", "{a: 1}",
  "@at", "`tick`", "%", "&anchor", "!tag", "> quote", "ends with colon:", "  spaces  ", "emoji 🧑‍🚀", "日本語", "[[wiki link]]", "a\tb", "---", "...", "?", "$1 $&",
];

describe("times", () => {
  test("carry their time zone, so they mean the same everywhere", () => {
    expect(F.writeTime(AT, -360)).toBe("2026-12-22 09:00:12 -06:00");
    expect(F.writeTime(AT, 330)).toBe("2026-12-22 20:30:12 +05:30");
    for (const zone of [-360, 0, 330, 845, -210]) expect(F.readTime(F.writeTime(AT, zone))).toEqual({ at: AT, zone });
  });
  test("typed by hand, seconds and the T are optional", () => {
    expect(F.readTime("2026-12-22T09:00 -06:00")!.at).toBe(AT - 12_000);
    expect(F.readTime("yesterday")).toBeNull();
    expect(F.readTime("2026-13-45 09:00 -06:00")).toBeNull();
  });
});

describe("the log", () => {
  const events: Event[] = [
    { ...base, kind: "start", session: "tbzk5l7q", mode: "hour", depth: "deep", project: "Alpha", detail: "writing article 1", task: "write-article-1", goal: 55 * 60_000 },
    { ...base, kind: "start", session: "tbzk5l7r", mode: "free", depth: "shallow", project: "Life", detail: "dishes", task: "", goal: 0 },
    { ...base, kind: "pause", session: "s" }, { ...base, kind: "resume", session: "s" }, { ...base, kind: "stop", session: "s" }, { ...base, kind: "void", session: "s" },
    { ...base, kind: "more", session: "s", minutes: 5 },
    { ...base, kind: "away", session: "s", from: AT - 900_000, to: AT - 60_000 },
    { ...base, kind: "note", session: "s", text: "Finished: the outline", project: "Alpha", detail: "outlining", skill: "typescript", stuck: true },
    { ...base, kind: "note", session: "s", stuck: false },
    { ...base, kind: "eyes", rested: true }, { ...base, kind: "eyes", rested: false },
    { ...base, kind: "here", from: AT - 7_200_000, to: AT },
  ];
  test("every kind of event comes back the same", () => {
    for (const event of events) expect(F.readEvent(F.writeEvent(event), "desktop")).toEqual(event);
  });
  test("a line reads like a sentence", () => {
    expect(F.writeEvent(events[0]!)).toBe("- 2026-12-22 09:00:12 -06:00 | start | session: tbzk5l7q | mode: hour | depth: deep | project: Alpha | detail: writing article 1 | task: write-article-1 | minutes: 55");
  });
  test("no text can break a line or fake a field", () => {
    for (const text of [...NASTY, "x | stuck: yes", "a\nb | session: other"]) {
      const line = F.writeEvent({ ...base, kind: "note", session: "s", text });
      expect(line.includes("\n")).toBe(false);
      const back = F.readEvent(line, "desktop");
      expect(back).toEqual({ ...base, kind: "note", session: "s", text: F.oneLine(text) } as Event);
    }
  });
  test("headings and text aren't events; broken lines are reported", () => {
    for (const line of ["# Log", "", "Written by the tracker.", "## Tuesday"]) expect(F.readEvent(line, "d")).toBe("not a line");
    for (const line of ["- hello", "- 2026-12-22 09:00:12 -06:00 | sta", "- 2026-12-22 09:00:12 -06:00 | pause", "- 2026-12-22 09:00:12 -06:00 | dance | session: s"]) expect(F.readEvent(line, "d")).toBe("unreadable");
  });
});

describe("notes with settings on top", () => {
  test("any text survives, and so does everything the tracker doesn't know", () => {
    const random = randomFrom(3);
    for (let i = 0; i < 3000; i++) {
      const pick = () => (random(4) ? NASTY[random(NASTY.length)]! : NASTY[random(NASTY.length)]! + " " + NASTY[random(NASTY.length)]!);
      const title = F.oneLine(pick()) || "x";
      const body = `${pick()}\n\n---\ntitle: not this one\n${pick()}\n`;
      const before = `---\ntitle: old\ntags:\n  - mine\n  - "yours: too"\ncolumn: inbox\nrating: 4\n---\n${body}`;
      const after = F.changeNote(before, { title, column: "deep", due: "2027-01-15", order: 1.5 });
      const note = F.readNote(after);
      expect(note.problem).toBeUndefined();
      expect(note.fields).toEqual({ title, tags: ["mine", "yours: too"], column: "deep", rating: 4, due: "2027-01-15", order: 1.5 });
      expect(note.body).toBe(body);
      expect(after.split("\n").slice(2, 5)).toEqual(before.split("\n").slice(2, 5)); // untouched, not rewritten
    }
  });
  test("a setting that was a list is replaced whole; null removes one", () => {
    expect(F.changeNote("---\na:\n  - 1\n  - 2\nb: 3\n---\nhi", { a: "x" })).toBe("---\na: x\nb: 3\n---\nhi");
    expect(F.changeNote("---\na:\n- 1\n- 2\nb: 3\n---\nhi", { a: null })).toBe("---\nb: 3\n---\nhi");
    expect(F.changeNote("just text", { a: "x" })).toBe("---\na: x\n---\njust text");
  });
  test("one slip by hand doesn't lose the other settings", () => {
    const note = F.readNote("---\ntitle: Exam: statistics\ncolumn: deep\nproject: @home\n---\nbody");
    expect(note).toEqual({ fields: { title: "Exam: statistics", column: "deep", project: "@home" }, body: "body" });
    expect(F.readNote("---\ntitle: a: b\nwhat is this\n---\n").problem).toContain("what is this");
  });
  test("Windows line ends, no settings, an empty file", () => {
    expect(F.readNote("---\r\ntitle: a\r\n---\r\nbody\r\n")).toEqual({ fields: { title: "a" }, body: "body\r\n" });
    expect(F.readNote("no settings")).toEqual({ fields: {}, body: "no settings" });
    expect(F.readNote("")).toEqual({ fields: {}, body: "" });
    expect(F.readNote("---\n---\nbody")).toEqual({ fields: {}, body: "body" });
  });
});

describe("cards", () => {
  const card: Task = { id: "2026/write-article-1", title: "Write article 1", column: "deep", project: "Alpha", detail: "writing article 1", due: "2027-01-15", created: "2026-12-22", done: null, depth: null, order: 2, body: "Notes\n" };
  test("come back the same", () => {
    expect(F.readTask(card.id, F.changeNote(card.body, F.taskFields(card)))).toEqual(card);
    const done: Task = { ...card, column: "done", done: "2026-12-22 17:40:00", depth: "deep" };
    expect(F.readTask(done.id, F.changeNote(done.body, F.taskFields(done)))).toEqual(done);
  });
  test("a note made by hand in Obsidian is a card in the inbox", () => {
    expect(F.readTask("2026/Buy batteries", "")).toMatchObject({ title: "Buy batteries", column: "inbox", due: null, order: 0 });
    expect(F.readTask("x", "---\ncolumn: Deep\ndue: soon\norder: first\n---\n")).toMatchObject({ column: "inbox", due: null, order: 0 });
  });
  test("file names are plain", () => {
    expect(F.slug("¿Qué sigue? Artículo 1")).toBe("que-sigue-articulo-1");
    expect(F.slug("../../etc/passwd")).toBe("etc-passwd");
    expect(F.slug("日本語")).toBe("card");
    expect(F.slug("a".repeat(100)).length).toBe(60);
  });
});

test("projects: written, read, and typed by hand", () => {
  expect(F.readProject(F.writeProject({ name: "Alpha", color: 3, active: true }))).toEqual({ name: "Alpha", color: 3, active: true });
  expect(F.readProject(F.writeProject({ name: "a | b", color: 9, active: false }))).toEqual({ name: "a / b", color: 1, active: false });
  expect(F.readProject("- Beta")).toEqual({ name: "Beta", color: 1, active: true });
  expect(F.readProject("Beta")).toBeNull();
});
