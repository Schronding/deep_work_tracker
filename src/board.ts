// board.ts: the rules of the board. How many cards fit, where a card goes, and what can't be done.
import type { Settings } from "./settings";
import type { Card, Column } from "./types";

export const NAMES: Record<Column, string> = {
  inbox: "Inbox", shallow: "Shallow work", deep: "Deep work", done: "Done", later: "Later", dropped: "Dropped",
};

/** How many cards fit in a column. Done, Later and Dropped have no limit. */
export function slots(column: Column, settings: Settings): number {
  return column === "inbox" || column === "shallow" || column === "deep" ? settings[column] : Infinity;
}

export const inColumn = (cards: Card[], column: Column) =>
  cards.filter((c) => c.column === column).sort((a, b) => a.order - b.order || (a.id < b.id ? -1 : 1));

export const hasRoom = (cards: Card[], column: Column, settings: Settings) =>
  inColumn(cards, column).length < slots(column, settings);

/** Null if the card can go there. Otherwise, why not, in words for the page. */
export function whyNot(cards: Card[], card: Card, to: Column, settings: Settings): string | null {
  if (card.column === "done" && to !== "done") return "Done cards stay done.";
  if (card.column === to || hasRoom(cards, to, settings)) return null;
  return `${NAMES[to]} is full: ${slots(to, settings)} cards. Finish one, or choose one to change places with.`;
}

/**
 * The place for a card that should come before the card `before`, or last. It's a number between
 * its neighbors', so only the moved card changes, never the others.
 */
export function placeBefore(cards: Card[], column: Column, before: string | null, moving?: string): number {
  const others = inColumn(cards, column).filter((c) => c.id !== moving);
  const at = before === null ? -1 : others.findIndex((c) => c.id === before);
  if (at < 0) return Math.floor(others.at(-1)?.order ?? 0) + 1;
  const above = others[at - 1]?.order ?? others[at]!.order - 2;
  return (above + others[at]!.order) / 2;
}
