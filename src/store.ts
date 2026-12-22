// store.ts: reads and writes the data folder. The logs are the only truth: there's no database,
// and everything the page shows is worked out from them.
//
//   settings.md                 the numbers you can change
//   log/desktop/2026-12.md      what happened, one line each. Only "desktop" writes here.
//   board.md, reports/          written by the tracker, to read in Obsidian (report.ts)
//   reviews/                    your words at the end of each month
//
// Why it can be copied between computers without losing anything: a log has one writer, and it
// only gets longer. Two computers never write in the same log (sync.ts).
import { closeSync, existsSync, fsyncSync, mkdirSync, openSync, readFileSync, renameSync, statSync, utimesSync, writeSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { addMonths } from "./days";
import { readEvent, wallClock, writeEvent } from "./formats";
import { DEFAULTS, SETTINGS_FILE, settingsFrom, type Settings } from "./settings";
import type { Event } from "./types";

/** Something in a file the tracker couldn't read. It's shown on the page, and left alone. */
export interface Problem {
  file: string;
  line: number;
  text: string;
}

/** Grows if a later version writes lines that this one couldn't read. */
const FORMAT = 1;

const README = `# Your work data

Written by the Deep Work tracker. It's all plain text, so you can read it without the tracker.

- \`settings.md\`: how long an hour is, how often the eye alarm rings, how many cards fit. Change it here.
- \`log/\`: everything that happened, one line each, in a folder per device. This is the original: the board and the months are worked out from it. The tracker corrects something by adding a line, and that's the best way: click a session on its page. If you change a line here by hand, do it in the log of the computer you're at, and don't delete any: the other computer would bring it back.
- \`board.md\` and \`reports/\`: the board and each month, to read. The tracker writes over them.
- \`reviews/\`: your answers at the end of each month. Yours to edit.
`;

/** Writes the whole file or nothing: a power cut leaves the old one, never half of the new one. */
export function writeWhole(path: string, text: string) {
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  const temporary = join(dirname(path), `.${basename(path)}.${process.pid}.tmp`);
  const file = openSync(temporary, "w", 0o600);
  writeSync(file, text);
  fsyncSync(file); // on the disk before it takes the old one's place
  closeSync(file);
  renameSync(temporary, path);
}

/** Adds text at the end of a file, starting on a line of its own, and makes sure it's on the disk. */
export function append(path: string, text: string) {
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  const before = existsSync(path) ? readFileSync(path, "utf8") : "";
  const file = openSync(path, "a", 0o600);
  writeSync(file, (before === "" || before.endsWith("\n") ? "" : "\n") + text);
  fsyncSync(file);
  closeSync(file);
}

/** "2026-12" from "log/desktop/2026-12.md" */
const monthIn = (path: string) => path.slice(-10, -3);

export class Store {
  settings: Settings = DEFAULTS;
  /** Goes up each time something was read again, so whoever uses the events knows theirs are old. */
  version = 0;
  #files = new Map<string, { stamp: string; events: Event[]; problems: Problem[] }>();
  #all: Event[] | null = null;

  constructor(readonly folder: string, readonly device: string) {
    if (!/^[a-z0-9][a-z0-9-]*$/.test(device)) throw new Error(`A device name has small letters, digits and "-" only: ${device}`);
    mkdirSync(folder, { recursive: true, mode: 0o700 });
    for (const [name, text] of Object.entries({ "README.md": README, "settings.md": SETTINGS_FILE })) {
      if (existsSync(join(folder, name))) continue;
      writeWhole(join(folder, name), text);
      // Dated long ago, so this untouched copy never looks newer than the one you edited on the other computer.
      utimesSync(join(folder, name), 946_684_800, 946_684_800);
    }
    this.refresh();
  }

  get problems(): Problem[] {
    return [...this.#files.values()].flatMap((f) => f.problems);
  }

  /** Every event of every device. */
  get events(): Event[] {
    return (this.#all ??= [...this.#files.values()].flatMap((f) => f.events));
  }

  /** The events since then. It skips the files of older months, so it stays quick after ten years. */
  since(ms: number): Event[] {
    const oldest = addMonths(new Date(ms).toISOString().slice(0, 7), -1);
    return [...this.#files].flatMap(([path, f]) => (path.startsWith("log/") && monthIn(path) >= oldest ? f.events.filter((e) => e.at >= ms) : []));
  }

  /** When the tracker last ran on this computer. It's the date of an empty file, so a power cut can't garble it. */
  get lastRun(): number | null {
    const path = join(this.folder, ".last-run");
    return existsSync(path) ? statSync(path).mtimeMs : null;
  }
  set lastRun(now: number) {
    const path = join(this.folder, ".last-run");
    if (!existsSync(path)) writeWhole(path, "");
    utimesSync(path, now / 1000, now / 1000);
  }

  /** Reads the files that changed since last time. True if anything did. */
  refresh(): boolean {
    const paths = ["settings.md", ...new Bun.Glob("log/*/[0-9][0-9][0-9][0-9]-[0-9][0-9].md").scanSync({ cwd: this.folder })];
    let changed = false;
    for (const path of paths) {
      try {
        const { mtimeMs, size, ino } = statSync(join(this.folder, path));
        const stamp = `${mtimeMs} ${size} ${ino}`;
        if (this.#files.get(path)?.stamp === stamp) continue;
        const text = readFileSync(join(this.folder, path), "utf8");
        this.#files.set(path, { stamp, ...(path === "settings.md" ? this.#readSettings(text) : readLog(path, text)) });
        changed = true;
      } catch (error) {
        console.error(`store: ${path}: ${error}`); // gone between the list and the reading
      }
    }
    for (const path of this.#files.keys()) {
      if (paths.includes(path)) continue;
      this.#files.delete(path);
      changed = true;
    }
    if (changed) {
      this.#all = null;
      this.version++;
    }
    return changed;
  }

  #readSettings(text: string) {
    const { settings, problems } = settingsFrom(text);
    this.settings = settings;
    return { events: [], problems: problems.map((p) => ({ file: "settings.md", ...p })) };
  }

  /** Adds these events to this device's log, one line each, and makes sure they're on the disk. */
  record(...events: Event[]) {
    const byMonth = Map.groupBy(events, (e) => wallClock(e.at, e.zone).slice(0, 7));
    for (const [month, some] of byMonth) {
      const path = join(this.folder, "log", this.device, `${month}.md`);
      const before = existsSync(path) ? readFileSync(path, "utf8") : "";
      let text = before ? "" : `# ${this.device}, ${month}\n\nOne line for each thing that happened, added by the tracker on ${this.device}. Format ${FORMAT}.\n`;
      for (const event of some) {
        const heading = `## ${longDay(wallClock(event.at, event.zone).slice(0, 10))}`;
        if (!(before + text).includes(heading)) text += `\n${heading}\n\n`;
        text += `${writeEvent(event)}\n`;
      }
      append(path, text); // on a new line, even if a power cut left half of one
    }
    this.refresh();
  }
}

/** "Tuesday 22 December 2026" */
export const longDay = (day: string) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).replace(",", "");

function readLog(path: string, text: string): { events: Event[]; problems: Problem[] } {
  const device = path.split("/")[1]!;
  const events: Event[] = [];
  const problems: Problem[] = [];
  const format = Number(/^[^\n]*\bFormat (\d+)\./m.exec(text)?.[1] ?? FORMAT);
  if (format > FORMAT) problems.push({ file: path, line: 1, text: "This log was written by a newer tracker. Update the one on this computer." });
  let started = false; // the title and the sentence below it aren't events
  text.split(/\r?\n/).forEach((line, i) => {
    const event = readEvent(line, device);
    if (typeof event === "object") events.push(event);
    else if (event === "unreadable" || (started && line.trim() && !line.startsWith("#"))) problems.push({ file: path, line: i + 1, text: line.trim() });
    started ||= typeof event === "object" || line.startsWith("## ");
  });
  return { events, problems };
}
