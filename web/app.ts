// app.ts: the page. It listens to the tracker, and each part draws itself from the state it gets.
import type { State } from "../src/tracker";
import { drawBoard } from "./board";
import { drawCalendar } from "./calendar";
import { $, el, long, send } from "./dom";
import { drawMonth } from "./month";
import { drawTimer, fixSession, focusStart, tick } from "./timer";

let state: State | null = null;
let behind = 0; // this computer's clock against the tracker's (they're the same one, except on a phone)
const drawn = new Map<string, string>();

/** Draws a part again only if what it shows changed, so nothing you're typing gets lost. */
function part(name: string, shows: unknown, draw: () => void) {
  const now = JSON.stringify(shows);
  if (drawn.get(name) === now) return;
  drawn.set(name, now);
  draw();
}

function draw() {
  if (!state) return;
  const s = state;
  const { running, paused, rest, day, yesterday, cards, done, projects, known } = s;
  const still = (list: typeof day) => list.map(({ worked, spans, ...rest }) => [rest, spans]);
  part("timer", [running?.id, running?.goal, running?.note, running?.project, running?.detail, paused.map((p) => p.id), rest?.session.id, rest?.session.note, still(day), still(yesterday)], () => drawTimer(s));
  part("board", [cards.map((c) => ({ ...c, worked: Math.round(c.worked / 60_000) })), done, projects, running?.card, s.settings, s.today], () => drawBoard(s));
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
  if (!state) return;
  const now = Date.now() - behind;
  tick(state, now);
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
setInterval(second, 1000);
go();
listen();
