// board.ts: the four columns. An empty place is drawn too, so you see how much room is left.
// Drag a card, or click it: everything dragging does, the card's own window can do as well.
import { NAMES, slots, inColumn } from "../src/board";
import type { BoardCard, State } from "../src/tracker";
import type { Card, Column } from "../src/types";
import { $, closeDialog, dayName, el, field, forget, long, openDialog, redraw, remembers, send, values } from "./dom";

let s: State;
let dragging: string | null = null;
let laterOpen = false;

/** The board waits while a card is in the air. */
export const isDragging = () => dragging !== null;

export function drawBoard(state: State) {
  s = state;
  $("board").replaceChildren(capture(), el("div.columns", {}, column("inbox"), column("shallow"), column("deep"), done()), later(), projects());
}

const color = (project: string) => s.projects.find((p) => p.name === project)?.color ?? 0;
const daysTo = (day: string) => Math.round((Date.parse(day) - Date.parse(s.today)) / 86_400_000);
const dueText = (due: string) => {
  const days = daysTo(due);
  const near = days === 0 ? "today" : days === 1 ? "tomorrow" : days === -1 ? "yesterday" : days < 0 ? `${-days} days ago` : days < 7 ? dayName(due, { weekday: "long" }) : dayName(due, { day: "numeric", month: "short" });
  return `due ${near}`;
};

/** A form with one field. It's empty at once, ready for the next, and gets its text back if that didn't work. */
function quick(name: string, command: (text: string) => object, ...inside: HTMLElement[]) {
  const form: HTMLFormElement = remembers(name, el<HTMLFormElement>(`form.${name}`, { onsubmit: async (e: Event) => {
    e.preventDefault();
    const field = () => document.querySelector<HTMLInputElement>(`form[data-name=${name}] input`)!;
    const text = field().value;
    field().value = "";
    forget(name);
    if (!(await send(command(text))) && !field().value) field().value = text;
  } }, ...inside));
  return form;
}

function capture() {
  return quick("capture", (title) => ({ do: "card", title }), el("input", { name: "title", placeholder: "A task or a thought, then Enter", "aria-label": "New card", maxlength: 200, required: true, autocomplete: "off" }), el("button", {}, "Add"));
}

/** Moves a card, and if the column is full asks which one makes room. */
async function move(card: Card, to: Column, before: string | null = null) {
  if (card.column === to && !before) return;
  const there = inColumn(s.cards, to);
  if (card.column !== to && there.length >= slots(to, s.settings)) {
    openDialog(el("h2", {}, `${NAMES[to]} is full`), el("p", {}, `It holds ${slots(to, s.settings)} cards. Which one changes places with "${card.title}"?`),
      ...there.map((c) => el("button.wide", { onclick: () => { void send({ do: "move", card: card.id, to, swap: c.id }); closeDialog(); } }, c.title)),
      el("button.quiet", { onclick: closeDialog }, "None: leave it where it is"));
    return;
  }
  closeDialog();
  await send({ do: "move", card: card.id, to, before }, to === "done" ? { label: "Undo", command: { do: "undo done", card: card.id } } : undefined);
}

/** Makes an element take cards that are dropped on it. */
function takes(node: HTMLElement, to: Column, before: string | null = null) {
  node.ondragover = (e) => { e.preventDefault(); node.classList.add("over"); };
  node.ondragleave = () => node.classList.remove("over");
  node.ondrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    node.classList.remove("over");
    const card = s.cards.find((c) => c.id === dragging);
    dragging = null;
    if (card && card.id !== before) void move(card, to, before);
  };
  return node;
}

function column(name: "inbox" | "shallow" | "deep") {
  const cards = inColumn(s.cards, name) as BoardCard[];
  const room = slots(name, s.settings);
  return takes(el(`section.column.${name}`, { "aria-label": NAMES[name] },
    el("h2", {}, NAMES[name], el(`small${cards.length > room ? ".over" : ""}`, {}, `${cards.length} of ${room}`)),
    ...cards.map(cardBox), ...Array.from({ length: Math.max(0, room - cards.length) }, () => el("div.slot"))), name);
}

