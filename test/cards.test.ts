// The board, worked out from the logs: the last word wins, whichever device said it.
import { describe, expect, test } from "bun:test";
import { hasRoom, inColumn, placeBefore, whyNot } from "../src/board";
import { Board, same, UNDO } from "../src/cards";
import { DEFAULTS } from "../src/settings";
import type { Card, Column, Event } from "../src/types";
import { randomFrom } from "./random";

const T0 = Date.UTC(2027, 0, 11, 15, 0, 0);
const at = (minute: number, e: object, device = "desktop") => ({ at: T0 + minute * 60_000, zone: -360, device, ...e }) as unknown as Event;
const card = (minute: number, id: string, more: object = {}, device?: string) =>
  at(minute, { kind: "card", card: id, title: id, column: "inbox", project: "", detail: "", due: "", link: "", order: minute, ...more }, device);
const change = (minute: number, id: string, fields: object, device?: string) => at(minute, { kind: "change", card: id, ...fields }, device);
const only = (events: Event[], id = "a") => new Board(events).cards.get(id)!;

describe("a card", () => {
  test("is what its lines add up to", () => {
    const c = only([card(0, "a", { title: "Article", due: "2027-02-01" }), change(1, "a", { column: "deep" }), change(2, "a", { due: "", project: "Alpha" })]);
    expect(c).toMatchObject({ title: "Article", column: "deep", due: "", project: "Alpha", created: T0, moved: T0 + 60_000, done: null });
  });
  test("moved on one computer and renamed on the other: both count, in any order of arrival", () => {
    const events = [card(0, "a"), change(5, "a", { column: "deep" }, "laptop"), change(6, "a", { title: "Better name" })];
    for (const order of [[0, 1, 2], [2, 1, 0], [1, 2, 0]]) expect(only(order.map((i) => events[i]!))).toMatchObject({ column: "deep", title: "Better name" });
  });
  test("a computer whose clock is slow can still change a new card", () => {
    expect(only([card(10, "a"), change(4, "a", { column: "deep" }, "laptop")]).column).toBe("deep");
  });
  test("a change whose card hasn't arrived yet waits for it", () => {
    expect(new Board([change(1, "a", { column: "deep" })]).cards.size).toBe(0);
  });
});

describe("done", () => {
  const events = [card(0, "a", { column: "deep" }), change(10, "a", { column: "done" })];
  test("remembers when, and where it was worked on", () => {
    expect(only(events).done).toEqual({ at: T0 + 600_000, zone: -360, from: "deep" });
  });
  test("nothing comes back from it, whatever another device says later", () => {
    expect(only([...events, change(12, "a", { column: "inbox" }, "laptop")]).column).toBe("done");
    expect(only([...events, change(12, "a", { column: "deep", undo: true })]).column).toBe("done"); // too late to undo
    expect(only([...events, change(12, "a", { title: "Still editable" })])).toMatchObject({ column: "done", title: "Still editable" });
  });
  test("a slip can be undone within a minute", () => {
    const undone = only([...events, at(10 + UNDO / 60_000 / 2, { kind: "change", card: "a", column: "deep", undo: true })]);
    expect(undone).toMatchObject({ column: "deep", done: null });
  });
});

