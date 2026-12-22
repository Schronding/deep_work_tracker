// timer.ts: the panel on the left. The timer, "what did you do?", and the list of the day.
import type { Shift, State } from "../src/tracker";
import { $, choice, clockFace, closeDialog, el, field, forget, hhmm, isTyped, long, nameOf, openDialog, redraw, remembers, send, values } from "./dom";

let somethingElse = false; // during the rest, you asked to start something else

export function drawTimer(s: State) {
  if (s.running) forget("start");
  if (s.running || !s.rest) somethingElse = false;
  const panel = s.running ? running(s.running) : s.rest && !somethingElse ? resting(s.rest, s) : start(s);
  $("timer").className = s.running ? s.running.depth : s.rest ? "rest" : "idle";
  $("timer").replaceChildren(panel, ...s.paused.map((p) =>
    el("div.paused", {}, el("span", {}, el("b", {}, "Paused: "), `${nameOf(p)}, ${long(p.worked)}`),
      el("button", { onclick: () => send({ do: "resume", session: p.id }) }, "Resume"), el("button.quiet", { onclick: () => send({ do: "stop", session: p.id }) }, "Finish"))));
}

export function drawLog(s: State) {
  $("log").replaceChildren(...list("Today", s.day, s), ...list("Yesterday", s.yesterday, s));
}

/** Every second: the digits, and nothing else. */
export function tick(s: State, now: number) {
  const face = $("face");
  if (!face) return;
  const r = s.running;
  if (r) {
    const worked = r.worked + now - s.now;
    face.textContent = r.mode === "hour" ? clockFace(r.goal - worked) : clockFace(worked);
    $("ring")?.style.setProperty("--part", String(r.mode === "hour" ? Math.min(1, worked / r.goal) : 0));
    document.title = `${face.textContent} ${nameOf(r)}`;
  } else {
    if (s.rest) face.textContent = clockFace(s.rest.until - now);
    document.title = s.paused.length ? `Paused: ${nameOf(s.paused[0]!)}` : "Deep Work";
  }
}

function running(r: Shift) {
  return el("div", {},
    el("p.kind", {}, `${r.depth === "deep" ? "Deep" : "Shallow"} work${r.mode === "free" ? ", free timer" : ""}`),
    el("p.name", {}, nameOf(r)),
    el("div.ring", { id: "ring", hidden: r.mode === "free" }),
    el("p.face", { id: "face" }),
    el("div.buttons", {},
      el("button.main", { onclick: () => send({ do: "pause" }) }, "Pause"),
      r.mode === "hour" && el("button", { onclick: () => send({ do: "more", session: r.id }) }, "5 more"),
      el("button", { onclick: () => send({ do: "stop", session: r.id }) }, "Finish"),
      el("button.quiet", { onclick: () => edit(r) }, "Note")),
  );
}

function resting({ session, until }: NonNullable<State["rest"]>, s: State) {
  return el("div", {},
    el("p.kind", {}, "5 minutes to rest and write"),
    el("p.face", { id: "face" }, clockFace(until - Date.now())),
    session.note ? el("p", {}, "Written. Stay off the screen until the 5 minutes end.") : el("p", {}, "Stand up and look far away first. Then write:"),
    noteForm(session),
    el("div.buttons", {}, el("button.quiet", { onclick: () => send({ do: "more", session: session.id }) }, "5 more minutes"), el("button.quiet", { onclick: () => { somethingElse = true; drawTimer(s); focusStart(); } }, "Start something else")),
  );
}

export const noteName = (s: Shift) => `note ${s.id}`;

/** "What did you do?", with the tags, the skill it needed, and whether you got stuck. */
function noteForm(s: Shift) {
  const form: HTMLFormElement = remembers(noteName(s), el<HTMLFormElement>("form.note", {
    onsubmit: async (e: Event) => {
      e.preventDefault();
      const v = values(form);
      if (await send({ do: "note", session: s.id, text: v.text, project: v.project, detail: v.detail, skill: v.skill, stuck: v.stuck === "on" })) {
        forget(noteName(s));
        closeDialog();
        redraw();
      }
    },
  },
    el("label.field", {}, el("span", {}, "What did you do, and what comes next?"), el("textarea", { name: "text", rows: 3, placeholder: "Did: ...  Next: ...", value: s.note })),
    el("div.pair", {}, field("Project", { name: "project", value: s.project, list: "projects" }), field("Doing", { name: "detail", value: s.detail, list: "details" })),
    el("div.pair", {}, field("Skill it needed (optional)", { name: "skill", value: s.skill, list: "skills" }), el("label.check", {}, el("input", { type: "checkbox", name: "stuck", checked: s.stuck }), "I got stuck on it")),
    el("button.main", {}, "Save")));
  return form;
}

