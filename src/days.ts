// days.ts: which day, week and month something belongs to. Days are text: "2026-12-22".

const DAY = 86_400_000;

/** The day a moment belongs to. Work at 1 in the morning belongs to the day before. */
export function dayOf(ms: number, zone: number, dayStartsAt: number): string {
  return new Date(ms + zone * 60_000 - dayStartsAt * 3_600_000).toISOString().slice(0, 10);
}

export function addDays(day: string, days: number): string {
  return new Date(Date.parse(day) + days * DAY).toISOString().slice(0, 10);
}

export const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / DAY);

/** The Monday of that day's week. */
export function weekOf(day: string): string {
  const weekday = (new Date(day).getUTCDay() + 6) % 7; // Monday is 0
  return addDays(day, -weekday);
}

export const monthOf = (day: string) => day.slice(0, 7);

export function addMonths(month: string, months: number): string {
  const [year, number] = month.split("-").map(Number) as [number, number];
  return new Date(Date.UTC(year, number - 1 + months, 1)).toISOString().slice(0, 7);
}

/** Every day of the month, first to last. */
export function daysOf(month: string): string[] {
  const days: string[] = [];
  for (let day = `${month}-01`; day.startsWith(month); day = addDays(day, 1)) days.push(day);
  return days;
}

// ---- Stretches of time ---------------------------------------------------------------------

export type Stretch = [from: number, to: number];

/** The same time covered, without overlaps, in order. */
export function together(stretches: Stretch[]): Stretch[] {
  const out: Stretch[] = [];
  for (const [from, to] of [...stretches].filter(([a, b]) => b > a).sort((a, b) => a[0] - b[0])) {
    const last = out.at(-1);
    if (last && from <= last[1]) last[1] = Math.max(last[1], to);
    else out.push([from, to]);
  }
  return out;
}

/** The time covered by both. */
export function overlap(a: Stretch[], b: Stretch[]): Stretch[] {
  const out: Stretch[] = [];
  const [x, y] = [together(a), together(b)];
  for (let i = 0, j = 0; i < x.length && j < y.length; ) {
    const from = Math.max(x[i]![0], y[j]![0]);
    const to = Math.min(x[i]![1], y[j]![1]);
    if (to > from) out.push([from, to]);
    if (x[i]![1] < y[j]![1]) i++;
    else j++;
  }
  return out;
}

export const total = (stretches: Stretch[]) => together(stretches).reduce((sum, [from, to]) => sum + to - from, 0);
