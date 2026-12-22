// When it rings, and when it doesn't. Each test plays minutes or days, one second at a time.
import { describe, expect, test } from "bun:test";
import { Alarms, type Alarm } from "../src/alarms";
import { DEFAULTS } from "../src/settings";
import { MINUTE, sessionsFrom } from "../src/timeline";
import type { Event } from "../src/types";
import { randomFrom } from "./random";

const T0 = Date.UTC(2027, 0, 11, 15, 0, 0);
const min = (n: number) => T0 + n * MINUTE;

const start = (minute: number, id: string, mode: "hour" | "free" = "hour", device = "desktop"): Event =>
  ({ at: min(minute), zone: 0, device, kind: "start", session: id, mode, depth: mode === "hour" ? "deep" : "shallow", project: "Alpha", detail: "x", card: "", goal: mode === "hour" ? 55 * MINUTE : 0 });
const act = (minute: number, kind: "pause" | "resume" | "stop", session: string): Event => ({ at: min(minute), zone: 0, device: "desktop", kind, session });

interface Day {
  minutes: number;
  events?: Event[];
  /** When nobody touches the keyboard: pairs of minutes. */
  still?: [number, number][];
  /** When the computer sleeps, so no tick comes: pairs of minutes. */
  asleep?: [number, number][];
  device?: string;
  before?: (alarms: Alarms) => void;
  onAlarm?: (alarm: Alarm, alarms: Alarms, now: number) => void;
}

/** Plays a day and returns what rang: "20 look away", "20.3 look back (rested)"... */
function play({ minutes, events = [], still = [], asleep = [], device = "desktop", before, onAlarm }: Day) {
  const alarms = new Alarms(device, DEFAULTS);
  before?.(alarms);
  const rang: string[] = [];
  for (let t = T0; t <= min(minutes); t += 1000) {
    const m = (t - T0) / MINUTE;
    if (asleep.some(([a, b]) => m > a && m < b)) continue;
    const quiet = still.find(([a, b]) => m >= a && m < b);
    // Like swayidle: it only reports stillness after 15 seconds of it.
    const idleSince = quiet && t - min(quiet[0]) >= 15_000 ? min(quiet[0]) : null;
    const known = events.filter((e) => e.at <= t);
    for (const alarm of alarms.tick({ now: t, idleSince, sessions: sessionsFrom(known, t) })) {
      onAlarm?.(alarm, alarms, t);
      const extra = alarm.kind === "look back" ? (alarm.rested ? " (rested)" : " (not rested)")
        : alarm.kind === "was here" || alarm.kind === "slept" ? ` ${(alarm.from - T0) / MINUTE}-${(alarm.to - T0) / MINUTE}` : "";
      rang.push(`${Math.round(m * 10) / 10} ${alarm.kind}${extra}`);
    }
  }
  return rang;
}
const only = (rang: string[], ...kinds: string[]) => rang.filter((r) => kinds.some((k) => r.includes(k)));

describe("the eye alarm", () => {
  test("rings every 20 minutes at the screen, timer or no timer", () => {
    const rang = only(play({ minutes: 62, before: (a) => a.dontAskFor(999, T0) }), "look away");
    expect(rang).toEqual(["20 look away", "40.3 look away", "60.7 look away"]);
  });

  test("says when to look back, and knows whether he stopped typing", () => {
    const rang = play({ minutes: 45, still: [[20.02, 20.4]], before: (a) => a.dontAskFor(999, T0) });
    expect(only(rang, "look")).toEqual(["20 look away", "20.3 look back (rested)", "40.3 look away", "40.7 look back (not rested)"]);
  });

  test("keeps counting through a few still minutes: he may be reading", () => {
    const rang = play({ minutes: 21, still: [[3, 7], [9, 13]], before: (a) => a.dontAskFor(999, T0) });
    expect(only(rang, "look away")).toEqual(["20 look away"]);
  });

  test("starts again after 5 minutes away, and doesn't ring in an empty room", () => {
    const rang = play({ minutes: 60, still: [[12, 35]], before: (a) => a.dontAskFor(999, T0) });
    expect(only(rang, "look away")).toEqual(["55 look away"]);
  });

  test("starts again after the computer slept", () => {
    const rang = play({ minutes: 40, asleep: [[5, 15]], before: (a) => a.dontAskFor(999, T0) });
    expect(only(rang, "look away")).toEqual(["35 look away"]);
  });

  test("never waits more than 20 minutes at the screen, except for the end of the hour", () => {
    // 300 days of coming and going at random: no stretch at the screen goes unrung for longer.
    const random = randomFrom(7);
    for (let day = 0; day < 40; day++) {
      const still: [number, number][] = [];
      for (let m = random(15); m < 180; m += 1 + random(30)) { const long = random(9); still.push([m, m + long]); m += long; }
      let last = T0;
      const away = (t: number) => still.some(([a, b]) => t >= min(a + DEFAULTS.awayAfter) && t < min(b));
      play({ minutes: 180, still, before: (a) => a.dontAskFor(999, T0), onAlarm: (alarm, _a, now) => { if (alarm.kind === "look away") { expect(now - last).toBeLessThanOrEqual(20 * MINUTE + 21_000 + 16_000); last = now; } if (alarm.kind === "was here") last = Infinity; } });
      expect(away(T0)).toBe(false);
    }
  });
});

