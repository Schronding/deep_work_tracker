// month.ts: the month's numbers next to the month before, and your review. The same numbers are in
// reports/ as text, so every chart here has its table there.
import type { Month as Numbers } from "../src/month";
import { heading } from "./calendar";
import { $, closeDialog, dayName, el, field, forget, isTyped, long, openDialog, remembers, send, toast, values } from "./dom";

const share = (e: Numbers["eyes"]) => (e.rang ? `${Math.round((100 * e.rested) / e.rang)}%` : "none yet");

export async function drawMonth(asked: string) {
  const month = /^\d{4}-\d\d$/.test(asked) ? asked : new Date(Date.now() - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 7);
  const { now: m, before, review } = (await (await fetch(`/api/month?m=${month}`)).json()) as { now: Numbers; before: Numbers; review: string };
  const tile = (name: string, value: string | number, last: string | number) => el("div.tile", {}, el("span", {}, name), el("b", {}, value), el("small", {}, `${last} the month before`));

  $("month").replaceChildren(heading("month", month),
    el("div.tiles", {}, tile("Deep work", long(m.deep), long(before.deep)), tile("Days with deep work", m.deepDays, before.deepDays), tile("Cards finished", m.finished.length, before.finished.length), tile("Eye alarms with a rest", share(m.eyes), share(before.eyes))),
    m.deep + m.shallow === 0 ? el("p.hint", {}, "Nothing is recorded in this month.") : el("div.charts", {}, tally(m), days(m), projects(m), skills(m)),
    reviewForm(month, review));
}

/** A stroke for each deep hour, like marks on paper, five to a bundle. A circle finished a card. */
function tally(m: Numbers) {
  return el("figure.tally", {}, el("figcaption", {}, "Deep hours, week by week", el("small", {}, "A short stroke is a part of an hour. A ringed one finished a card.")),
    ...m.weeks.map((w) => el("div.week", {}, el("span", {}, dayName(w.week, { day: "numeric", month: "short" })),
      el("div.strokes", { role: "img", "aria-label": `${w.strokes.length} deep hours` }, ...w.strokes.map((s) =>
        el(`i${s.finished ? ".finished" : ""}`, { style: `--part:${s.part}`, title: [dayName(s.day, { weekday: "long", day: "numeric" }), [s.project, s.detail].filter(Boolean).join(": "), s.note, s.finished && `Finished: ${s.finished}`].filter(Boolean).join("\n") }))),
      el("b", {}, w.strokes.length || ""))));
}

function days(m: Numbers) {
  const most = Math.max(3_600_000, ...m.days.map((d) => d.deep + d.shallow));
  const bar = (kind: string, ms: number) => ms > 0 && el(`i.${kind}`, { style: `height:${(100 * ms) / most}%` });
  return el("figure.bars", {}, el("figcaption", {}, "Day by day", el("small", {}, el("i.key.deep"), "deep ", el("i.key.shallow"), `shallow. The tallest day has ${long(most)}.`)),
    el("div.plot", {}, ...m.days.map((d) => el("div", { title: `${dayName(d.day, { weekday: "long", day: "numeric" })}\n${long(d.deep)} deep\n${long(d.shallow)} shallow` }, bar("shallow", d.shallow), bar("deep", d.deep), el("span", {}, Number(d.day.slice(8)) % 5 === 0 ? String(Number(d.day.slice(8))) : "")))));
}

function projects(m: Numbers) {
  const most = Math.max(1, ...m.projects.map((p) => p.deep + p.shallow));
  return el("figure", {}, el("figcaption", {}, "Where the time went", el("small", {}, "Open one to see what you were doing.")),
    ...m.projects.map((p) => el("details.share", {},
      el("summary", {}, el("span", {}, p.name), el("div.track", {}, el("i.deep", { style: `width:${(100 * p.deep) / most}%` }), el("i.shallow", { style: `width:${(100 * p.shallow) / most}%` })), el("b", {}, long(p.deep + p.shallow))),
      el("table", {}, el("tr", {}, ...["Doing", "Deep", "Shallow", "Times"].map((h) => el("th", {}, h))), ...p.details.map((d) => el("tr", {},
        el("td", {}, d.name === "No detail" ? d.name : el("button.quiet", { title: "Rename, or make it one with another", onclick: () => rename("detail", d.name) }, d.name)), el("td", {}, long(d.deep)), el("td", {}, long(d.shallow)), el("td", {}, d.times)))))));
}

function skills(m: Numbers) {
  return el("figure", {}, el("figcaption", {}, "Skills worth learning", el("small", {}, "First, what stopped you on most days. Then, what serves the most projects.")),
    m.skills.length ? el("table", {}, el("tr", {}, ...["Skill", "Days stuck", "Serves", "Time"].map((h) => el("th", {}, h))), ...m.skills.map((s) => el("tr", {},
      el("td", {}, el("button.quiet", { onclick: () => rename("skill", s.name) }, s.name)), el("td", {}, s.stuck), el("td", {}, s.projects.join(", ")), el("td", {}, long(s.time)))))
      : el("p.hint", {}, "When you write what you did, name the skill it needed. The month then shows which one is worth learning."));
}

function rename(what: string, from: string) {
  const form = el<HTMLFormElement>("form", { onsubmit: async (e: Event) => { e.preventDefault(); if (await send({ do: "rename", what, from, to: values(form).to })) { closeDialog(); dispatchEvent(new HashChangeEvent("hashchange")); } } },
    el("h2", {}, from), field("New name. With the name of another one, the two become one.", { name: "to", value: from, list: `${what}s`, required: true }), el("button.main", {}, "Rename"));
  openDialog(form);
}

const startedFrom = new Map<string, string>(); // the text of the file when you began to change it

function reviewForm(month: string, text: string) {
  const name = `review ${month}`;
  if (!isTyped(name)) startedFrom.set(month, text);
  const area = el<HTMLTextAreaElement>("textarea", { name: "text", value: text, rows: Math.max(14, text.split("\n").length + 2), "aria-label": "Your review" });
  return remembers(name, el<HTMLFormElement>("form.review", { onsubmit: async (e: Event) => {
    e.preventDefault();
    const text = area.value;
    const response = await fetch(`/api/review?m=${month}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text, before: startedFrom.get(month) }) });
    const answer = await response.json();
    if (response.ok) { startedFrom.set(month, text); forget(name); }
    toast(answer.said ?? answer.problem, !response.ok);
  } }, el("h2", {}, "Your review", el("small", {}, `It's kept in reviews/${month}.md, to read or continue in Obsidian.`)), area, el("button.main", {}, "Save the review")));
}
