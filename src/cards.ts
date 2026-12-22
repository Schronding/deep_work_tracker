// cards.ts: turns the "card", "change", "project" and "rename" events of every device into the board.
//
// The same idea as timeline.ts: play the events in order of time, and the last word wins, field by
// field. So a card renamed on the laptop and moved on the desktop ends up renamed AND moved.
// One exception: a finished card stays finished, unless it's undone within a minute.
import { inOrder } from "./timeline";
import type { Card, Event, Project, Session, Tag } from "./types";

/** How long "Undo" works after finishing a card. */
export const UNDO = 60_000;

/** "Writing  Artículo-1" and "writing articulo 1" are the same tag. */
export const same = (tag: string) =>
  tag.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[\s_-]+/g, " ").trim();

export class Board {
  readonly cards = new Map<string, Card>();
  readonly projects: Project[] = [];
  #renamed: Record<Tag, Map<string, string>> = { project: new Map(), detail: new Map(), skill: new Map() };

  constructor(events: Event[]) {
    const ordered = inOrder(events);
    // Cards first: a change can carry an earlier time than its card, if one computer's clock is slow.
    for (const e of ordered) {
      if (e.kind !== "card" || this.cards.has(e.card)) continue;
      const { card: id, title, column, project, detail, due, link, order } = e;
      this.cards.set(id, { id, title, column, project, detail, due, link, order, created: e.at, moved: e.at, done: column === "done" ? { at: e.at, zone: e.zone, from: "inbox" } : null });
    }
    for (const e of ordered) {
      if (e.kind === "change") this.#change(e);
      if (e.kind === "project") {
        const old = this.projects.find((p) => same(p.name) === same(e.project));
        if (!old) this.projects.push({ name: e.project, color: e.color ?? 1, active: e.active ?? true });
        else Object.assign(old, { color: e.color ?? old.color, active: e.active ?? old.active });
      }
      if (e.kind === "rename") this.#rename(e.what, e.from, e.to);
    }
    for (const card of this.cards.values()) {
      card.project = this.called("project", card.project);
      card.detail = this.called("detail", card.detail);
    }
  }

  #change(e: Extract<Event, { kind: "change" }>) {
    const card = this.cards.get(e.card);
    if (!card) return; // its first line is in a log that hasn't arrived yet
    const { title, project, detail, due, link } = e;
    for (const [name, value] of Object.entries({ title, project, detail, due, link })) {
      if (value !== undefined) card[name as "title"] = value;
    }
    const undoing = card.done !== null && e.undo === true && e.at - card.done.at <= UNDO;
    if (card.done && !undoing) return;
    if (e.order !== undefined) card.order = e.order;
    if (e.column === undefined || e.column === card.column) return;
    card.done = e.column === "done" ? { at: e.at, zone: e.zone, from: card.column } : null;
    card.column = e.column;
    card.moved = e.at;
  }

  #rename(what: Tag, from: string, to: string) {
    const renamed = this.#renamed[what];
    for (const [old, name] of renamed) if (same(name) === same(from)) renamed.set(old, to);
    if (same(from) !== same(to)) renamed.delete(same(to)); // it's a name in use again
    renamed.set(same(from), to);
    if (what !== "project") return;
    const [old, other] = [from, to].map((name) => this.projects.findIndex((p) => same(p.name) === same(name)));
    if (old! < 0) return;
    if (other! >= 0 && other !== old) this.projects.splice(old!, 1); // two projects become one
    else this.projects[old!]!.name = to;
  }

  /** What a tag is called today, if it was renamed since it was written. */
  called(what: Tag, name: string): string {
    return this.#renamed[what].get(same(name)) ?? name;
  }

  /** The same sessions, with today's names. */
  named(sessions: Session[]): Session[] {
    return sessions.map((s) => ({ ...s, project: this.called("project", s.project), detail: this.called("detail", s.detail), skill: this.called("skill", s.skill) }));
  }
}
