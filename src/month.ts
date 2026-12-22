// month.ts: the numbers of one month, worked out from the sessions. The Month page draws them
// and report.ts writes them down, so both always say the same.
import { dayOf, daysOf, monthOf, overlap, together, total, weekOf, type Stretch } from "./days";
import type { Settings } from "./settings";
import { worked } from "./timeline";
import type { Event, Session, Task } from "./types";

/** One deep session on the tally: a full stroke is a whole hour, a shorter one is part of it. */
export interface Stroke {
  session: string;
  day: string;
  /** How much of an hour's work it holds: 1 is all 55 minutes. */
  part: number;
  project: string;
  detail: string;
  note: string;
  /** The card it finished, if it finished one. That stroke gets a circle. */
  finished: string;
}

export interface Share {
  name: string;
  deep: number;
  shallow: number;
  times: number;
  days: number;
}

export interface Month {
  month: string;
  deep: number;
  shallow: number;
  /** Days with any deep work, and days with any work at all. */
  deepDays: number;
  days: { day: string; deep: number; shallow: number }[];
  weeks: { week: string; strokes: Stroke[] }[];
  /** Hours started, and how many reached their full 55 minutes. */
  hours: { started: number; full: number };
  projects: (Share & { details: Share[] })[];
  /** Deep and shallow time in each hour of the day, 0 to 23. */
  clock: { deep: number; shallow: number }[];
  pauses: { count: number; perDeepHour: number; typical: number };
  eyes: { rang: number; rested: number };
  /** Time at the computer, and how much of it had a timer running. */
  computer: { here: number; tracked: number };
  skills: { name: string; time: number; times: number; stuck: number; projects: string[] }[];
  finished: { title: string; day: string; depth: string; project: string }[];
  unwritten: number;
}

/** "Writing  Article 1" and "writing article 1" are the same tag. */
export const same = (tag: string) => tag.trim().replace(/\s+/g, " ").toLowerCase();

const median = (values: number[]) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted.length ? (sorted[(sorted.length - 1) >> 1]! + sorted[sorted.length >> 1]!) / 2 : 0;
};

const spansOf = (session: Session, now: number): Stretch[] => session.spans.map((s) => [s.from, Math.max(s.from, s.to ?? now)]);

/** The deep sessions as strokes, oldest first, with a circle on the one that finished each card. */
export function strokes(sessions: Session[], tasks: Task[], settings: Settings, now: number): Stroke[] {
  const deep = sessions.filter((s) => s.depth === "deep" && worked(s.spans, now) >= 60_000);
  const circle = new Map<string, string>();
  for (const task of tasks) {
    if (!task.done) continue;
    // The last deep session on that card is the one that finished it.
    const last = deep.filter((s) => s.task === task.id).at(-1);
    if (last) circle.set(last.id, task.title);
  }
  return deep.map((s) => ({
    session: s.id,
    day: dayOf(s.started, s.zone, settings.dayStartsAt),
    part: Math.min(1, worked(s.spans, now) / (settings.workFor * 60_000)),
    project: s.project, detail: s.detail, note: s.note,
    finished: circle.get(s.id) ?? "",
  }));
}

