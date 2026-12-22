// report.ts: the pages to read in Obsidian (or by a local AI model): board.md and reports/2026-12.md.
// They're written again whenever something changes. Your own words go in reviews/2026-12.md.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { inColumn, NAMES } from "./board";
import { addMonths, monthOf } from "./days";
import { wallClock } from "./formats";
import type { Month } from "./month";
import { longDay, writeWhole } from "./store";
import { duration, type Tracker } from "./tracker";
import type { Card } from "./types";

export const QUESTIONS = [
  "Which finished thing was worth the most?",
  "What got in the way most?",
  "Which one skill is worth learning next?",
  "One plan: if ... happens, then I will ...",
];

const hours = (ms: number) => Math.round(ms / 360_000) / 10;
const cell = (text: string) => text.replaceAll("|", "\\|") || " ";
const monthName = (month: string) => longDay(`${month}-01`).split(" ").slice(2).join(" ");
const table = (heads: string[], rows: (string | number)[][]) =>
  rows.length ? [heads, heads.map(() => "---"), ...rows].map((row) => `| ${row.map((x) => cell(String(x))).join(" | ")} |`).join("\n") : "Nothing yet.";

export function monthReport(m: Month, before: Month): string {
  const share = (x: Month["eyes"]) => (x.rang ? `${Math.round((100 * x.rested) / x.rang)}%` : "-");
  return `---
month: ${m.month}
deep_hours: ${hours(m.deep)}
deep_days: ${m.deepDays}
shallow_hours: ${hours(m.shallow)}
cards_finished: ${m.finished.length}
---
# ${monthName(m.month)}

Written by the tracker, which writes over it. Your own words go in \`reviews/${m.month}.md\`.

## At a glance

${table(["", "This month", "The month before"], [
    ["Deep hours", hours(m.deep), hours(before.deep)],
    ["Days with deep work", m.deepDays, before.deepDays],
    ["Shallow hours", hours(m.shallow), hours(before.shallow)],
    ["of all hours, in free timers", hours(m.free), hours(before.free)],
    ["Cards finished", m.finished.length, before.finished.length],
    ["Eye alarms with a rest", share(m.eyes), share(before.eyes)],
  ])}

## Projects

${table(["Project", "Deep hours", "Shallow hours", "Days"], m.projects.map((p) => [p.name, hours(p.deep), hours(p.shallow), p.days]))}

${m.projects.map((p) => `### ${p.name}\n\n${table(["Doing", "Deep hours", "Shallow hours", "Times"], p.details.map((d) => [d.name, hours(d.deep), hours(d.shallow), d.times]))}`).join("\n\n")}

## Skills

What stopped you on most days comes first, then what serves the most projects.

${table(["Skill", "Days stuck", "Projects it serves", "Hours"], m.skills.map((s) => [s.name, s.stuck, s.projects.join(", "), hours(s.time)]))}

## Finished

${m.finished.map((f) => `- ${f.day.slice(8)}: ${f.title}${f.project ? ` (${f.project})` : ""}`).join("\n") || "Nothing yet."}

## The deep hours

${m.weeks.flatMap((w) => w.strokes).filter((s) => monthOf(s.day) === m.month && s.note).map((s) => `- ${s.day.slice(8)}, ${[s.project, s.detail].filter(Boolean).join(": ")}: ${s.note}`).join("\n") || "No notes yet."}
`;
}

export function boardPage(cards: Card[]): string {
  const line = (c: Card) => `- ${c.link ? `[${c.title}](${c.link})` : c.title}${c.project ? ` (${c.project})` : ""}${c.due ? `, by ${c.due}` : ""}`;
  const done = cards.filter((c) => c.done).sort((a, b) => b.done!.at - a.done!.at);
  return `# Board

Written by the tracker, which writes over it. Move cards on the tracker's page.

${(["deep", "shallow", "inbox", "later"] as const).map((column) => `## ${NAMES[column]}\n\n${inColumn(cards, column).map(line).join("\n") || "Empty."}`).join("\n\n")}

## Done: ${done.length}

${done.slice(0, 100).map((c) => `- ${wallClock(c.done!.at, c.done!.zone).slice(0, 10)}: ${c.title}`).join("\n") || "Nothing yet."}
`;
}

/** Writes the pages whose text changed. */
export function writePages(tracker: Tracker) {
  const { folder } = tracker.store;
  const write = (name: string, text: string) => {
    const path = join(folder, name);
    if (!existsSync(path) || readFileSync(path, "utf8") !== text) writeWhole(path, text);
  };
  write("board.md", boardPage(tracker.cards()));
  const now = monthOf(tracker.state().today);
  for (const month of [addMonths(now, -1), now]) {
    const numbers = tracker.month(month);
    if (numbers.deep + numbers.shallow > 0 || month === now) write(`reports/${month}.md`, monthReport(numbers, tracker.month(addMonths(month, -1))));
  }
}

/** Your review of a month: the file's text, or the questions if you haven't started it. */
export function readReview(folder: string, month: string): string {
  const path = join(folder, "reviews", `${month}.md`);
  return existsSync(path) ? readFileSync(path, "utf8") : `# Review of ${monthName(month)}\n\n${QUESTIONS.map((q) => `## ${q}\n\n`).join("\n")}`;
}

/** Saves it, unless the file changed since the page read it (in Obsidian, say). */
export function saveReview(folder: string, month: string, text: string, before: string): boolean {
  if (readReview(folder, month) !== before) return false;
  writeWhole(join(folder, "reviews", `${month}.md`), text);
  return true;
}

export { duration };
