// The month's numbers: checked by hand on a small month, and against each other on random ones.
import { describe, expect, test } from "bun:test";
import { addDays, addMonths, dayOf, daysOf, overlap, together, total, weekOf } from "../src/days";
import { monthOfNumbers, strokes } from "../src/month";
import { DEFAULTS } from "../src/settings";
import { MINUTE, sessionsFrom } from "../src/timeline";
import type { Event, Card } from "../src/types";
import { randomFrom } from "./random";

const zone = -360;
/** "11 09:00" is 11 January 2027, 9 in the morning, in Mexico City. */
const at = (when: string) => { const [d, t] = when.split(" "); return Date.parse(`2027-01-${d}T${t}:00Z`) - zone * MINUTE; };
const E = (when: string, e: object) => ({ at: at(when), zone, device: "desktop", ...e }) as unknown as Event;
const hour = (when: string, session: string, more: object = {}) => E(when, { kind: "start", session, mode: "hour", depth: "deep", project: "Alpha", detail: "writing", card: "", goal: 55 * MINUTE, ...more });
const free = (when: string, session: string, more: object = {}) => E(when, { kind: "start", session, mode: "free", depth: "shallow", project: "Life", detail: "dishes", card: "", goal: 0, ...more });
const act = (when: string, kind: string, session: string, more: object = {}) => E(when, { kind, session, ...more });
const card = (id: string, done: number): Card => ({ id, title: `Card ${id}`, column: "done", project: "Alpha", detail: "", due: "", link: "", created: 0, moved: done, done: { at: done, zone, from: "deep" }, order: 0 });

const NOW = Date.UTC(2027, 1, 10);
const month = (events: Event[], cards: Card[] = []) => monthOfNumbers("2027-01", sessionsFrom(events, NOW), events, cards, DEFAULTS, NOW);

describe("days", () => {
  test("night work belongs to the day before", () => {
    expect(dayOf(at("12 01:30"), zone, 4)).toBe("2027-01-11");
    expect(dayOf(at("12 04:00"), zone, 4)).toBe("2027-01-12");
    expect(dayOf(at("01 02:00"), zone, 4)).toBe("2026-12-31");
  });
  test("weeks start on Monday, across the new year too", () => {
    expect(weekOf("2027-01-11")).toBe("2027-01-11"); // a Monday
    expect(weekOf("2027-01-17")).toBe("2027-01-11");
    expect(weekOf("2027-01-01")).toBe("2026-12-28");
    expect(addMonths("2026-12", 1)).toBe("2027-01");
    expect(addMonths("2027-01", -1)).toBe("2026-12");
    expect(daysOf("2028-02").length).toBe(29);
    expect(addDays("2027-02-28", 1)).toBe("2027-03-01");
  });
  test("stretches join and overlap", () => {
    expect(together([[5, 8], [1, 3], [2, 4], [4, 5], [9, 9]])).toEqual([[1, 8]]);
    expect(overlap([[0, 10], [20, 30]], [[5, 25]])).toEqual([[5, 10], [20, 25]]);
    expect(total([[0, 10], [5, 15]])).toBe(15);
  });
});

