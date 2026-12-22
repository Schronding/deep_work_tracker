// month.ts: the numbers of one month, worked out from the sessions. The Month page draws them
// and report.ts writes them down, so both always say the same.
import { same } from "./cards";
import { dayOf, daysOf, monthOf, overlap, together, total, weekOf, type Stretch } from "./days";
import type { Settings } from "./settings";
import { MINUTE, worked } from "./timeline";
import type { Card, Event, Session } from "./types";

/** One deep session on the tally: a full stroke is a whole hour, a shorter one is part of it. */
export interface Stroke {
  session: string;
  day: string;
  /** How much of its hour it holds: 1 is all 55 minutes. */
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
  /** The part of both that came from free timers: cooking, cleaning, and what was added by hand. */
  free: number;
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
  /** `stuck` counts days, so one bad afternoon doesn't make a skill look urgent. */
  skills: { name: string; time: number; times: number; stuck: number; projects: string[] }[];
  finished: { title: string; day: string; depth: string; project: string }[];
  unwritten: number;
}

const median = (values: number[]) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted.length ? (sorted[(sorted.length - 1) >> 1]! + sorted[sorted.length >> 1]!) / 2 : 0;
};

const spansOf = (session: Session, now: number): Stretch[] => session.spans.map((s) => [s.from, Math.max(s.from, s.to ?? now)]);

/**
 * The deep sessions as strokes, oldest first, with a circle on the one that finished each card.
 * An hour is one stroke. Deep work in a free timer gets a stroke for every 55 minutes.
 */
export function strokes(sessions: Session[], cards: Card[], settings: Settings, now: number): Stroke[] {
  const deep = sessions.filter((s) => s.depth === "deep" && worked(s.spans, now) >= MINUTE);
  const finished = new Map<string, string>();
  for (const card of cards) {
    // The last deep session on a card, before it was finished, is the one that finished it.
    const last = card.done && deep.filter((s) => s.card === card.id && s.started <= card.done!.at).at(-1);
    if (last) finished.set(last.id, card.title);
  }
  return deep.flatMap((s) => {
    const whole = s.goal || settings.workFor * MINUTE;
    const parts: number[] = [];
    for (let left = worked(s.spans, now); left >= MINUTE; left -= whole) parts.push(Math.min(1, left / whole));
    return parts.map((part, i) => ({
      session: s.id, day: dayOf(s.started, s.zone, settings.dayStartsAt), part,
      project: s.project, detail: s.detail, note: s.note,
      finished: i === parts.length - 1 ? (finished.get(s.id) ?? "") : "",
    }));
  });
}

export function monthOfNumbers(month: string, all: Session[], events: Event[], cards: Card[], settings: Settings, now: number): Month {
  const day = (ms: number, zone: number) => dayOf(ms, zone, settings.dayStartsAt);
  const inMonth = (ms: number, zone: number) => monthOf(day(ms, zone)) === month;
  const sessions = all.filter((s) => inMonth(s.started, s.zone) && worked(s.spans, now) >= MINUTE); // under a minute was a slip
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
  for (const stroke of strokes(sessions, cards, settings, now)) weeks.get(weekOf(stroke.day))?.push(stroke);

  const done = cards.filter((c) => c.done && inMonth(c.done.at, c.done.zone)).sort((a, b) => a.done!.at - b.done!.at);
  return {
    month,
    deep: sum(deep),
    shallow: sum(sessions) - sum(deep),
    free: sum(sessions.filter((s) => s.mode === "free")),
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
        name, time: sum(group), times: group.length,
        stuck: new Set(group.filter((s) => s.stuck).map((s) => day(s.started, s.zone))).size,
        projects: by(group.filter((s) => s.project), (s) => s.project, "").map((p) => p.name),
      }))
      // Most worth learning first: what stopped you on most days, then what serves the most projects.
      .sort((a, b) => b.stuck - a.stuck || b.projects.length - a.projects.length || b.time - a.time),
    finished: done.map((c) => ({ title: c.title, day: day(c.done!.at, c.done!.zone), depth: c.done!.from === "deep" ? "deep" : "shallow", project: c.project })),
    unwritten: sessions.filter((s) => s.mode === "hour" && s.ended !== null && !s.note).length,
  };
}
