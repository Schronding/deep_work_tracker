// calendar.ts: the month with its deadlines, and how much deep work each day had.
import { addDays, addMonths, daysOf, weekOf } from "../src/days";
import type { Month } from "../src/month";
import type { Card } from "../src/types";
import { openCard } from "./board";
import { $, closeDialog, dayName, el, field, long, openDialog, send, values } from "./dom";

const localToday = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 10);

export async function drawCalendar(asked: string) {
  const today = localToday();
  const month = /^\d{4}-\d\d$/.test(asked) ? asked : today.slice(0, 7);
  const { now, deadlines } = (await (await fetch(`/api/month?m=${month}`)).json()) as { now: Month; deadlines: Card[] };
  const all = daysOf(month);
  const days: string[] = [];
  for (let day = weekOf(all[0]!); day <= all.at(-1)! || days.length % 7; day = addDays(day, 1)) days.push(day);

  $("calendar").replaceChildren(heading("calendar", month),
    el("div.days", {}, ...["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => el("span.weekday", {}, d)), ...days.map((day) => {
      const worked = now.days.find((d) => d.day === day);
      return el(`div.day${day.startsWith(month) ? "" : ".outside"}${day === today ? ".today" : ""}`, {},
        el("button.number", { title: "Add a deadline", onclick: () => addDeadline(day) }, String(Number(day.slice(8)))),
        worked && worked.deep >= 60_000 && el("span.worked", {}, `${long(worked.deep)} deep`),
        ...deadlines.filter((c) => c.due === day).map((c) => el(`button.due${c.done ? ".finished" : day < today ? ".late" : ""}`, { title: c.project || undefined, onclick: () => openCard({ ...c, worked: 0, last: "" }) }, c.title)));
    })),
    el("p.hint", {}, "Click a day's number to add a deadline, or a deadline to change it. Each one is a card, so it's on the board too, or in Later."));
}

/** "< December 2026 >", for the calendar and the month. */
export const heading = (page: string, month: string) => el("div.heading", {},
  el("a", { href: `#${page}=${addMonths(month, -1)}`, "aria-label": "The month before" }, "‹"),
  el("h1", {}, dayName(`${month}-01`, { month: "long", year: "numeric" })),
  el("a", { href: `#${page}=${addMonths(month, 1)}`, "aria-label": "The month after" }, "›"));

function addDeadline(day: string) {
  const form = el<HTMLFormElement>("form", { onsubmit: async (e: Event) => {
    e.preventDefault();
    const v = values(form);
    // More than two weeks away it waits in Later, off the board.
    const far = Date.parse(day) - Date.parse(localToday()) > 14 * 86_400_000;
    if (await send({ do: "card", title: v.title, project: v.project, due: day, column: far ? "later" : "inbox" })) closeDialog();
  } }, el("h2", {}, `By ${dayName(day, { weekday: "long", day: "numeric", month: "long" })}`),
    field("What has to be ready?", { name: "title", required: true, maxlength: 200 }), field("Project", { name: "project", list: "projects" }), el("button.main", {}, "Add"));
  openDialog(form);
}