test("the clock set back by hours, even in the middle of an alarm: the eye alarm goes on", () => {
  const alarms = new Alarms("desktop", DEFAULTS);
  alarms.dontAskFor(999, T0);
  const rang: string[] = [];
  let clock = T0;
  for (let s = 0; s <= 45 * 60; s++) {
    if (s === 20 * 60 + 5) clock -= 6 * 60 * MINUTE; // the first alarm is on the screen
    for (const alarm of alarms.tick({ now: clock, idleSince: null, sessions: [] })) rang.push(`${Math.round(s / 6) / 10} ${alarm.kind}`);
    clock += 1000;
  }
  expect(rang).toEqual(["20 look away", "20.4 look back", "40.4 look away", "40.7 look back"]);
});

describe("the hour", () => {
  test("a whole one: eyes at 20 and 40, done at 55, break over at 60, and nothing else", () => {
    const rang = play({ minutes: 61, events: [start(0, "a")] });
    expect(only(rang, "look away", "hour", "break", "working")).toEqual(["20 look away", "40.3 look away", "55 hour done", "60 break over"]);
  });

  test("its end is an eye alarm too: the look-back sound follows, and the 20 minutes start again", () => {
    const rang = play({ minutes: 76, events: [start(0, "a")], still: [[55.05, 55.6]], before: (a) => a.dontAskFor(999, T0) });
    expect(only(rang, "look", "hour").slice(4)).toEqual(["55 hour done", "55.3 look back (rested)", "75.3 look away", "75.7 look back (not rested)"]);
  });

  test("an eye alarm due just before the end waits for it: one interruption, not two", () => {
    // Started at minute 7, it ends at 62. The third eye alarm would ring at 60.7.
    const rang = play({ minutes: 63, events: [start(7, "a")], before: (a) => a.dontAskFor(999, T0) });
    expect(only(rang, "look away", "hour")).toEqual(["20 look away", "40.3 look away", "62 hour done"]);
  });

  test("if he starts another before the break is over, it doesn't ask again", () => {
    const rang = play({ minutes: 62, events: [start(0, "a"), start(58, "b")] });
    expect(only(rang, "break", "working")).toEqual([]);
  });

  test("an hour that ended while the computer was off isn't announced hours later", () => {
    const rang = play({ minutes: 240, events: [start(0, "a")], asleep: [[30, 200]] });
    expect(only(rang, "hour", "break")).toEqual([]);
    expect(only(rang, "slept")).toEqual(["200 slept 30-200"]);
  });

  test("another computer stays silent while nobody is at it", () => {
    const events = [start(0, "a", "hour", "desktop")];
    expect(only(play({ minutes: 61, events, device: "laptop", still: [[0, 61]] }), "hour", "break")).toEqual([]);
    // but the one where he started it rings even if he's reading on paper
    expect(only(play({ minutes: 61, events, device: "desktop", still: [[2, 61]] }), "hour", "break")).toEqual(["55 hour done"]);
  });
});

describe("are you working?", () => {
  test("asks after 10 minutes at the computer with no timer, then every half hour if ignored", () => {
    expect(only(play({ minutes: 95 }), "working")).toEqual(["10 are you working", "50 are you working", "90 are you working"]);
  });
  test("'no' buys an hour of silence", () => {
    const rang = play({ minutes: 85, onAlarm: (alarm, a, now) => { if (alarm.kind === "are you working") a.dontAskFor(DEFAULTS.notWorkingFor, now); } });
    expect(only(rang, "working")).toEqual(["10 are you working", "80 are you working"]);
  });
  test("a running timer, or an empty chair, isn't asked", () => {
    expect(only(play({ minutes: 50, events: [start(1, "a")] }), "working")).toEqual([]);
    expect(only(play({ minutes: 50, still: [[4, 50]] }), "working")).toEqual([]);
  });
  test("a paused hour is offered back", () => {
    let paused = "";
    play({ minutes: 25, events: [start(0, "a"), act(5, "pause", "a")], onAlarm: (alarm) => { if (alarm.kind === "are you working") paused = alarm.paused!.id; } });
    expect(paused).toBe("a");
  });
});

test("a free timer running for a day: asks once he's at the computer, not before", () => {
  const rang = play({ minutes: 26 * 60, events: [start(0, "f", "free")], still: [[1, 25 * 60]] });
  expect(only(rang, "forget")).toEqual(["1500 did you forget"]);
  expect(only(play({ minutes: 23 * 60, events: [start(0, "f", "free")] }), "forget")).toEqual([]);
});

test("quiet time: nothing rings, and it ends by itself", () => {
  const rang = play({ minutes: 100, before: (a) => (a.quietUntil = min(60)) });
  expect(only(rang, "look away")[0]).toBe("60 look away");
  expect(only(rang, "working")[0]).toBe("70 are you working");
});

test("the stretches at the computer are written down, up to the last key", () => {
  const rang = play({ minutes: 60, still: [[10, 30]], asleep: [[40, 50]], before: (a) => a.dontAskFor(999, T0) });
  expect(only(rang, "here", "slept")).toEqual(["15 was here 0-10", "50 was here 30-40", "50 slept 40-50"]);
});