describe("tags", () => {
  test("small differences in spelling are the same tag", () => {
    expect(same("  Writing   Article-1 ")).toBe(same("writing article 1"));
    expect(same("Artículo_1")).toBe(same("articulo 1"));
    expect(same("article 1")).not.toBe(same("article 2"));
  });
  test("a renamed tag has its new name in the past too, through several renames", () => {
    const board = new Board([
      card(0, "a", { detail: "art 1" }), at(1, { kind: "rename", what: "detail", from: "art 1", to: "article one" }), at(2, { kind: "rename", what: "detail", from: "Article One", to: "article 1" }),
      at(3, { kind: "rename", what: "skill", from: "ts", to: "TypeScript" }),
    ]);
    expect([board.called("detail", "Art 1"), board.called("detail", "article one"), board.called("detail", "other")]).toEqual(["article 1", "article 1", "other"]);
    expect([board.called("skill", "ts"), board.called("project", "ts")]).toEqual(["TypeScript", "ts"]);
    expect(board.cards.get("a")!.detail).toBe("article 1");
  });
  test("names that go around in a circle, or change only their capitals, settle", () => {
    const board = new Board([at(0, { kind: "rename", what: "detail", from: "x", to: "y" }), at(1, { kind: "rename", what: "detail", from: "y", to: "x" }), at(2, { kind: "rename", what: "skill", from: "typescript", to: "TypeScript" })]);
    expect([board.called("detail", "x"), board.called("detail", "y"), board.called("skill", "typescript")]).toEqual(["x", "x", "TypeScript"]);
  });
  test("projects: renamed, put away, and two made one", () => {
    const board = new Board([
      at(0, { kind: "project", project: "Tesis", color: 2, active: true }), at(1, { kind: "project", project: "Thesis", color: 3, active: true }), at(2, { kind: "project", project: "Blog", color: 1 }),
      at(3, { kind: "rename", what: "project", from: "Tesis", to: "Thesis" }), at(4, { kind: "project", project: "blog", active: false }),
    ]);
    expect(board.projects).toEqual([{ name: "Thesis", color: 3, active: true }, { name: "Blog", color: 1, active: false }]);
  });
});

describe("the rules of the board", () => {
  const cards = (n: number, column: Column): Card[] => [...new Board(Array.from({ length: n }, (_, i) => card(i, `${column}${i}`, { column }))).cards.values()];
  test("9, 4 and 3 cards, and no limit for the rest", () => {
    for (const [column, most] of [["inbox", 9], ["shallow", 4], ["deep", 3]] as const) {
      expect(hasRoom(cards(most - 1, column), column, DEFAULTS)).toBe(true);
      expect(hasRoom(cards(most, column), column, DEFAULTS)).toBe(false);
    }
    for (const column of ["done", "later", "dropped"] as const) expect(hasRoom(cards(500, column), column, DEFAULTS)).toBe(true);
  });
  test("a full column says so; moving inside it is fine; Done has no way out", () => {
    const all = [...cards(3, "deep"), ...cards(1, "inbox"), ...cards(1, "done")];
    expect(whyNot(all, all[3]!, "deep", DEFAULTS)).toContain("full");
    expect(whyNot(all, all[0]!, "deep", DEFAULTS)).toBeNull();
    expect(whyNot(all, all[4]!, "inbox", DEFAULTS)).toContain("stay done");
  });
  test("a card lands where it was dropped, a thousand times over", () => {
    const random = randomFrom(5);
    let all = cards(8, "later");
    for (let i = 0; i < 1000; i++) {
      const list = inColumn(all, "later").map((c) => c.id);
      const moving = list.splice(random(8), 1)[0]!;
      const to = random(8);
      const before = list[to] ?? null;
      const order = placeBefore(all, "later", before, moving);
      all = all.map((c) => (c.id === moving ? { ...c, order } : c));
      list.splice(to, 0, moving);
      expect(inColumn(all, "later").map((c) => c.id)).toEqual(list);
    }
  });
});

test("the board is the same on every device, whatever order the logs arrive in", () => {
  const random = randomFrom(21);
  for (let round = 0; round < 200; round++) {
    const events: Event[] = [];
    for (let i = 0; i < 40; i++) {
      const id = `c${random(6)}`;
      const device = ["desktop", "laptop", "phone"][random(3)]!;
      const column = ["inbox", "shallow", "deep", "done", "later", "dropped"][random(6)];
      events.push([card(random(60), id, { column }, device), change(random(60), id, { column, order: random(9) }, device), change(random(60), id, { title: `t${i}` }, device), at(random(60), { kind: "rename", what: "detail", from: `d${random(3)}`, to: `d${random(3)}` }, device), at(random(60), { kind: "project", project: `p${random(3)}`, active: !!random(2) }, device)][random(5)]!);
    }
    // Two lines of one device in the same second keep the order of its log, so shuffle whole logs.
    const logs = ["desktop", "laptop", "phone"].map((d) => events.filter((e) => e.device === d));
    const seen = [[0, 1, 2], [2, 0, 1], [1, 2, 0]].map((order) => { const b = new Board(order.flatMap((i) => logs[i]!)); return JSON.stringify([[...b.cards.values()].sort((x, y) => (x.id < y.id ? -1 : 1)), b.projects]); });
    expect(new Set(seen).size).toBe(1);
  }
});
