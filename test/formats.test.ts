// The lines of the log: what's written comes back the same, and a slip by hand is reported, not guessed.
import { describe, expect, test } from "bun:test";
import * as F from "../src/formats";
import { DEFAULTS, SETTINGS_FILE, settingsFrom } from "../src/settings";
import type { Event } from "../src/types";

const AT = Date.UTC(2026, 11, 22, 15, 0, 12);
const base = { at: AT, zone: -360, device: "desktop" };

// Text people really type, and text that breaks naive formats.
const NASTY = [
  "Finished the outline", "Exam: statistics", "a | b || c", "¿Qué sigue? Sí, artículo №1", "Fix issue #12", "#hash", "- dash", "* star",
  "no", "yes", "null", "007", "1.10", "12e4", "12:30", "2027-01-15", "'single'", '"double"', "it's", "back\\slash", "[x, y]", "{a: 1}",
  "@at", "`tick`", "%", "&anchor", "> quote", "ends with colon:", "  spaces  ", "emoji 🧑‍🚀", "日本語", "[[wiki link]]", "a\tb", "---", "?", "$1 $&",
  "x | stuck: yes", "a\nb | session: other", "two\r\nlines",
];

describe("times", () => {
  test("carry their time zone, so they mean the same everywhere", () => {
    expect(F.writeTime(AT, -360)).toBe("2026-12-22 09:00:12 -06:00");
    expect(F.writeTime(AT, 330)).toBe("2026-12-22 20:30:12 +05:30");
    for (const zone of [-360, 0, 330, 845, -210]) expect(F.readTime(F.writeTime(AT, zone))).toEqual({ at: AT, zone });
  });
  test("typed by hand, seconds and the T are optional; days that don't exist are refused", () => {
    expect(F.readTime("2026-12-22T09:00 -06:00")!.at).toBe(AT - 12_000);
    for (const wrong of ["yesterday", "2026-13-45 09:00 -06:00", "2027-02-31 09:00 -06:00", "2027-02-20 25:00 -06:00"]) expect(F.readTime(wrong)).toBeNull();
    expect(F.isDate("2028-02-29")).toBe(true);
    for (const wrong of ["2027-02-29", "2027-13-01", "2027-1-1", "soon", 20270101, null]) expect(F.isDate(wrong)).toBe(false);
  });
});

