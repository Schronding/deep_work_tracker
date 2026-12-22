// sync.ts: brings two computers together with rsync over SSH (which goes through Tailscale).
//
// The one that sleeps, the laptop, does it all, once a minute while it can reach the other:
//   1. it copies the other computer's files into a hidden folder here, .incoming, and takes them in
//   2. it copies its own into .incoming over there, and has the other computer take them in
//
// rsync never writes over your files. How a file is taken in depends on what it is:
//   log/                      Lines are only ever added, so a line that either computer has, both
//                             keep. One that was set up again, or went back to an old backup, gets
//                             its own past back from the other.
//   settings.md, reviews/     You edit these. A change replaces the old text. If both changed while
//                             apart, the later settings win, and a review keeps both texts.
import { existsSync, mkdirSync, readFileSync, statSync, utimesSync } from "node:fs";
import { join } from "node:path";
import { append, writeWhole } from "./store";

const FILES = ["settings.md", "reviews/*.md", "log/*/[0-9][0-9][0-9][0-9]-[0-9][0-9].md"];

const read = (path: string) => (existsSync(path) ? readFileSync(path, "utf8") : "");

// ---- Logs ------------------------------------------------------------------------------------

const eventLines = (text: string) => text.split(/\r?\n/).filter((line) => /^\s*(?:[-*+]\s+)?\d{4}-\d\d-\d\d[ T]\d/.test(line));

/** Its time, its kind, and what it's about. Two lines with the same three are one event, even if one was corrected by hand. */
function eventOf(line: string): string {
  const parts = line.replace(/^\s*(?:[-*+]\s+)?/, "").trim().split(/ *\| */);
  return (parts[1] === "rename" ? parts : parts.slice(0, 3)).join("|");
}

/** The lines of `other` about events that `text` doesn't have, ready to add to it. */
function missing(text: string, other: string): string {
  const have = new Set(eventLines(text).map(eventOf));
  const lines = eventLines(other).filter((line) => !have.has(eventOf(line)));
  return lines.length ? `\n## Back from the other computer\n\n${lines.join("\n")}\n` : "";
}

// ---- What you wrote yourself -------------------------------------------------------------------

/** `last` is the text the two computers last had in common. */
function yourText(name: string, mine: string, theirs: string, last: string, theirsIsLater: boolean): string {
  if (theirs === last || theirs === mine) return mine;
  if (mine === last || mine === "") return theirs;
  // Both changed while they were apart.
  const [later, earlier] = theirsIsLater ? [theirs, mine] : [mine, theirs];
  if (name === "settings.md" || later.includes(earlier.trim())) return later;
  if (earlier.includes(later.trim())) return earlier;
  return `${later.trimEnd()}\n\n## Also written on the other computer\n\n${earlier.trim()}\n`;
}

// ---- Both --------------------------------------------------------------------------------------

/** Takes in what arrived in .incoming. `device` is this computer's name in the log. */
export function takeIn(folder: string, device: string) {
  for (const pattern of FILES) {
    if (!existsSync(join(folder, ".incoming"))) return;
    for (const name of new Bun.Glob(pattern).scanSync({ cwd: join(folder, ".incoming") })) {
      const [there, here, common] = [".incoming", "", ".synced"].map((part) => join(folder, part, name)) as [string, string, string];
      const [arrived, own] = [statSync(there), existsSync(here) ? statSync(here) : null];
      if (own?.size === arrived.size && Math.abs(own.mtimeMs - arrived.mtimeMs) < 2) continue; // the same file
      const [theirs, mine] = [read(there), read(here)];

      if (name.startsWith("log/")) {
        if (name.split("/")[1] === device) {
          // This computer's own log. The tracker may be adding a line right now, so only add, too.
          const lost = mine ? missing(mine, theirs) : theirs;
          if (lost) append(here, lost);
          continue;
        }
        if (mine.startsWith(theirs)) continue; // an older copy
        writeWhole(here, theirs + missing(theirs, mine));
      } else {
        const text = yourText(name, mine, theirs, read(common), !own || arrived.mtimeMs > own.mtimeMs);
        writeWhole(common, theirs);
        if (text === mine) continue;
        writeWhole(here, text);
        if (text !== theirs) continue;
      }
      utimesSync(here, arrived.mtimeMs / 1000, arrived.mtimeMs / 1000); // the same file has the same date on both
    }
  }
}

const SSH = ["ssh", "-o", "BatchMode=yes", "-o", "ConnectTimeout=5", "-o", "ServerAliveInterval=5"];

async function run(command: string[]) {
  const child = Bun.spawn(command, { stdin: "ignore", stdout: "ignore", stderr: "pipe" });
  const [code, said] = [await child.exited, (await new Response(child.stderr).text()).trim()];
  if (code !== 0) throw new Error(said.split("\n")[0] || `${command[0]} ended with ${code}`);
}

/** Has the other computer take in what was sent. `peer` is "desktop:DeepWork". */
export const takeInThere = (peer: string) => () => run([...SSH, peer.split(":")[0]!, ".local/bin/deepwork", "take-in"]);

/** `peer` is the other computer's data folder, as rsync writes it. */
export async function sync(folder: string, device: string, peer: string, there: () => unknown = takeInThere(peer)) {
  const only = ["/settings.md", "/reviews/", "/reviews/*.md", "/log/", "/log/*/", "/log/*/*.md"].map((name) => `--include=${name}`);
  // Two files count as the same only if their dates agree to the nanosecond, not to the second.
  const copy = (from: string, to: string) => run(["rsync", "-a", "--modify-window=-1", "--timeout=20", "-e", SSH.join(" "), ...only, "--exclude=*", from, to]);

  mkdirSync(join(folder, ".incoming"), { recursive: true, mode: 0o700 });
  await copy(`${peer}/`, `${folder}/.incoming/`);
  takeIn(folder, device);
  const sent = FILES.slice(0, 2).flatMap((pattern) => [...new Bun.Glob(pattern).scanSync({ cwd: folder })]).map((name) => [name, read(join(folder, name))] as const);
  await copy(`${folder}/`, `${peer}/.incoming/`);
  await there();
  // Only now is it certain that the other side has these.
  for (const [name, text] of sent) writeWhole(join(folder, ".synced", name), text);
}