describe("a small month, checked by hand", () => {
  const events = [
    hour("11 09:00", "a", { card: "t1" }), act("11 09:20", "pause", "a"), act("11 09:26", "resume", "a"), // ends 10:01, one 6-minute pause
    act("11 10:02", "note", "a", { text: "outline", skill: "TypeScript", stuck: true }),
    hour("11 10:05", "b", { card: "t1", detail: "Writing" }), // the same tag, spelled another way; ends 11:00
    act("11 11:01", "note", "b", { text: "draft", skill: "typescript" }),
    hour("11 23:40", "c", { project: "Beta", detail: "exam" }), act("12 00:10", "stop", "c"), // 30 minutes over midnight
    act("12 00:11", "note", "c", { skill: "typescript", stuck: true }), // stuck twice, but it's still the 11th
    free("13 18:00", "d"), act("13 18:45", "stop", "d"),
    hour("14 09:00", "slip"), act("14 09:00", "stop", "slip"), // under a minute: a slip
    hour("31 23:50", "e"), // 31 January, runs into February: belongs to January
    E("11 12:00", { kind: "here", from: at("11 08:55"), to: at("11 12:00") }), // 185 minutes at the computer
    E("11 09:20", { kind: "eyes", rested: true }), E("11 09:46", { kind: "eyes", rested: false }), E("11 11:20", { kind: "eyes", rested: true }),
  ];
  const m = month(events, [card("t1", at("11 11:05")), card("old", at("01 03:00"))]); // the second was finished in the night of 31 December

  test("time, days and hours", () => {
    expect(m.deep / MINUTE).toBe(55 + 55 + 30 + 55);
    expect(m.shallow / MINUTE).toBe(45);
    expect(m.free / MINUTE).toBe(45);
    expect(m.deepDays).toBe(2); // the 11th (with the night) and the 31st
    expect(m.hours).toEqual({ started: 4, full: 3 });
    expect(m.days.find((d) => d.day === "2027-01-11")!.deep / MINUTE).toBe(140);
    expect(m.days.find((d) => d.day === "2027-01-12")!.deep).toBe(0);
  });
  test("projects, and tags whatever their spelling", () => {
    expect(m.projects.map((p) => [p.name, p.deep / MINUTE, p.shallow / MINUTE, p.times])).toEqual([["Alpha", 165, 0, 3], ["Life", 0, 45, 1], ["Beta", 30, 0, 1]]);
    expect(m.projects[0]!.details.map((d) => [d.name, d.times])).toEqual([["writing", 3]]);
  });
  test("the tally: a circle on the hour that finished the card, a short stroke for a short hour", () => {
    const week = m.weeks.find((w) => w.week === "2027-01-11")!;
    expect(week.strokes.map((s) => [s.session, Math.round(s.part * 100), s.finished])).toEqual([["a", 100, ""], ["b", 100, "Card t1"], ["c", 55, ""]]);
    expect(m.weeks.map((w) => w.week)).toEqual(["2026-12-28", "2027-01-04", "2027-01-11", "2027-01-18", "2027-01-25"]);
    expect(m.finished).toEqual([{ title: "Card t1", day: "2027-01-11", depth: "deep", project: "Alpha" }]);
  });
  test("the tally: deep work in a free timer gets a stroke for each 55 minutes", () => {
    const list = month([free("15 09:00", "long", { depth: "deep" }), act("15 11:04", "stop", "long")]);
    expect(list.weeks.flatMap((w) => w.strokes).map((s) => Math.round(s.part * 100))).toEqual([100, 100, 25]); // 124 minutes
  });
  test("pauses, eyes, and time at the computer without a timer", () => {
    expect(m.pauses).toEqual({ count: 1, perDeepHour: 1 / (195 / 60), typical: 6 * MINUTE });
    expect(m.eyes).toEqual({ rang: 3, rested: 2 });
    expect(m.computer.here / MINUTE).toBe(185);
    expect(m.computer.tracked / MINUTE).toBe(110);
  });
  test("skills: what stopped you first, by days, with the projects it serves", () => {
    expect(m.skills).toEqual([{ name: "typescript", time: 140 * MINUTE, times: 3, stuck: 1, projects: ["Alpha", "Beta"] }]);
    expect(m.unwritten).toBe(2); // c has a skill but no words, e has nothing
  });
  test("the clock splits an hour where it crosses one", () => {
    expect(m.clock[9]!.deep / MINUTE).toBe(54); // 9:00-10:00 without the pause
    expect(m.clock[10]!.deep / MINUTE).toBe(56); // 10:00-10:01 and 10:05-11:00
    expect(m.clock[23]!.deep / MINUTE).toBe(30);
    expect(m.clock[18]!.shallow / MINUTE).toBe(45);
  });
});

test("whatever happens, every chart adds up to the same time", () => {
  const random = randomFrom(11);
  for (let round = 0; round < 150; round++) {
    const events: Event[] = [];
    for (let i = 0; i < 60; i++) {
      const when = Date.parse("2026-12-28T00:00Z") + random(40 * 24 * 60) * MINUTE;
      const zoneNow = [-360, -360, 60, 330][random(4)]!;
      const start = { at: when, zone: zoneNow, device: "desktop", kind: "start", session: `s${i}`, project: ["Alpha", "alpha ", "Beta", ""][random(4)], detail: ["x", "y", ""][random(3)], card: "" };
      events.push((random(2) ? { ...start, mode: "hour", depth: random(3) ? "deep" : "shallow", goal: 55 * MINUTE } : { ...start, mode: "free", depth: "shallow", goal: 0 }) as Event);
      if (random(3)) events.push({ at: when + random(90) * MINUTE, zone: zoneNow, device: "desktop", kind: "pause", session: `s${i}` });
      if (random(3)) events.push({ at: when + random(200) * MINUTE, zone: zoneNow, device: "desktop", kind: "stop", session: `s${i}` });
    }
    const m = month(events);
    const add = (list: { deep: number; shallow: number }[]) => [list.reduce((t, x) => t + x.deep, 0), list.reduce((t, x) => t + x.shallow, 0)];
    expect(add(m.days)).toEqual([m.deep, m.shallow]);
    expect(add(m.clock)).toEqual([m.deep, m.shallow]);
    expect(add(m.projects)).toEqual([m.deep, m.shallow]);
    for (const p of m.projects) expect(add(p.details)).toEqual([p.deep, p.shallow]);
    const drawn = strokes(sessionsFrom(events, NOW), [], DEFAULTS, NOW).filter((s) => s.day.startsWith("2027-01"));
    expect(m.weeks.flatMap((w) => w.strokes).filter((s) => s.day.startsWith("2027-01")).length).toBe(drawn.length);
    expect(m.free).toBeLessThanOrEqual(m.deep + m.shallow);
  }
});

test("an empty month is empty, not broken", () => {
  const m = month([]);
  expect([m.deep, m.shallow, m.deepDays, m.pauses.perDeepHour, m.pauses.typical, m.computer.here]).toEqual([0, 0, 0, 0, 0, 0]);
  expect(m.projects).toEqual([]);
});