describe("a line of the log", () => {
  const events: Event[] = [
    { ...base, kind: "start", session: "tbzk5l7q", mode: "hour", depth: "deep", project: "Alpha", detail: "writing article 1", card: "tbzk1a2b", goal: 55 * 60_000 },
    { ...base, kind: "start", session: "tbzk5l7r", mode: "free", depth: "shallow", project: "", detail: "dishes", card: "", goal: 0 },
    { ...base, kind: "pause", session: "s" }, { ...base, kind: "resume", session: "s" }, { ...base, kind: "stop", session: "s" }, { ...base, kind: "void", session: "s" },
    { ...base, kind: "more", session: "s", minutes: 5 },
    { ...base, kind: "away", session: "s", from: AT - 900_000, to: AT - 60_000 },
    { ...base, kind: "note", session: "s", text: "Did: the outline. Next: page 3", project: "Alpha", detail: "outlining", skill: "typescript", stuck: true },
    { ...base, kind: "note", session: "s", text: "", stuck: false }, // a note that was cleared
    { ...base, kind: "eyes", rested: true }, { ...base, kind: "eyes", rested: false },
    { ...base, kind: "here", from: AT - 7_200_000, to: AT },
    { ...base, kind: "card", card: "c", title: "Write article 1", column: "deep", project: "Alpha", detail: "writing", due: "2027-01-15", link: "obsidian://open?vault=Notes&file=Article%201", order: 2.5 },
    { ...base, kind: "card", card: "c", title: "Buy batteries", column: "inbox", project: "", detail: "", due: "", link: "", order: 1 },
    { ...base, kind: "change", card: "c", column: "done" }, { ...base, kind: "change", card: "c", due: "", detail: "", undo: true },
    { ...base, kind: "project", project: "Alpha", color: 3, active: false },
    { ...base, kind: "rename", what: "detail", from: "writing art 1", to: "writing article 1" },
  ];
  test("every kind comes back the same", () => {
    for (const event of events) expect(F.readEvent(F.writeEvent(event), "desktop")).toEqual(event);
  });
  test("reads like a sentence", () => {
    expect(F.writeEvent(events[0]!)).toBe("- 2026-12-22 09:00:12 -06:00 | start | session: tbzk5l7q | mode: hour | depth: deep | project: Alpha | detail: writing article 1 | card: tbzk1a2b | minutes: 55");
    expect(F.writeEvent(events[1]!)).toBe("- 2026-12-22 09:00:12 -06:00 | start | session: tbzk5l7r | mode: free | depth: shallow | detail: dishes");
    expect(F.writeEvent(events[9]!)).toBe("- 2026-12-22 09:00:12 -06:00 | note | session: s | text: | stuck: no");
  });
  test("no text can break a line or fake a field", () => {
    for (const text of NASTY) {
      const note: Event = { ...base, kind: "note", session: "s", text };
      expect(F.writeEvent(note).split("\n").length).toBe(1);
      expect(F.readEvent(F.writeEvent(note), "desktop")).toEqual({ ...note, text: F.oneLine(text) });
    }
  });
  test("small slips by hand are understood", () => {
    const right = F.readEvent(F.writeEvent(events[0]!), "desktop");
    const line = F.writeEvent(events[0]!);
    for (const typed of [line.slice(2), `*${line.slice(1)}`, `   ${line}  `, line.replaceAll(" | ", "|"), line.replace("deep", "Deep"), line.replace("| start", "| Start"), `${line} | mood: good`]) {
      expect(F.readEvent(typed, "desktop")).toEqual(right);
    }
    expect(F.readEvent("- 2026-12-22 09:00:12 -06:00 | eyes | rested: true", "desktop")).toEqual({ ...base, kind: "eyes", rested: true });
  });
  test("headings and text aren't events; anything half there is reported", () => {
    for (const line of ["# Log", "", "Written by the tracker.", "## Tuesday 22 December 2026"]) expect(F.readEvent(line, "d")).toBe("not a line");
    for (const line of [
      "- hello", "sta", "pause", "dance | session: s", "start | session: tb", "start | session: s | mode: hour", "start | session: s | mode: hour | depth: deep",
      "start | session: s | mode: hour | depth: medium | minutes: 55", "more | session: s | minutes: some", "eyes", "eyes | rested: maybe", "here | from: 2026-12-22 08:00 -06:00",
      "card | card: c", "card | card: c | title: x | column: doing | order: 1", "change | card: c | due: 2027-13-01", "change | card: c | title:", "rename | what: tag | from: a | to: b",
    ]) expect(F.readEvent(line.startsWith("-") ? line : `- 2026-12-22 09:00:12 -06:00 | ${line}`, "d")).toBe("unreadable");
  });
});

describe("settings.md", () => {
  test("as it's first written, it says the usual values", () => {
    expect(settingsFrom(SETTINGS_FILE)).toEqual({ settings: DEFAULTS, problems: [] });
  });
  test("a changed number counts; one that makes no sense keeps the usual value and is reported", () => {
    const { settings, problems } = settingsFrom(SETTINGS_FILE.replace("work_minutes: 55", "work_minutes: 50").replace("eyes_every_minutes: 20", "eyes_every_minutes: often").replace("deep_slots: 3", "deep_slots: 0"));
    expect([settings.workFor, settings.eyesEvery, settings.deep]).toEqual([50, 20, 3]);
    expect(problems.map((p) => p.text)).toEqual(["- eyes_every_minutes: often", "- deep_slots: 0"]);
  });
  test("a file with only one line, typed by hand, is enough", () => {
    expect(settingsFrom("work_minutes: 45").settings).toEqual({ ...DEFAULTS, workFor: 45 });
  });
});
