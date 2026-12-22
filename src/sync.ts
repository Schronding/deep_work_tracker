// sync.ts: brings two computers together with rsync over SSH (which goes through Tailscale).
//
// The one that sleeps, the laptop, does both halves whenever it can reach the other:
//   1. gets the other computer's log
//   2. sends its own
// Each log has one writer, so neither half can overwrite work. Copies land in a hidden folder,
// .incoming, and the tracker there takes them in only if they didn't get shorter: an old copy
// can't replace a newer one. settings.md and reviews/ are yours: the one saved last wins.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { writeWhole } from "./store";

/** Takes in the logs that arrived in .incoming. Returns the names of the files that changed. */
export function takeIn(folder: string, device: string): string[] {
  const taken: string[] = [];
  const incoming = join(folder, ".incoming");
  if (!existsSync(incoming)) return taken;
  for (const name of new Bun.Glob("log/*/[0-9][0-9][0-9][0-9]-[0-9][0-9].md").scanSync({ cwd: incoming })) {
    if (name.split("/")[1] === device) continue; // only this computer writes its own log
    const [text, path] = [readFileSync(join(incoming, name), "utf8"), join(folder, name)];
    const old = existsSync(path) ? readFileSync(path, "utf8") : "";
    if (text === old || old.startsWith(text)) continue;
    writeWhole(path, text);
    taken.push(name);
  }
  return taken;
}

/** `peer` is the other data folder, as rsync writes it: "desktop:DeepWork". */
export async function sync(folder: string, device: string, peer: string): Promise<void> {
  const rsync = async (...args: string[]) => {
    const child = Bun.spawn(["rsync", "-a", "--timeout=20", "-e", "ssh -o BatchMode=yes -o ConnectTimeout=5", ...args], { stdout: "ignore", stderr: "pipe" });
    if ((await child.exited) !== 0) throw new Error((await new Response(child.stderr).text()).trim().split("\n")[0]);
  };
  // "/./" marks where the names kept at the other end begin.
  await rsync("-R", `--exclude=/log/${device}/`, `${peer}/./log`, `${join(folder, ".incoming")}/`);
  takeIn(folder, device);
  if (existsSync(join(folder, "log", device))) await rsync("-R", "--mkpath", `${folder}/./log/${device}`, `${peer}/.incoming/`);
  const yours = ["--update", "--include=/settings.md", "--include=/reviews/", "--include=/reviews/*.md", "--exclude=*"];
  await rsync(...yours, `${peer}/`, `${folder}/`);
  await rsync(...yours, `${folder}/`, `${peer}/`);
}
