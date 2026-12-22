// The data folder: nothing gets lost. Not to a power cut, not to a hand edit, not to a copy between computers.
import { afterEach, describe, expect, test } from "bun:test";
import { appendFileSync, cpSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Board } from "../src/cards";
import { Store } from "../src/store";
import { MINUTE, sessionsFrom, worked } from "../src/timeline";
import type { Event } from "../src/types";
import { randomFrom } from "./random";

const made: string[] = [];
const folder = () => { const dir = mkdtempSync(join(tmpdir(), "deepwork-test-")); made.push(dir); return join(dir, "data"); };
afterEach(() => { for (const dir of made.splice(0)) rmSync(dir, { recursive: true, force: true }); });

const T0 = Date.UTC(2026, 11, 22, 15, 0, 0);
const at = (minute: number, device: string, e: object) => ({ at: T0 + minute * MINUTE, zone: -360, device, ...e }) as unknown as Event;
const start = (minute: number, session: string, device = "desktop") => at(minute, device, { kind: "start", session, mode: "hour", depth: "deep", project: "Alpha", detail: "writing", card: "", goal: 55 * MINUTE });
const card = (minute: number, id: string, device = "desktop") => at(minute, device, { kind: "card", card: id, title: `Card ${id}`, column: "inbox", project: "", detail: "", due: "", link: "", order: 1 });
const LOG = "log/desktop/2026-12.md";
const read = (store: Store, path = LOG) => readFileSync(join(store.folder, path), "utf8");

describe("one computer", () => {
  test("a new folder explains itself and is closed to other accounts", () => {
    const store = new Store(folder(), "desktop");
    store.record(start(0, "a"));
    expect(read(store, "README.md")).toContain("log/");
    expect(read(store, "settings.md")).toContain("work_minutes: 55");
    for (const path of [".", "log/desktop", "settings.md", LOG]) expect(statSync(join(store.folder, path)).mode & 0o77).toBe(0);
    expect(() => new Store(folder(), "../desk")).toThrow();
  });

  test("starting again reads back exactly what was written", () => {
    const store = new Store(folder(), "desktop");
    const events = [start(0, "a"), card(1, "c"), at(2, "desktop", { kind: "pause", session: "a" })];
    store.record(...events);
    const again = new Store(store.folder, "desktop");
    expect(again.events).toEqual(events);
    expect(again.problems).toEqual([]);
  });

  test("pause, resume and pause in the same second are three events", () => {
    const store = new Store(folder(), "desktop");
    store.record(start(0, "a"));
    for (const kind of ["pause", "resume", "pause"]) store.record(at(5, "desktop", { kind, session: "a" }));
    expect(worked(sessionsFrom(store.events, T0 + 50 * MINUTE)[0]!.spans, T0 + 50 * MINUTE)).toBe(5 * MINUTE);
  });

  test("a power cut in the middle of a line costs that line and nothing else", () => {
    const store = new Store(folder(), "desktop");
    store.record(start(0, "a"));
    appendFileSync(join(store.folder, LOG), "- 2026-12-22 09:10:00 -06:00 | pau");
    const after = new Store(store.folder, "desktop");
    after.record(at(20, "desktop", { kind: "stop", session: "a" }));
    expect(after.events.map((e) => e.kind)).toEqual(["start", "stop"]);
    expect(after.problems.map((p) => [p.file, p.text])).toEqual([[LOG, "- 2026-12-22 09:10:00 -06:00 | pau"]]);
  });

  test("the log has a heading for each day, and one file for each month", () => {
    const store = new Store(folder(), "desktop");
    store.record(start(0, "a"), start(60, "b"), start(24 * 60, "c"), start(10 * 24 * 60, "d"));
    expect(read(store).match(/^## .*/gm)).toEqual(["## Tuesday 22 December 2026", "## Wednesday 23 December 2026"]);
    expect(read(store, "log/desktop/2027-01.md")).toContain("## Friday 1 January 2027");
    expect(store.since(T0 + 9 * 24 * 60 * MINUTE).map((e) => "session" in e && e.session)).toEqual(["d"]);
    expect(store.since(T0).length).toBe(4);
  });
});

describe("edited by hand", () => {
  test("a corrected line is seen; text that isn't an event is reported and kept", () => {
    const store = new Store(folder(), "desktop");
    store.record(start(0, "a"));
    writeFileSync(join(store.folder, LOG), read(store).replace("detail: writing", "detail: editing") + "remember to call\n");
    expect(store.refresh()).toBe(true);
    expect(store.events[0]).toMatchObject({ detail: "editing" });
    expect(store.problems.map((p) => p.text)).toEqual(["remember to call"]);
    store.record(start(60, "b"));
    expect(read(store)).toContain("remember to call\n");
    expect(store.refresh()).toBe(false);
  });
  test("settings change within a refresh, and a wrong one is reported", () => {
    const store = new Store(folder(), "desktop");
    writeFileSync(join(store.folder, "settings.md"), "work_minutes: 50\ndeep_slots: many\n");
    store.refresh();
    expect([store.settings.workFor, store.settings.deep]).toEqual([50, 3]);
    expect(store.problems).toEqual([{ file: "settings.md", line: 2, text: "deep_slots: many" }]);
  });
  test("a log from a newer tracker says so", () => {
    const store = new Store(folder(), "desktop");
    store.record(start(0, "a"));
    writeFileSync(join(store.folder, LOG), read(store).replace("Format 1.", "Format 2."));
    store.refresh();
    expect(store.problems[0]!.text).toContain("newer");
  });
});

test("weeks of work on two computers, copied now and then: both end up the same, and nothing is lost", () => {
  const random = randomFrom(9);
  for (let round = 0; round < 8; round++) {
    const stores = { desktop: new Store(folder(), "desktop"), laptop: new Store(folder(), "laptop") };
    const written: Event[] = [];
    // Each computer's own log, copied over the other's old copy of it. Any tool that copies files can do this.
    const copy = () => {
      for (const [from, to] of [["desktop", "laptop"], ["laptop", "desktop"]] as const) {
        cpSync(join(stores[from].folder, "log", from), join(stores[to].folder, "log", from), { recursive: true });
        stores[to].refresh();
      }
    };
    for (const device of ["desktop", "laptop"] as const) stores[device].record((written.push(card(0, `c-${device}`, device)), written.at(-1)!));
    for (let i = 0; i < 60; i++) {
      const device = random(2) ? "desktop" : "laptop";
      const id = ["c-desktop", "c-laptop"][random(2)]!;
      const e = [start(random(20000), `s${i}`, device), at(random(20000), device, { kind: "note", session: `s${random(i + 1)}`, text: `note ${i}` }), at(random(20000), device, { kind: "change", card: id, title: `title ${i}` }), at(random(20000), device, { kind: "change", card: id, column: ["deep", "done", "later"][random(3)] })][random(4)]!;
      written.push(e);
      stores[device].record(e);
      if (!random(12)) copy();
    }
    copy();
    const seen = Object.values(stores).map((s) => JSON.stringify([sessionsFrom(s.events, T0 + 30 * 24 * 60 * MINUTE), [...new Board(s.events).cards.values()].sort((a, b) => (a.id < b.id ? -1 : 1))]));
    expect(seen[0]).toBe(seen[1]!);
    expect(stores.desktop.events.length).toBe(written.length);
  }
});