export function monthOfNumbers(month: string, all: Session[], events: Event[], tasks: Task[], settings: Settings, now: number): Month {
  const day = (ms: number, zone: number) => dayOf(ms, zone, settings.dayStartsAt);
  const inMonth = (ms: number, zone: number) => monthOf(day(ms, zone)) === month;
  const sessions = all.filter((s) => inMonth(s.started, s.zone) && worked(s.spans, now) >= 60_000); // under a minute was a slip
  const time = (s: Session) => worked(s.spans, now);
  const sum = (list: Session[]) => list.reduce((t, s) => t + time(s), 0);
  const deep = sessions.filter((s) => s.depth === "deep");

  const share = (name: string, list: Session[]): Share => ({
    name,
    deep: sum(list.filter((s) => s.depth === "deep")),
    shallow: sum(list.filter((s) => s.depth === "shallow")),
    times: list.length,
    days: new Set(list.map((s) => day(s.started, s.zone))).size,
  });
  /** Groups by a tag, whatever its spelling, and calls it what it was called last. */
  const by = (list: Session[], tag: (s: Session) => string, none: string) => {
    const groups = new Map<string, Session[]>();
    for (const s of list) groups.set(same(tag(s)), [...(groups.get(same(tag(s))) ?? []), s]);
    return [...groups.values()]
      .map((group) => ({ name: tag(group.at(-1)!).trim() || none, group }))
      .sort((a, b) => sum(b.group) - sum(a.group));
  };

  const clock = Array.from({ length: 24 }, () => ({ deep: 0, shallow: 0 }));
  for (const s of sessions) {
    for (const [from, to] of spansOf(s, now)) {
      for (let t = from; t < to; ) {
        const local = t + s.zone * 60_000;
        const next = Math.min(to, t + 3_600_000 - (local % 3_600_000));
        clock[new Date(local).getUTCHours()]![s.depth] += next - t;
        t = next;
      }
    }
  }

  const gaps = sessions.flatMap((s) => s.spans.slice(1).map((span, i) => span.from - (s.spans[i]!.to ?? span.from))).filter((gap) => gap > 0);
  const eyes = events.filter((e) => e.kind === "eyes" && inMonth(e.at, e.zone));
  const here = together(events.flatMap((e) => (e.kind === "here" && inMonth(e.from, e.zone) ? [[e.from, e.to] as Stretch] : [])));

  const weeks = new Map<string, Stroke[]>();
  for (const d of daysOf(month)) weeks.set(weekOf(d), []);
  for (const stroke of strokes(sessions, tasks, settings, now)) weeks.get(weekOf(stroke.day))?.push(stroke);

  const done = tasks.filter((t) => t.done && monthOf(t.done.slice(0, 10)) === month);
  return {
    month,
    deep: sum(deep),
    shallow: sum(sessions) - sum(deep),
    deepDays: new Set(deep.map((s) => day(s.started, s.zone))).size,
    days: daysOf(month).map((d) => {
      const { deep, shallow } = share(d, sessions.filter((s) => day(s.started, s.zone) === d));
      return { day: d, deep, shallow };
    }),
    weeks: [...weeks].map(([week, list]) => ({ week, strokes: list })),
    hours: { started: sessions.filter((s) => s.mode === "hour").length, full: sessions.filter((s) => s.how === "goal").length },
    projects: by(sessions, (s) => s.project, "No project").map(({ name, group }) => ({
      ...share(name, group),
      details: by(group, (s) => s.detail, "No detail").map((d) => share(d.name, d.group)),
    })),
    clock,
    pauses: {
      count: deep.reduce((n, s) => n + s.pauses, 0),
      perDeepHour: sum(deep) ? deep.reduce((n, s) => n + s.pauses, 0) / (sum(deep) / 3_600_000) : 0,
      typical: median(gaps),
    },
    eyes: { rang: eyes.length, rested: eyes.filter((e) => e.kind === "eyes" && e.rested).length },
    computer: { here: total(here), tracked: total(overlap(here, sessions.flatMap((s) => spansOf(s, now)))) },
    skills: by(sessions.filter((s) => s.skill), (s) => s.skill, "")
      .map(({ name, group }) => ({
        name, time: sum(group), times: group.length, stuck: group.filter((s) => s.stuck).length,
        projects: by(group.filter((s) => s.project), (s) => s.project, "").map((p) => p.name),
      }))
      // Most worth learning first: what stopped you most often, then what serves the most projects.
      .sort((a, b) => b.stuck - a.stuck || b.projects.length - a.projects.length || b.time - a.time),
    finished: done.map((t) => ({ title: t.title, day: t.done!.slice(0, 10), depth: t.depth ?? "", project: t.project })).sort((a, b) => (a.day < b.day ? -1 : 1)),
    unwritten: sessions.filter((s) => s.mode === "hour" && s.ended !== null && !s.note).length,
  };
}
