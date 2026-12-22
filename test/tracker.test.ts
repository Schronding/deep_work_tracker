// The whole program without a browser: commands in, files and notifications out, with a pretend clock.
import { afterEach, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { backUp } from "../src/backup";
import { commandFrom, Refused } from "../src/commands";
import type { Answer, Desktop, Message } from "../src/desktop";
import { Watchers, type Presence } from "../src/presence";
import { readReview, saveReview, writePages } from "../src/report";
import { Store } from "../src/store";
import { sync, takeIn } from "../src/sync";
import { MINUTE } from "../src/timeline";
import { Tracker } from "../src/tracker";

const made: string[] = [];
const temporary = () => { const dir = mkdtempSync(join(tmpdir(), "deepwork-test-")); made.push(dir); return dir; };
afterEach(() => { for (const dir of made.splice(0)) rmSync(dir, { recursive: true, force: true }); });

function setUp(folder = join(temporary(), "data"), device = "desktop", now = Date.parse("2027-01-11T09:00:00")) {
  const shown: (Message & { closed: boolean; press: (a: Answer) => Promise<void> })[] = [];
  const heard: string[] = [];
  let presence: (p: Presence) => void = () => {};
  const desktop: Desktop = {
    notify(message) {
      let finish: (a: Answer) => void;
      const answer = new Promise<Answer>((resolve) => (finish = resolve));
      const entry = { ...message, closed: false, press: async (a: Answer) => { finish(a); await Bun.sleep(0); } };
      shown.push(entry);
      return { answer, close: () => { entry.closed = true; finish(null); } };
    },
    say: (_, words) => void heard.push(`say: ${words}`), play: (sound) => void heard.push(sound), open: (where) => void heard.push(`open: ${where}`),
    problems: () => [], watchPresence: (tell) => { presence = tell; return () => {}; },
  };
  const store = new Store(folder, device);
  const tracker = new Tracker(store, desktop, () => now);
  const go = (command: object) => tracker.do(commandFrom(command));
  const wait = (minutes: number) => { for (let i = 0; i < minutes * 60; i++) { now += 1000; tracker.tick(); } };
  const sleep = (minutes: number) => { now += minutes * MINUTE; tracker.tick(); };
  const ids = (column: string) => tracker.state().cards.filter((c) => c.column === column).sort((a, b) => a.order - b.order).map((c) => c.id);
  return { tracker, store, shown, heard, go, wait, sleep, ids, still: (p: Presence) => presence(p), last: () => shown.at(-1)!, now: () => now };
}

describe("a working hour", () => {
  test("from start to note, with what rings on the way", async () => {
    const t = setUp();
    t.wait(1);
    t.go({ do: "start", depth: "deep", project: "Thesis", detail: "chapter 2" });
    t.wait(55);
    expect(t.heard.filter((s) => s !== "look-back")).toEqual(["look-away", "look-away", "hour-done"]);
    expect(t.last().title).toBe("The hour is done: Thesis: chapter 2");
    expect(t.tracker.state().rest!.session.worked).toBe(55 * MINUTE);
    await t.last().press({ text: "Did: the outline. Next: page 3" });
    expect(t.tracker.state().day[0]).toMatchObject({ note: "Did: the outline. Next: page 3", how: "goal" });
    t.wait(5.1);
    expect(t.last().title).toBe("The 5 minutes are over");
    await t.last().press({ button: "again" });
    expect(t.tracker.state().running).toMatchObject({ project: "Thesis", detail: "chapter 2", depth: "deep" });
  });

  test("5 more minutes, from the notification", async () => {
    const t = setUp();
    t.go({ do: "start", detail: "x" });
    t.wait(55.2);
    await t.last().press({ button: "more" });
    expect(t.tracker.state().running!.goal).toBe(60 * MINUTE + 12_000);
  });

  test("the hotkey pauses, resumes the last one, and with nothing to resume opens the page", () => {
    const t = setUp();
    t.go({ do: "toggle" });
    expect(t.heard).toEqual(["open: start"]);
    t.go({ do: "start", detail: "x" });
    t.wait(10); t.go({ do: "toggle" }); t.wait(3); t.go({ do: "toggle" }); t.wait(2);
    expect(t.tracker.state().running).toMatchObject({ worked: 12 * MINUTE, pauses: 1 });
    expect(t.heard.filter((s) => s.startsWith("say"))).toEqual(["say: Paused: x", "say: Resumed: x"]);
  });

  test("the lid closed: the time asleep doesn't count, unless you say so", async () => {
    for (const [button, minutes] of [["resume", 10], ["count", 30]] as const) {
      const t = setUp();
      t.tracker.tick();
      t.go({ do: "start", detail: "x" });
      t.wait(10); t.sleep(20);
      expect(t.last().title).toBe("Paused: x");
      await t.last().press({ button });
      expect(t.tracker.state().running!.worked).toBe(minutes * MINUTE);
    }
  });

  test("the lid closed just before the end: it's paused, and nothing says that it's done", () => {
    const t = setUp();
    t.tracker.tick();
    t.go({ do: "start", detail: "x" });
    t.wait(53); t.sleep(4); t.wait(0.5);
    expect(t.heard).not.toContain("hour-done");
    expect(t.last().title).toBe("Paused: x");
    expect(t.tracker.state().paused[0]!.worked).toBe(53 * MINUTE);
  });

  test("asleep all night: Resume starts a new hour on the same thing", async () => {
    const t = setUp();
    t.tracker.tick();
    t.go({ do: "start", depth: "deep", project: "Thesis", detail: "x" });
    t.wait(10); t.sleep(9 * 60);
    await t.last().press({ button: "resume" });
    expect(t.tracker.state().running).toMatchObject({ project: "Thesis", detail: "x", depth: "deep", worked: 0 });
  });

  test("switched off during an hour, by the menu or by a power cut: the time off doesn't count, days later either", () => {
    for (const [cut, days] of [[false, 0.5], [true, 0.5], [true, 10]] as const) {
      const t = setUp();
      t.wait(1);
      t.go({ do: "start", detail: "x" });
      t.wait(10);
      if (!cut) t.tracker.finish();
      const later = setUp(t.store.folder, "desktop", t.now() + days * 24 * 60 * MINUTE);
      later.wait(0.1);
      expect(later.last().title).toBe("Paused: x");
      const worked = later.tracker.month("2027-01").shallow / MINUTE;
      expect(worked).toBeGreaterThan(9.4); // a power cut can cost the last half minute
      expect(worked).toBeLessThanOrEqual(10);
    }
  });

  test("restarting the tracker during an hour changes nothing", () => {
    const t = setUp();
    t.go({ do: "start", detail: "x" }); t.wait(10); t.tracker.finish();
    const again = setUp(t.store.folder, "desktop", t.now() + 3000);
    again.wait(5);
    expect(again.tracker.state().running!.worked).toBe(15 * MINUTE + 3000);
    expect(again.shown).toEqual([]);
  });

  test("a day-long free timer is asked about, and can be stopped in the past", async () => {
    const t = setUp();
    t.go({ do: "start", mode: "free", detail: "cooking" });
    t.wait(1); t.sleep(24 * 60); t.wait(1);
    expect(t.last().title).toBe("Still going? cooking");
    await t.last().press({ button: "fix" });
    const { id, started } = t.tracker.state().running!;
    expect(t.heard.at(-1)).toBe(`open: fix=${id}`);
    t.go({ do: "stop", session: id, at: started + 45 * MINUTE });
    expect(t.tracker.month("2027-01").shallow).toBe(45 * MINUTE);
  });

  test("time added by hand fills only empty time", () => {
    const t = setUp();
    t.go({ do: "start", detail: "x" }); t.wait(30); t.go({ do: "stop", session: t.tracker.state().running!.id }); t.wait(60);
    const from = t.now() - 50 * MINUTE;
    t.go({ do: "add time", detail: "paper", depth: "deep", from, to: from + 40 * MINUTE });
    expect(t.tracker.state().day.map((s) => [s.detail, s.worked / MINUTE])).toEqual([["x", 30], ["paper", 40]]);
    expect(() => t.go({ do: "add time", from: from + 1000, to: from + MINUTE })).toThrow("paper");
    expect(() => t.go({ do: "add time", from: from - 50 * MINUTE, to: from })).toThrow("already has something: x"); // in the middle
    expect(() => t.go({ do: "add time", from, to: from - 1 })).toThrow(Refused);
  });
});

describe("the board", () => {
  test("a thought is never refused, a full column is, and two cards can change places", () => {
    const t = setUp();
    for (let i = 0; i < 9; i++) t.go({ do: "card", title: `card ${i}` });
    expect(t.go({ do: "card", title: "one more" })).toContain("Later");
    expect([t.ids("inbox").length, t.ids("later").length]).toEqual([9, 1]);
    for (let i = 0; i < 3; i++) t.go({ do: "move", card: t.ids("inbox")[0], to: "deep" });
    const [coming, leaving] = [t.ids("inbox")[0]!, t.ids("deep")[1]!];
    expect(() => t.go({ do: "move", card: coming, to: "deep" })).toThrow("full");
    t.go({ do: "move", card: coming, to: "deep", swap: leaving });
    expect([t.ids("deep").includes(coming), t.ids("deep").length, t.ids("inbox").includes(leaving)]).toEqual([true, 3, true]);
  });

  test("done counts up, can be undone at once, and then no more", () => {
    const t = setUp();
    t.go({ do: "card", title: "a", column: "deep" });
    const id = t.ids("deep")[0]!;
    t.go({ do: "move", card: id, to: "done" }); t.go({ do: "undo done", card: id });
    expect([t.ids("deep"), t.tracker.state().done.total]).toEqual([[id], 0]);
    t.go({ do: "move", card: id, to: "done" }); t.wait(2);
    expect(() => t.go({ do: "undo done", card: id })).toThrow("stay done");
    expect(() => t.go({ do: "move", card: id, to: "inbox" })).toThrow("stay done");
    expect(t.tracker.state().done).toMatchObject({ total: 1, thisMonth: 1 });
  });

  test("a card shows the work done on it and where you left it", () => {
    const t = setUp();
    t.go({ do: "card", title: "a", column: "deep" });
    t.go({ do: "start", depth: "deep", card: t.ids("deep")[0] }); t.wait(20);
    t.go({ do: "note", session: t.tracker.state().running!.id, text: "Next: page 3" });
    expect(t.tracker.state().cards[0]).toMatchObject({ worked: 20 * MINUTE, last: "Next: page 3" });
  });

  test("five projects at most; tags keep their spelling; a rename reaches the past", () => {
    const t = setUp();
    for (const name of ["A", "B", "C", "D", "E"]) t.go({ do: "project", name });
    expect(t.tracker.state().projects.map((p) => p.color).sort()).toEqual([1, 2, 3, 4, 5]);
    expect(() => t.go({ do: "start", project: "F", detail: "x" })).toThrow("Put one away");
    t.go({ do: "start", project: "a", detail: "Writing" }); t.wait(2); t.go({ do: "start", project: "A", detail: "writing" }); t.wait(2);
    expect(t.tracker.state().running).toMatchObject({ project: "A", detail: "Writing" });
    t.go({ do: "rename", what: "project", from: "A", to: "Thesis" });
    expect(t.tracker.month("2027-01").projects.map((p) => p.name)).toEqual(["Thesis"]);
    t.go({ do: "project", name: "B", active: false }); t.go({ do: "project", name: "F" });
    expect(t.tracker.state().projects.filter((p) => p.active).length).toBe(5);
  });
});

test("what arrives from outside is checked", () => {
  for (const odd of [null, 1, {}, { do: "dance" }, { do: "card" }, { do: "card", title: " " }, { do: "card", title: "x", due: "2027-02-31" }, { do: "card", title: "x", link: "javascript:alert(1)" },
    { do: "card", title: "x".repeat(201) }, { do: "card", title: "x", column: "done" }, { do: "start", mode: "week" }, { do: "stop", session: "a", at: "noon" }, { do: "note", session: 3 }]) {
    expect(() => commandFrom(odd)).toThrow(Refused);
  }
});

test("presence: a video keeps you present, and a stuck watcher is noticed", () => {
  const w = new Watchers();
  const hear = (line: string) => [w.hear(line, 100_000), w.now.idleSince, w.now.watching];
  expect(hear("input still")).toEqual([false, 85_000, true]); // for a moment: the other line follows
  expect(hear("screen still")).toEqual([false, 85_000, false]); // nobody there
  expect(hear("input moving")).toEqual([true, null, false]); // back. Does the screen watcher follow?
  expect(w.stuck).toBe(true);
  hear("screen moving");
  expect(w.stuck).toBe(false);
  expect(hear("input still")).toEqual([false, 85_000, true]); // a video is playing
});

test("someone watching a long video still gets the eye alarm; an empty room doesn't", () => {
  for (const [watching, rings] of [[true, 1], [false, 0]] as const) {
    const t = setUp();
    t.go({ do: "quiet", minutes: 0 });
    t.wait(1); t.still({ idleSince: t.now(), watching }); t.wait(20);
    expect(t.heard.filter((s) => s === "look-away").length).toBe(rings);
  }
});

describe("files", () => {
  test("the pages for Obsidian, and a review that isn't overwritten", () => {
    const t = setUp();
    t.go({ do: "start", depth: "deep", project: "Thesis", detail: "a | b" }); t.wait(56);
    t.go({ do: "card", title: "Article", due: "2027-02-01" });
    writePages(t.tracker);
    const report = readFileSync(join(t.store.folder, "reports/2027-01.md"), "utf8");
    expect(report).toContain("deep_hours: 0.9");
    expect(report).toContain("| Thesis | 0.9 | 0 | 1 |");
    expect(readFileSync(join(t.store.folder, "board.md"), "utf8")).toContain("- Article, by 2027-02-01");
    const first = readReview(t.store.folder, "2027-01");
    expect(first).toContain("worth the most");
    expect(saveReview(t.store.folder, "2027-01", "mine", first)).toBe(true);
    expect(saveReview(t.store.folder, "2027-01", "other", first)).toBe(false);
    expect(readReview(t.store.folder, "2027-01")).toBe("mine");
  });

  test("a backup a day, which opens, and old ones make room", async () => {
    const t = setUp();
    t.go({ do: "card", title: "Artículo" });
    for (let day = 1; day <= 31; day++) await backUp(t.store.folder, `2027-01-${String(day).padStart(2, "0")}`);
    expect(await backUp(t.store.folder, "2027-01-31")).toBeNull();
    const place = `${t.store.folder}-backups`;
    expect(readdirSync(place).sort().map((n) => Number(n.slice(8, 10)))).toEqual([1, ...Array.from({ length: 14 }, (_, i) => i + 18)]);
    const back = join(temporary(), "back");
    await new Bun.Archive(readFileSync(join(place, "2027-01-31.tar.gz"))).extract(back);
    expect(new Store(back, "desktop").events).toEqual(t.store.events);
  });

});

describe.skipIf(!Bun.which("rsync"))("two computers with rsync", () => {
  const JANUARY = (device: string) => `log/${device}/2027-01.md`;
  const two = () => {
    const [d, l] = [setUp(), setUp(undefined, "laptop")];
    const meet = async (laptop = l) => { await sync(laptop.store.folder, "laptop", d.store.folder, () => takeIn(d.store.folder, "desktop")); d.store.refresh(); laptop.store.refresh(); };
    const titles = (t: typeof d) => { t.sleep(1); return t.tracker.cards().map((c) => c.title).sort(); };
    return { d, l, meet, titles };
  };
  const read = (t: { store: Store }, name: string) => readFileSync(join(t.store.folder, name), "utf8");
  const write = (t: { store: Store }, name: string, text: string, time: number) => { mkdirSync(join(t.store.folder, "reviews"), { recursive: true }); writeFileSync(join(t.store.folder, name), text); utimesSync(join(t.store.folder, name), time, time); };

  test("everything arrives on both, and meeting again changes nothing", async () => {
    const { d, l, meet, titles } = two();
    d.go({ do: "card", title: "from the desktop" }); l.go({ do: "card", title: "from the laptop" });
    await meet();
    const both = ["from the desktop", "from the laptop"];
    expect([titles(d), titles(l)]).toEqual([both, both]);
    const before = [d, l].map((t) => [read(t, JANUARY("desktop")), read(t, JANUARY("laptop"))]);
    await meet(); await meet();
    expect([d, l].map((t) => [read(t, JANUARY("desktop")), read(t, JANUARY("laptop"))])).toEqual(before);
    expect(before[0]).toEqual(before[1]!);
  });

  test("a log that arrives while the tracker writes a line of its own is seen too", async () => {
    const { d, l } = two();
    l.go({ do: "card", title: "from the laptop" });
    d.wait(1);
    await sync(l.store.folder, "laptop", d.store.folder, () => takeIn(d.store.folder, "desktop"));
    d.store.record({ at: d.now(), zone: 0, device: "desktop", kind: "eyes", rested: true }); // reads everything again, as any line does
    d.wait(0.1);
    expect(d.tracker.cards().map((c) => c.title)).toEqual(["from the laptop"]);
  });

  test("a computer set up again gets its own past back, and doesn't erase it on the other", async () => {
    const { d, l, meet, titles } = two();
    l.go({ do: "card", title: "before" }); await meet();
    const fresh = setUp(undefined, "laptop", l.now() + 60 * MINUTE); // a new disk, the same name, and already in use
    fresh.go({ do: "card", title: "after" });
    await meet(fresh);
    expect([titles(d), titles(fresh)]).toEqual([["after", "before"], ["after", "before"]]);
    await meet(fresh);
    expect(read(d, JANUARY("laptop"))).toBe(read(fresh, JANUARY("laptop")));
  });

  test("either computer goes back to an old backup and works on: no line is lost", async () => {
    for (const who of ["d", "l"] as const) {
      const all = two();
      const t = all[who];
      t.go({ do: "card", title: "one" });
      const old = read(t, JANUARY(t.store.device));
      t.wait(1); t.go({ do: "card", title: "two" }); await all.meet();
      writeFileSync(join(t.store.folder, JANUARY(t.store.device)), old); t.wait(1);
      t.go({ do: "card", title: "three" }); await all.meet();
      expect([all.titles(all.d), all.titles(all.l)]).toEqual([["one", "three", "two"], ["one", "three", "two"]]);
    }
  });

  test("a line corrected by hand stays corrected", async () => {
    const { d, l, meet } = two();
    l.go({ do: "start", detail: "wrnog" }); await meet();
    writeFileSync(join(l.store.folder, JANUARY("laptop")), read(l, JANUARY("laptop")).replace("wrnog", "right")); l.store.refresh();
    await meet(); await meet();
    for (const t of [d, l]) expect(t.store.events.map((e) => "detail" in e && e.detail)).toEqual(["right"]);
  });

  test("settings: the change counts, not the untouched file of a new computer, and the last change wins", async () => {
    const { d, l, meet } = two();
    write(d, "settings.md", "work_minutes: 50", 1_800_000_000); await meet();
    expect([d.store.settings.workFor, l.store.settings.workFor]).toEqual([50, 50]);
    write(l, "settings.md", "work_minutes: 45", 1_800_000_100); await meet();
    expect([d.store.settings.workFor, l.store.settings.workFor]).toEqual([45, 45]);
    write(d, "settings.md", "work_minutes: 40", 1_800_000_200); write(l, "settings.md", "work_minutes: 35", 1_800_000_300); await meet(); await meet();
    expect([d.store.settings.workFor, l.store.settings.workFor]).toEqual([35, 35]);
  });

  test("a review written on both while apart keeps both texts; continued on one, it isn't doubled", async () => {
    const { d, l, meet } = two();
    const name = "reviews/2027-01.md";
    write(d, name, "first", 1_800_000_000); await meet();
    write(l, name, "first, continued", 1_800_000_100); await meet();
    write(d, name, "first, continued, and finished", 1_800_000_200); await meet();
    expect([read(d, name), read(l, name)]).toEqual(["first, continued, and finished", "first, continued, and finished"]);
    write(d, name, "written at the desk", 1_800_000_300); write(l, name, "written on the train", 1_800_000_400); await meet(); await meet();
    expect(read(d, name)).toBe(read(l, name));
    expect(read(d, name)).toContain("written at the desk"); expect(read(d, name)).toContain("written on the train");
  });

  test("the other computer can't take it in now: what you wrote here stays", async () => {
    const { d, l } = two();
    write(l, "reviews/2027-01.md", "mine", 1_800_000_000);
    // As if the copy arrived and nothing on the other side read it.
    await expect(sync(l.store.folder, "laptop", d.store.folder, () => { throw new Error("off"); })).rejects.toThrow("off");
    await sync(l.store.folder, "laptop", d.store.folder, () => takeIn(d.store.folder, "desktop"));
    expect([read(d, "reviews/2027-01.md"), read(l, "reviews/2027-01.md")]).toEqual(["mine", "mine"]);
  });
});
