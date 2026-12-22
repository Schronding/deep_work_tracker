// store.ts: reads and writes the data folder. These files are the only truth: there's no database.
//
//   settings.md                 the numbers you can change
//   projects.md                 your projects
//   tasks/2026/some-card.md     one file per card
//   log/desktop/2026-12.md      what happened, one line each. Only "desktop" writes here.
//   reports/ and reviews/       see report.ts
//
// Why this can be copied between computers by any tool without losing anything:
//   - A log has one writer. Two computers never change the same log.
//   - Log lines are only added. Cards are only added or changed. Nothing is ever deleted.
//   - If two computers change the same card while apart, the sync tool keeps both versions, and
//     mergeCards() below puts them together.
import { closeSync, existsSync, fsyncSync, mkdirSync, openSync, readFileSync, renameSync, statSync, writeSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { changeNote, readEvent, readNote, readProject, readTask, slug, taskFields, wallClock, writeEvent, writeProject } from "./formats";
import { DEFAULTS, SETTINGS, settingsFrom, type Settings } from "./settings";
import type { Event, Project, Task } from "./types";

/** Something in a file the tracker couldn't read. It's shown on the page, and left alone. */
export interface Problem {
  file: string;
  line: number;
  text: string;
}

const README = `# Your work data

Written by the Deep Work tracker. Plain text: you can read all of it here, and change most of it.

- \`settings.md\`: how long an hour is, how often the eye alarm rings, how many cards fit.
- \`projects.md\`: your projects. \`active: no\` puts one away.
- \`tasks/\`: one note per card. Change anything on top, write anything below. \`column\` is inbox, shallow, deep, done, later or dropped.
- \`log/\`: what happened, one line each, in a folder per device. Better not to edit: the tracker can correct a session, and does it by adding a line.
- \`reports/\`: a summary of each month, written by the tracker. It writes over it, so your own words go in \`reviews/\`.
- \`reviews/\`: your answers at the end of each month. The tracker creates the file once and never touches it again.
- \`merged/\`: old versions of cards that two computers changed at the same time. Both versions are already together in the card.
`;

/** Sync tools name the second version of a file like this. */
const CONFLICT = /\.sync-conflict-\d{8}-\d{6}-[A-Z0-9]+(?=\.md$)/;

/** Writes the whole file or nothing: a power cut leaves the old one, never half of the new one. */
function writeWhole(path: string, text: string) {
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  const temporary = join(dirname(path), `.${basename(path)}.${process.pid}.tmp`);
  const file = openSync(temporary, "w", 0o600);
  writeSync(file, text);
  fsyncSync(file); // on the disk before it takes the old one's place
  closeSync(file);
  renameSync(temporary, path);
}

/**
 * Two versions of one card, changed on two computers while they were apart. The one changed last
 * wins, except that a finished card stays finished. If both have text of their own, both stay.
 */
export function mergeCards(a: { text: string; changed: number }, b: { text: string; changed: number }): string {
  // Both computers do this, so both must choose the same: by time, then by the text itself.
  const [newer, older] = a.changed > b.changed || (a.changed === b.changed && a.text > b.text) ? [a, b] : [b, a];
  const [n, o] = [readNote(newer.text), readNote(older.text)];
  let merged = newer.text;
  if (o.fields.column === "done" && n.fields.column !== "done") {
    merged = changeNote(merged, { column: "done", done: String(o.fields.done ?? ""), depth: String(o.fields.depth ?? "") || null });
  }
  const extra = o.body.trim();
  if (extra && !n.body.includes(extra)) merged = `${merged.trimEnd()}\n\n## Also written on another computer\n\n${extra}\n`;
  return merged;
}

export class Store {
  settings: Settings = DEFAULTS;
  projects: Project[] = [];
  readonly tasks = new Map<string, Task>();
  #files = new Map<string, { stamp: string; events: Event[]; problems: Problem[] }>();
  #events: Event[] | null = null;

  constructor(readonly folder: string, readonly device: string) {
    mkdirSync(folder, { recursive: true, mode: 0o700 });
    if (!existsSync(join(folder, "README.md"))) writeWhole(join(folder, "README.md"), README);
    if (!existsSync(join(folder, "settings.md"))) {
      const lines = Object.values(SETTINGS).map(([name, value]) => `${name}: ${value}`);
      const meanings = Object.values(SETTINGS).map(([name, value, min, max, meaning]) => `- \`${name}\`: ${meaning}. Normally ${value}; from ${min} to ${max}.`);
      writeWhole(join(folder, "settings.md"), `---\n${lines.join("\n")}\n---\n\nChange a number above; the tracker sees it within seconds.\n\n${meanings.join("\n")}\n`);
    }
    this.refresh();
  }

  get problems(): Problem[] {
    return [...this.#files.values()].flatMap((f) => f.problems);
  }

  /** Every event of every device. A line that arrived twice counts once. */
  get events(): Event[] {
    if (!this.#events) {
      const seen = new Set<string>();
      this.#events = [...this.#files.values()].flatMap((f) => f.events).filter((e) => {
        const line = e.device + writeEvent(e);
        return !seen.has(line) && !!seen.add(line);
      });
    }
    return this.#events;
  }

  /** Reads the files that changed since last time. True if anything did. */
  refresh(): boolean {
    let changed = false;
    const found = new Set<string>();
    const look = (pattern: string, read: (path: string, text: string) => { events?: Event[]; problems?: Problem[] } | void) => {
      for (const path of new Bun.Glob(pattern).scanSync({ cwd: this.folder })) {
        found.add(path);
        try {
          const { mtimeMs, size, ino } = statSync(join(this.folder, path));
          const stamp = `${mtimeMs} ${size} ${ino}`;
          if (this.#files.get(path)?.stamp === stamp) continue;
          const result = read(path, readFileSync(join(this.folder, path), "utf8")) ?? {};
          this.#files.set(path, { stamp, events: result.events ?? [], problems: result.problems ?? [] });
          changed = true;
        } catch (error) {
          console.error(`store: ${path}: ${error}`); // gone between the list and the reading
        }
      }
    };

    for (const path of new Bun.Glob("**/*.sync-conflict-*.md").scanSync({ cwd: this.folder })) this.#merge(path);

    look("settings.md", (path, text) => {
      const note = readNote(text);
      this.settings = settingsFrom(note.fields);
      return { problems: note.problem ? [{ file: path, line: 1, text: note.problem }] : [] };
    });
    look("projects.md", (_, text) => {
      this.projects = text.split(/\r?\n/).map(readProject).filter((p) => p !== null);
    });
    look("tasks/**/*.md", (path, text) => {
      const id = path.slice("tasks/".length, -".md".length);
      const { problem, ...task } = readTask(id, text);
      this.tasks.set(id, task);
      return { problems: problem ? [{ file: path, line: 1, text: problem }] : [] };
    });
    look("log/*/*.md", (path, text) => {
      const device = path.split("/")[1]!;
      const events: Event[] = [];
      const problems: Problem[] = [];
      text.split(/\r?\n/).forEach((line, i) => {
        const event = readEvent(line, device);
        if (event === "unreadable") problems.push({ file: path, line: i + 1, text: line });
        else if (event !== "not a line") events.push(event);
      });
      return { events, problems };
    });

    for (const path of this.#files.keys()) {
      if (found.has(path)) continue;
      this.#files.delete(path);
      if (path.startsWith("tasks/")) this.tasks.delete(path.slice("tasks/".length, -".md".length));
      changed = true;
    }
    if (changed) this.#events = null;
    return changed;
  }

  /** Adds one line to this device's log, and makes sure it's on the disk. */
  record(event: Event) {
    const wall = wallClock(event.at, event.zone);
    const path = join("log", this.device, `${wall.slice(0, 7)}.md`);
    const full = join(this.folder, path);
    const line = writeEvent(event);
    const heading = `## ${new Date(`${wall.slice(0, 10)}T00:00:00Z`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })}`;
    let text: string;
    if (!existsSync(full)) {
      mkdirSync(dirname(full), { recursive: true, mode: 0o700 });
      text = `# ${this.device}, ${wall.slice(0, 7)}\n\nOne line for each thing that happened, added by the tracker on ${this.device}.\n\n${heading}\n\n${line}\n`;
    } else {
      const before = readFileSync(full, "utf8");
      // A power cut can leave half a line. Start on a new one, so it can't spoil this one.
      text = (before.endsWith("\n") || before === "" ? "" : "\n") + (before.includes(heading) ? "" : `\n${heading}\n\n`) + `${line}\n`;
    }
    const file = openSync(full, "a", 0o600);
    writeSync(file, text);
    fsyncSync(file);
    closeSync(file);
    this.refresh();
  }

  addTask(fields: Omit<Task, "id" | "body"> & { body?: string }): Task {
    const year = fields.created.slice(0, 4);
    const name = slug(fields.title);
    let id = `${year}/${name}`;
    for (let n = 2; this.tasks.has(id) || existsSync(join(this.folder, "tasks", `${id}.md`)); n++) id = `${year}/${name}-${n}`;
    const task: Task = { body: "", ...fields, id };
    writeWhole(join(this.folder, "tasks", `${id}.md`), changeNote(task.body, taskFields(task)));
    this.refresh();
    return this.tasks.get(id)!;
  }

  /** Changes some fields of a card. Reads the file again first, to keep what Obsidian just wrote. */
  changeTask(id: string, changes: Partial<Omit<Task, "id">>): Task {
    const task = this.tasks.get(id);
    if (!task) throw new Error(`There's no card called ${id}.`);
    const path = join(this.folder, "tasks", `${id}.md`);
    const fields = taskFields({ ...task, ...changes });
    const changed = Object.fromEntries(Object.entries(fields).filter(([name]) => name in changes));
    let text = readFileSync(path, "utf8");
    if (changes.body !== undefined) text = text.slice(0, text.length - readNote(text).body.length) + changes.body;
    writeWhole(path, changeNote(text, changed));
    this.refresh();
    return this.tasks.get(id)!;
  }

  saveProjects(projects: Project[]) {
    // Lines that aren't projects, like a heading or a note of yours, stay where they are.
    const path = join(this.folder, "projects.md");
    const before = existsSync(path) ? readFileSync(path, "utf8") : "# Projects\n\nWhat your hours are for. `active: no` puts one away.\n\n";
    const left = [...projects];
    const lines = before.trimEnd().split(/\r?\n/).flatMap((line) => {
      const old = readProject(line);
      if (!old) return [line];
      const at = left.findIndex((p) => p.name === old.name);
      return at < 0 ? [] : [writeProject(left.splice(at, 1)[0]!)];
    });
    if (lines.length && readProject(lines.at(-1)!) === null && lines.at(-1) !== "") lines.push("");
    writeWhole(path, [...lines, ...left.map(writeProject), ""].join("\n"));
    this.refresh();
  }

  /** Puts the second version of a file, kept by the sync tool, back into the first. */
  #merge(copy: string) {
    const original = copy.replace(CONFLICT, "");
    if (original === copy || copy.startsWith("merged/")) return;
    const [from, to] = [join(this.folder, copy), join(this.folder, original)];
    if (original.startsWith("tasks/") && existsSync(to)) {
      const version = (path: string) => ({ text: readFileSync(path, "utf8"), changed: Math.floor(statSync(path).mtimeMs) });
      writeWhole(to, mergeCards(version(to), version(from)));
    } else if (original.startsWith("log/")) {
      return; // read as part of that device's log; equal lines count once
    }
    const keep = join(this.folder, "merged", copy.replaceAll("/", " "));
    mkdirSync(dirname(keep), { recursive: true, mode: 0o700 });
    renameSync(from, keep);
  }
}