/** Nothing is running: start an hour or a free timer. */
function start(s: State) {
  const last = s.known.details.find((d) => d.mode === "hour");
  const chores = s.known.details.filter((d) => d.mode === "free").slice(0, 5);
  const go = (mode: string) => {
    const v = values(form);
    void send({ do: "start", mode, depth: v.depth, project: v.project, detail: v.detail });
  };
  const form: HTMLFormElement = remembers("start", el<HTMLFormElement>("form", { id: "start", onsubmit: (e: Event) => { e.preventDefault(); go("hour"); } },
    el("p.kind", {}, "Nothing is running"),
    field("What are you doing?", { name: "detail", list: "details", placeholder: "writing article 1", required: true, maxlength: 200 }),
    field("For which project?", { name: "project", list: "projects", placeholder: "none", maxlength: 60 }),
    choice("depth", [["deep", "Deep"], ["shallow", "Shallow"]], last?.depth ?? "deep"),
    el("div.buttons", {}, el("button.main", {}, `Start ${s.settings.workFor} minutes`), el("button", { type: "button", onclick: () => form.reportValidity() && go("free") }, "Free timer")),
    last && el("button.again", { type: "button", onclick: () => send({ do: "start", mode: "hour", depth: last.depth, project: last.project, detail: last.detail }) },
      el("b", {}, `Again: ${nameOf(last)}`), last.note && el("span", {}, last.note)),
    chores.length > 0 && el("div.chores", {}, ...chores.map((c) => el("button", { type: "button", onclick: () => send({ do: "start", mode: "free", depth: c.depth, project: c.project, detail: c.detail }) }, c.detail))),
  ));
  return form;
}

export function focusStart() {
  document.querySelector<HTMLInputElement>("#start input[name=detail]")?.focus();
}

// ---- The day ---------------------------------------------------------------------------------

function list(title: string, shifts: Shift[], state: State) {
  if (!shifts.length && title !== "Today") return [];
  const sum = (depth: string) => shifts.filter((s) => s.depth === depth).reduce((t, s) => t + s.worked, 0);
  return [
    el("h2", {}, title, el("small", {}, shifts.length ? `${long(sum("deep"))} deep, ${long(sum("shallow"))} shallow` : ""),
      title === "Today" && el("button.quiet", { onclick: addTime }, "Add time")),
    el("ul", {}, ...shifts.map((s) => el(`li.${s.depth}`, {}, el("button", { onclick: () => edit(s) },
      el("span.when", {}, `${hhmm(s.started)}, ${s.running ? "running" : long(s.worked)}`), el("span", {}, nameOf(s)),
      isTyped(noteName(s)) && s.id !== state.rest?.session.id ? el("span.soon", {}, "Your note isn't saved yet") : s.note ? el("span.said", {}, s.note) : s.mode === "hour" && s.ended ? el("span.said", {}, "Add a note") : null)))),
  ];
}

function edit(s: Shift) {
  let sure = false;
  openDialog(
    el("h2", {}, nameOf(s)),
    el("p", {}, s.spans.map((x) => `${hhmm(x.from)} to ${x.to ? hhmm(x.to) : "now"}`).join(", ") + `. ${long(s.worked)} of ${s.depth} work.`),
    noteForm(s),
    s.ended === null && stopEarlier(s),
    el("button.quiet", { onclick: (e: Event) => {
      if (sure) { void send({ do: "remove", session: s.id }); closeDialog(); }
      sure = true;
      (e.target as HTMLElement).textContent = "Really? Its time won't count.";
    } }, "This was a mistake: take it out"),
  );
}

/** "I stopped at 14:10" */
function stopEarlier(s: Shift) {
  const local = (ms: number) => new Date(ms - new Date(ms).getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
  const form = el<HTMLFormElement>("form.line", { onsubmit: async (e: Event) => {
    e.preventDefault();
    if (await send({ do: "stop", session: s.id, at: new Date(values(form).at!).getTime() })) closeDialog();
  } }, field("It really ended at", { name: "at", type: "datetime-local", min: local(s.started + 60_000), value: local(Date.now()), required: true }), el("button", {}, "End it there"));
  return form;
}

/** From the "did you forget?" notification. */
export function fixSession(id: string, s: State) {
  const shift = [s.running, ...s.paused].find((x) => x?.id === id);
  if (shift) edit(shift);
}

function addTime() {
  const today = new Date(Date.now() - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
  const form = el<HTMLFormElement>("form", { onsubmit: async (e: Event) => {
    e.preventDefault();
    const v = values(form);
    const time = (clock: string) => new Date(`${v.day}T${clock}`).getTime();
    let to = time(v.to!);
    if (to <= time(v.from!)) to += 86_400_000; // past midnight
    if (await send({ do: "add time", depth: v.depth, project: v.project, detail: v.detail, from: time(v.from!), to })) closeDialog();
  } },
    el("h2", {}, "Work done without the timer"),
    field("What did you do?", { name: "detail", list: "details", required: true }), field("For which project?", { name: "project", list: "projects" }),
    el("div.pair", {}, field("Day", { name: "day", type: "date", value: today, max: today, required: true }), field("From", { name: "from", type: "time", required: true }), field("To", { name: "to", type: "time", required: true })),
    choice("depth", [["deep", "Deep"], ["shallow", "Shallow"]], "shallow"), el("button.main", {}, "Add it"));
  openDialog(form);
}
