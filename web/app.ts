// app.ts: the page. It listens to the tracker, and each part draws itself from the state it gets.
import type { State } from "../src/tracker";
import { drawBoard, isDragging } from "./board";
import { drawCalendar } from "./calendar";
import { $, el, isTyped, keepingYourPlace, long, send } from "./dom";
import { drawMonth } from "./month";
import { drawLog, drawTimer, fixSession, focusStart, noteName, tick } from "./timer";

let state: State | null = null; // as the tracker sent it
let shown: State | null = null; // as it's drawn: see draw()
let writing: State["rest"] = null;
let behind = 0; // this computer's clock against the tracker's (they're the same one, except on a phone)
const drawn = new Map<string, string>();

/** Draws a part again only if what it shows changed, so nothing you're typing gets lost. */
function part(name: string, shows: unknown, draw: () => void) {
  const now = JSON.stringify(shows);
  if (drawn.get(name) === now) return;
  drawn.set(name, now);
  keepingYourPlace(draw);
}

function draw() {
  if (!state) return;
  // When the 5 minutes end and you're still writing, the form stays until you save it.
  if (state.rest) writing = state.rest;
  else if (state.running || (writing && !isTyped(noteName(writing.session)))) writing = null;
  const s = (shown = { ...state, rest: writing });
  const { running, paused, rest, day, yesterday, cards, done, projects, known } = s;
  const minutes = <T extends { worked: number }>(list: T[]) => list.map((x) => ({ ...x, worked: Math.round(x.worked / 60_000) }));
  part("timer", [running?.id, running?.goal, running?.project, running?.detail, paused.map((p) => p.id), rest?.session.id, rest?.session.note, known.details.slice(0, 1), known.details.filter((d) => d.mode === "free").slice(0, 5)], () => drawTimer(s));
  part("log", [minutes(day), minutes(yesterday), [...day, ...yesterday].map((x) => isTyped(noteName(x))), rest?.session.id], () => drawLog(s));
  if (!isDragging()) part("board", [minutes(cards), done, projects, running?.card, s.settings, s.today], () => drawBoard(s));
  part("deadlines", [cards.map((c) => [c.id, c.title, c.due, c.project]), done.total], () => { if (location.hash.startsWith("#calendar")) go(); });
  part("status", [s.quietUntil, s.eyes.here], () => {
    const quiet = s.quietUntil > s.now;
    $("status").replaceChildren(
      el("span", { id: "eyes", title: "The next time to look away" }),
      quiet ? el("button.quiet", { onclick: () => send({ do: "quiet", minutes: 0 }) }, "Alarms are off: turn on")
        : el("select.quiet", { "aria-label": "Turn the alarms off for a while", onchange: (e: Event) => send({ do: "quiet", minutes: Number((e.target as HTMLSelectElement).value) }) },
          el("option", { value: "" }, "Alarms on"), ...[30, 60, 90].map((m) => el("option", { value: m }, `Off for ${m} min`))),
      el("button.quiet", { onclick: () => send({ do: "try the alarm" }) }, "Try the alarm"),
    );
  });
  part("problems", s.problems, () => $("problems").replaceChildren(...s.problems.slice(0, 5).map((p) =>
    el("p", {}, p.file ? el("b", {}, `${p.file}, line ${p.line}: `) : null, p.file ? `can't read "${p.text}". It's left as it is; correct it there.` : p.text))));
  part("lists", [known, projects], () => {
    const fill = (id: string, list: string[]) => $(id).replaceChildren(...[...new Set(list)].map((value) => el("option", { value })));
    fill("projects", projects.filter((p) => p.active).map((p) => p.name));
    fill("details", known.details.map((d) => d.detail));
    fill("skills", known.skills);
  });
  second();
}

function second() {
  if (!state || !shown) return;
  const now = Date.now() - behind;
  tick(shown, now);
  const eyes = $("eyes");
  if (eyes) eyes.textContent = state.eyes.here ? `Eyes: rest in ${long(Math.max(60_000, state.eyes.in - (now - state.now)))}` : "Eyes: resting";
}

/** The part after "#" says which page to show; #start and #fix=... come from the notifications. */
function go() {
  const [where = "today", value = ""] = location.hash.slice(1).split("=");
  const page = ["calendar", "month"].includes(where) ? where : "today";
  for (const section of document.querySelectorAll<HTMLElement>(".page")) section.hidden = section.id !== page;
  for (const link of document.querySelectorAll("nav a")) link.toggleAttribute("aria-current", link.getAttribute("href") === `#${page}`);
  if (page === "calendar") void drawCalendar(value);
  if (page === "month") void drawMonth(value);
  if (where === "start") focusStart();
  if (where === "fix" && state) fixSession(value, state);
}

function listen() {
  const source = new EventSource("/api/live");
  source.onmessage = (e) => {
    const first = !state;
    state = JSON.parse(e.data) as State;
    behind = Date.now() - state.now;
    document.body.classList.remove("lost");
    draw();
    if (first) go();
  };
  source.onerror = () => document.body.classList.add("lost"); // the browser tries again by itself
}

addEventListener("hashchange", go);
addEventListener("redraw", draw);
setInterval(second, 1000);
go();
listen();