function cardBox(c: BoardCard) {
  const days = Math.floor((s.now - c.moved) / 86_400_000);
  const canStart = c.column === "deep" || c.column === "shallow";
  const facts = [c.due && el(`span${daysTo(c.due) <= 2 ? ".soon" : ""}`, {}, dueText(c.due)), c.worked >= 60_000 && el("span", {}, long(c.worked)), days >= 7 && el("span", {}, `here for ${days} days`)].filter(Boolean) as Node[];
  const box = el(`article.card.p${color(c.project)}${s.running?.card === c.id ? ".now" : ""}`, { draggable: true, "data-card": c.id },
    el("button.title", { onclick: () => openCard(c) }, c.title),
    c.project && el("span.project", {}, c.project),
    facts.length > 0 && el("p.facts", {}, ...facts),
    canStart && s.running?.card !== c.id && el("button.start", { title: `Start ${s.settings.workFor} minutes on it`, onclick: () => send({ do: "start", mode: "hour", depth: c.column, project: c.project, detail: c.detail || c.title, card: c.id }) }, "Start"));
  box.ondragstart = (e) => { dragging = c.id; e.dataTransfer?.setData("text/plain", c.title); box.classList.add("dragged"); };
  box.ondragend = () => { dragging = null; box.classList.remove("dragged"); redraw(); };
  return takes(box, c.column, c.id);
}

function done() {
  const { latest, total, thisMonth } = s.done;
  return takes(el("section.column.done", { "aria-label": NAMES.done },
    el("h2", {}, NAMES.done), el("p.count", {}, el("b", {}, total), ` finished, ${thisMonth} this month`),
    el("ol", { "data-scrolls": true }, ...latest.map((c) => el(`li.p${color(c.project)}`, { title: c.project || undefined }, c.title))),
    total > latest.length && el("button.quiet", { onclick: async () => {
      const all = (await (await fetch("/api/done")).json()) as Card[];
      openDialog(el("h2", {}, `${all.length} finished`), el("ol.all", {}, ...all.map((c) => el("li", {}, el("small", {}, new Date(c.done!.at).toISOString().slice(0, 10)), ` ${c.title}`))));
    } }, "See all")), "done");
}

function later() {
  const cards = inColumn(s.cards, "later") as BoardCard[];
  const soon = cards.filter((c) => c.due && daysTo(c.due) <= 7).length;
  return takes(el("details.later", { open: laterOpen || soon > 0, ontoggle: (e: Event) => { laterOpen = (e.target as HTMLDetailsElement).open; } },
    el("summary", {}, `Later: ${cards.length}`, soon > 0 && el("b.soon", {}, `${soon} due within a week`)),
    el("div.row", {}, ...cards.map(cardBox))), "later");
}

function projects() {
  const [active, away] = [s.projects.filter((p) => p.active), s.projects.filter((p) => !p.active)];
  const form = quick("project", (name) => ({ do: "project", name }),
    el("input", { name: "name", placeholder: "New project", "aria-label": "New project", maxlength: 60, required: true, autocomplete: "off" }));
  return el("div.projects", {}, el("h2", {}, "Projects", el("small", {}, `${active.length} of ${s.settings.projects}`)),
    ...active.map((p) => el(`button.p${p.color}`, { onclick: () => openProject(p.name) }, p.name)), form,
    away.length > 0 && el("small", {}, "Put away: ", ...away.map((p) => el("button.quiet", { onclick: () => send({ do: "project", name: p.name }) }, p.name))));
}

function openProject(name: string) {
  const form = el<HTMLFormElement>("form.line", { onsubmit: async (e: Event) => { e.preventDefault(); if (await send({ do: "rename", what: "project", from: name, to: values(form).to })) closeDialog(); } },
    field("New name. The past changes too.", { name: "to", value: name, required: true, maxlength: 60 }), el("button", {}, "Rename"));
  openDialog(el("h2", {}, name), form, el("button.wide", { onclick: () => { void send({ do: "project", name, active: false }); closeDialog(); } }, "Put it away: it makes room, and its hours stay"));
}

/** The card's own window. */
export function openCard(c: BoardCard) {
  const form = el<HTMLFormElement>("form", { onsubmit: async (e: Event) => {
    e.preventDefault();
    if (await send({ do: "change", card: c.id, ...values(form) })) closeDialog();
  } },
    field("Task", { name: "title", value: c.title, required: true, maxlength: 200 }),
    el("div.pair", {}, field("Project", { name: "project", value: c.project, list: "projects" }), field("Doing", { name: "detail", value: c.detail, list: "details", placeholder: "the same as the task" })),
    el("div.pair", {}, field("Deadline", { name: "due", type: "date", value: c.due }), field("Link to a note or a page", { name: "link", value: c.link, placeholder: "obsidian://..." })),
    el("button.main", {}, "Save"));
  openDialog(form,
    c.link && el("p", {}, el("a", { href: c.link, target: "_blank", rel: "noreferrer" }, "Open its note")),
    c.last && el("p.said", {}, `Last time: ${c.last}`),
    el("p.moves", {}, "Move to ", ...(["inbox", "shallow", "deep", "done", "later", "dropped"] as Column[]).filter((to) => to !== c.column).map((to) => el("button", { onclick: () => move(c, to) }, NAMES[to]))));
}
