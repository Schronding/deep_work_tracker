// backup.ts: one archive a day of the whole data folder, next to it: DeepWork-backups/2026-12-22.tar.gz
//
// Copying to the other computer isn't a backup: a mistake gets copied too. This keeps the last 14
// days and the first of every month. To go back: open the archive, and copy the file you need.
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const KEEP_DAYS = 14;

export const backupsOf = (folder: string) => `${folder}-backups`;

/** Makes today's backup if there isn't one, and checks that it can be read. Returns its path, or null. */
export async function backUp(folder: string, today: string): Promise<string | null> {
  const place = backupsOf(folder);
  const path = join(place, `${today}.tar.gz`);
  if (existsSync(path)) return null;
  mkdirSync(place, { recursive: true, mode: 0o700 });
  const files: Record<string, string> = {};
  for (const name of new Bun.Glob("**/*.md").scanSync({ cwd: folder })) files[name] = readFileSync(join(folder, name), "utf8");
  const bytes = await new Bun.Archive(files, { compress: "gzip" }).bytes();

  // A backup nobody tried to read isn't one: open it again and compare every file.
  const inside = await new Bun.Archive(bytes).files();
  for (const [name, text] of Object.entries(files)) {
    if ((await inside.get(name)?.text()) !== text) throw new Error(`The backup of ${name} doesn't match.`);
  }
  writeFileSync(`${path}.tmp`, bytes, { mode: 0o600 });
  renameSync(`${path}.tmp`, path);

  const days = readdirSync(place).filter((name) => /^\d{4}-\d\d-\d\d\.tar\.gz$/.test(name)).sort();
  const firsts = new Set(days.filter((day, i) => day.slice(0, 7) !== days[i - 1]?.slice(0, 7)));
  for (const day of days.slice(0, -KEEP_DAYS)) if (!firsts.has(day)) rmSync(join(place, day));
  return path;
}
