// The data folder: nothing typed gets lost. Not to a power cut, not to Obsidian, not to a sync.
import { afterEach, describe, expect, test } from "bun:test";
import { appendFileSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, statSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { mergeCards, Store } from "../src/store";
import { sessionsFrom, MINUTE, worked } from "../src/timeline";
import type { Event, Task } from "../src/types";
import { randomFrom } from "./random";

const made: string[] = [];
const folder = () => { const dir = mkdtempSync(join(tmpdir(), "deepwork-test-")); made.push(dir); return join(dir, "data"); };
afterEach(() => { for (const dir of made.splice(0)) rmSync(dir, { recursive: true, force: true }); });

const T0 = Date.UTC(2026, 11, 22, 15, 0, 0);
const start = (minute: number, session: string, device: string): Event => ({ at: T0 + minute * MINUTE, zone: -360, device, kind: "start", session, mode: "hour", depth: "deep", project: "Alpha", detail: "writing", task: "", goal: 55 * MINUTE });
const note = (minute: number, session: string, device: string, text: string): Event => ({ at: T0 + minute * MINUTE, zone: -360, device, kind: "note", session, text });
const card = (title: string, more: Partial<Task> = {}) => ({ title, column: "inbox" as const, project: "", detail: "", due: null, created: "2026-12-22", done: null, depth: null, order: 1, ...more });
const read = (store: Store, path: string) => readFileSync(join(store.folder, path), "utf8");

describe("one computer", () => {
  test("a new folder explains itself and is closed to other accounts", () => {
    const store = new Store(folder(), "desktop");
    expect(read(store, "README.md")).toContain("tasks/");
    expect(read(store, "settings.md")).toContain("work_minutes: 55");
    expect(store.settings.deep).toBe(3);
    store.record(start(0, "a", "desktop"));
    store.addTask(card("Write article 1"));
    for (const dir of [".", "log/desktop", "tasks/2026"]) expect(statSync(join(store.folder, dir)).mode & 0o77).toBe(0);
    for (const file of ["settings.md", "log/desktop/2026-12.md", "tasks/2026/write-article-1.md"]) expect(statSync(join(store.folder, file)).mode & 0o77).toBe(0);
  });

  test("starting again reads back exactly what was written", () => {
    const store = new Store(folder(), "desktop");
    store.record(start(0, "a", "desktop"));
    store.record(note(56, "a", "desktop", "Finished: the outline | 2 pages"));
    store.addTask(card("Write article 1", { column: "deep", due: "2027-01-15", body: "Notes\n" }));
    store.saveProjects([{ name: "Alpha", color: 1, active: true }, { name: "Beta", color: 2, active: false }]);
    const again = new Store(store.folder, "desktop");
    expect(again.events).toEqual(store.events);
    expect([...again.tasks.values()]).toEqual([...store.tasks.values()]);
    expect(again.projects).toEqual(store.projects);
    expect(again.problems).toEqual([]);
  });

  test("a power cut in the middle of a line costs that line and nothing else", () => {
    const store = new Store(folder(), "desktop");
    store.record(start(0, "a", "desktop"));
    appendFileSync(join(store.folder, "log/desktop/2026-12.md"), "- 2026-12-22 09:10:00 -06:00 | pau"); // cut here
    const after = new Store(store.folder, "desktop");
    expect(after.problems).toEqual([{ file: "log/desktop/2026-12.md", line: 8, text: "- 2026-12-22 09:10:00 -06:00 | pau" }]);
    after.record(note(56, "a", "desktop", "still fine"));
    expect(after.events.map((e) => e.kind)).toEqual(["start", "note"]);
    expect(read(after, "log/desktop/2026-12.md")).toContain("| pau\n"); // reported, not deleted
  });

  test("the log has a heading for each day, and stays easy to read", () => {
    const store = new Store(folder(), "desktop");
    store.record(start(0, "a", "desktop"));
    store.record(note(56, "a", "desktop", "one"));
    store.record(start(24 * 60, "b", "desktop"));
    expect(read(store, "log/desktop/2026-12.md")).toBe(`# desktop, 2026-12

One line for each thing that happened, added by the tracker on desktop.

## Tuesday, 22 December 2026

- 2026-12-22 09:00:00 -06:00 | start | session: a | mode: hour | depth: deep | project: Alpha | detail: writing | minutes: 55
- 2026-12-22 09:56:00 -06:00 | note | session: a | text: one

## Wednesday, 23 December 2026

- 2026-12-23 09:00:00 -06:00 | start | session: b | mode: hour | depth: deep | project: Alpha | detail: writing | minutes: 55
`);
  });

  test("two cards with the same title get two files", () => {
    const store = new Store(folder(), "desktop");
    expect([1, 2, 3].map(() => store.addTask(card("Email")).id)).toEqual(["2026/email", "2026/email-2", "2026/email-3"]);
  });
});

describe("Obsidian and the tracker, on the same files", () => {
  test("what you change by hand is seen, and what you add is kept", () => {
    const store = new Store(folder(), "desktop");
    const { id } = store.addTask(card("Write article 1"));
    const path = join(store.folder, "tasks", `${id}.md`);
    writeFileSync(path, `---\ntitle: Write the first article\ntags: [writing]\ncolumn: deep\ncreated: 2026-12-22\norder: 1\n---\n# My notes\n\nSee [[Ideas]].\n`);
    expect(store.refresh()).toBe(true);
    expect(store.tasks.get(id)).toMatchObject({ title: "Write the first article", column: "deep" });
    store.changeTask(id, { due: "2027-01-15" });
    expect(readFileSync(path, "utf8")).toBe(`---\ntitle: Write the first article\ntags: [writing]\ncolumn: deep\ncreated: 2026-12-22\norder: 1\ndue: 2027-01-15\n---\n# My notes\n\nSee [[Ideas]].\n`);
  });
  test("an edit that arrives just before the tracker writes isn't overwritten", () => {
    const store = new Store(folder(), "desktop");
    const { id } = store.addTask(card("a"));
    const path = join(store.folder, "tasks", `${id}.md`);
    writeFileSync(path, readFileSync(path, "utf8") + "typed in Obsidian\n"); // the tracker hasn't looked yet
    store.changeTask(id, { column: "deep" });
    expect(store.tasks.get(id)).toMatchObject({ column: "deep", body: "typed in Obsidian\n" });
  });
  test("a note made by hand becomes a card; a deleted one leaves the board", () => {
    const store = new Store(folder(), "desktop");
    mkdirSync(join(store.folder, "tasks"), { recursive: true });
    writeFileSync(join(store.folder, "tasks/Buy batteries.md"), "AAA\n");
    store.refresh();
    expect(store.tasks.get("Buy batteries")).toMatchObject({ title: "Buy batteries", column: "inbox", body: "AAA\n" });
    rmSync(join(store.folder, "tasks/Buy batteries.md"));
    store.refresh();
    expect(store.tasks.size).toBe(0);
  });
  test("your own lines in projects.md stay", () => {
    const store = new Store(folder(), "desktop");
    writeFileSync(join(store.folder, "projects.md"), "# Projects\n\nMy goals for 2027.\n\n- Alpha | color: 1\n- Beta\n\nThe end.\n");
    store.refresh();
    store.saveProjects([{ name: "Beta", color: 4, active: false }, { name: "Gamma", color: 2, active: true }]);
    expect(read(store, "projects.md")).toBe("# Projects\n\nMy goals for 2027.\n\n- Beta | color: 4 | active: no\n\nThe end.\n\n- Gamma | color: 2 | active: yes\n");
  });
  test("a setting that makes no sense keeps the usual value", () => {
    const store = new Store(folder(), "desktop");
    writeFileSync(join(store.folder, "settings.md"), "---\nwork_minutes: 50\neyes_every_minutes: 0\ndeep_slots: many\n---\n");
    store.refresh();
    expect(store.settings).toMatchObject({ workFor: 50, eyesEvery: 20, deep: 3 });
  });
});

// ---- Two computers -------------------------------------------------------------------------

const files = (root: string) => [...new Bun.Glob("**/*.md").scanSync({ cwd: root })].filter((f) => f !== "README.md" && f !== "settings.md");
const copy = (from: string, to: string) => { mkdirSync(dirname(to), { recursive: true }); copyFileSync(from, to); const s = statSync(from); utimesSync(to, s.atime, s.mtime); };
const text = (path: string) => (existsSync(path) ? readFileSync(path, "utf8") : null);

/** What Syncthing does: a file changed on one side is copied; changed on both, the older version is kept beside the newer one. */
class Syncthing {
  #last = new Map<string, string>();
  #count = 0;
  constructor(readonly a: string, readonly b: string) {}
  sync() {
    for (const file of new Set([...files(this.a), ...files(this.b), ...this.#last.keys()])) {
      const [pa, pb] = [join(this.a, file), join(this.b, file)];
      const [ta, tb, last] = [text(pa), text(pb), this.#last.get(file) ?? null];
      if (ta === tb) { /* same */ }
      else if (tb === last) ta === null ? rmSync(pb) : copy(pa, pb);
      else if (ta === last) tb === null ? rmSync(pa) : copy(pb, pa);
      else if (ta === null) copy(pb, pa);
      else if (tb === null) copy(pa, pb);
      else {
        const [newer, older] = statSync(pa).mtimeMs >= statSync(pb).mtimeMs ? [pa, pb] : [pb, pa];
        const name = file.replace(/\.md$/, `.sync-conflict-20261222-${String(100000 + this.#count++)}-ABCDEFG.md`);
        const kept = join(dirname(older), name.split("/").at(-1)!);
        renameSync(older, kept);
        copy(newer, older);
        const other = older === pa ? this.b : this.a;
        copy(kept, join(other, name));
        this.#last.set(name, readFileSync(kept, "utf8"));
      }
      const now = text(pa);
      now === null ? this.#last.delete(file) : this.#last.set(file, now);
    }
  }
}

/** What `rsync -au a/ b/` and back does: the newer file wins, and nothing is ever deleted. */
function rsync(a: string, b: string) {
  for (const [from, to] of [[a, b], [b, a]] as const) {
    for (const file of files(from)) {
      const target = join(to, file);
      if (!existsSync(target) || statSync(from + "/" + file).mtimeMs > statSync(target).mtimeMs) copy(join(from, file), target);
    }
  }
}

const sessions = (store: Store) => sessionsFrom(store.events, T0 + 100 * 24 * 60 * MINUTE);
const cards = (store: Store) => [...store.tasks.values()].sort((a, b) => (a.id < b.id ? -1 : 1));

describe("two computers, apart and together again", () => {
  test("both worked offline: every session arrives, on both", () => {
    const [d, l] = [new Store(folder(), "desktop"), new Store(folder(), "laptop")];
    d.record(start(0, "a", "desktop")); d.record(note(56, "a", "desktop", "on the desktop"));
    l.record(start(120, "b", "laptop")); l.record(note(176, "b", "laptop", "on the train"));
    rsync(d.folder, l.folder); d.refresh(); l.refresh();
    expect(sessions(d).map((s) => s.note)).toEqual(["on the desktop", "on the train"]);
    expect(sessions(l)).toEqual(sessions(d));
  });

  test("the same card changed on both: finished stays finished, and both texts stay", () => {
    const [d, l] = [new Store(folder(), "desktop"), new Store(folder(), "laptop")];
    const sync = new Syncthing(d.folder, l.folder);
    const { id } = d.addTask(card("Write article 1", { column: "deep" }));
    sync.sync(); l.refresh();
    d.changeTask(id, { column: "done", done: "2026-12-22 17:40:00", depth: "deep", body: "Sent to the editor.\n" });
    Bun.sleepSync(5);
    l.changeTask(id, { title: "Write the first article", body: "Idea: start with the ending.\n" }); // later, but not finished there
    sync.sync(); d.refresh(); l.refresh(); sync.sync(); d.refresh(); l.refresh();
    for (const store of [d, l]) {
      expect(cards(store).length).toBe(1);
      expect(store.tasks.get(id)).toMatchObject({ title: "Write the first article", column: "done", done: "2026-12-22 17:40:00", depth: "deep" });
      expect(store.tasks.get(id)!.body).toContain("Sent to the editor.");
      expect(store.tasks.get(id)!.body).toContain("start with the ending");
      expect(files(store.folder).filter((f) => f.startsWith("merged/")).length).toBe(1);
      expect(files(store.folder).filter((f) => f.includes("conflict") && !f.startsWith("merged/"))).toEqual([]);
    }
  });

  test("merging is the same whichever computer does it", () => {
    const random = randomFrom(5);
    for (let i = 0; i < 300; i++) {
      const version = () => ({ text: `---\ntitle: t${random(3)}\ncolumn: ${["inbox", "deep", "done"][random(3)]}\n---\n${["", "one\n", "two\n"][random(3)]}`, changed: random(3) });
      const [a, b] = [version(), version()];
      expect(mergeCards(a, b)).toBe(mergeCards(b, a));
    }
  });

  test("weeks of random work on both, syncing now and then: both end up the same, and no session or text is lost", () => {
    for (let seed = 1; seed <= 12; seed++) {
      const random = randomFrom(seed);
      const stores = [new Store(folder(), "desktop"), new Store(folder(), "laptop")] as const;
      const sync = new Syncthing(stores[0].folder, stores[1].folder);
      const settle = () => { for (let i = 0; i < 4; i++) { sync.sync(); stores.forEach((s) => s.refresh()); } };
      const written = new Set<string>(); const started = new Set<string>(); const finished = new Set<string>();
      let minute = 0;
      for (let step = 0; step < 60; step++) {
        const store = stores[random(2)]!;
        minute += random(50);
        const ids = [...store.tasks.keys()].sort();
        const pick = ids[random(ids.length || 1)];
        switch (random(7)) {
          case 0: store.record(start(minute, `s${step}`, store.device)); started.add(`s${step}`); break;
          case 1: { const open = sessions(store)[0]; if (open) store.record(note(minute, open.id, store.device, `n${step}`)); break; }
          case 2: store.addTask(card(`Card ${random(6)}`, { body: `text ${step} here\n` })); written.add(`text ${step} here`); break;
          case 3: if (pick) { store.changeTask(pick, { body: `${store.tasks.get(pick)!.body}text ${step} here\n` }); written.add(`text ${step} here`); } break;
          case 4: if (pick && store.tasks.get(pick)!.column !== "done") store.changeTask(pick, { column: ["inbox", "shallow", "deep"][random(3)] as "inbox" }); break;
          case 5: if (pick) { store.changeTask(pick, { column: "done", done: "2026-12-22 17:40:00", depth: "deep" }); finished.add(pick); } break;
          case 6: settle(); break;
        }
        Bun.sleepSync(2); // files changed at the same millisecond don't happen to a person
      }
      settle();
      const [d, l] = stores;
      expect(sessions(l)).toEqual(sessions(d));
      expect(cards(l)).toEqual(cards(d));
      expect(new Set(sessions(d).map((s) => s.id))).toEqual(started);
      const everything = cards(d).map((c) => c.body).join("\n");
      for (const t of written) expect(everything).toContain(t);
      for (const id of finished) expect(d.tasks.get(id)!.column).toBe("done");
      expect(d.problems).toEqual([]);
      expect(worked(sessions(d).flatMap((s) => s.spans), 0)).toBeGreaterThanOrEqual(0);
    }
  });
});
