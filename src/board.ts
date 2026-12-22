// board.ts: the rules of the board. How many cards fit, where a card goes, and what can't be done.
import type { Settings } from "./settings";
import type { Column, Task } from "./types";

export const NAMES: Record<Column, string> = {
  inbox: "Inbox", shallow: "Shallow work", deep: "Deep work", done: "Done", later: "Later", dropped: "Dropped",
};

/** How many cards fit in a column. Done, Later and Dropped have no limit. */
export function slots(column: Column, settings: Settings): number {
  return column === "inbox" || column === "shallow" || column === "deep" ? settings[column] : Infinity;
}

export const inColumn = (tasks: Task[], column: Column) =>
  tasks.filter((t) => t.column === column).sort((a, b) => a.order - b.order || (a.id < b.id ? -1 : 1));

export const hasRoom = (tasks: Task[], column: Column, settings: Settings) =>
  inColumn(tasks, column).length < slots(column, settings);

/** Null if the card can go there. Otherwise, why not, in words for the page. */
export function whyNot(tasks: Task[], task: Task, to: Column, settings: Settings): string | null {
  if (task.column === "done" && to !== "done") return "Done cards stay done.";
  if (task.column === to || hasRoom(tasks, to, settings)) return null;
  return `${NAMES[to]} is full (${slots(to, settings)}). Finish a card there, or move one out first.`;
}

/**
 * The place for a card that should come before `before`, or last. It's a number between its
 * neighbors', so only the moved card's file changes, never the others'.
 */
export function placeBefore(tasks: Task[], column: Column, before: string | null, moving?: string): number {
  const cards = inColumn(tasks, column).filter((t) => t.id !== moving);
  const at = before === null ? -1 : cards.findIndex((t) => t.id === before);
  if (at < 0) return (cards.at(-1)?.order ?? 0) + 1;
  const above = cards[at - 1]?.order ?? cards[at]!.order - 2;
  return (above + cards[at]!.order) / 2;
}
