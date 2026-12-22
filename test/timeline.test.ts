// The merge: events from any device, in any order, become the same sessions.
import { describe, expect, test } from "bun:test";
import { HOUR, MINUTE, openNow, sessionsFrom, worked } from "../src/timeline";
import type { Event, Session } from "../src/types";
import { randomFrom } from "./random";

const T0 = Date.UTC(2027, 0, 11, 15, 0, 0);
const min = (n: number) => T0 + n * MINUTE;

type Extra = Record<string, unknown>;
const ev = (minute: number, kind: string, session: string, extra: Extra = {}, device = "desktop") =>
  ({ at: min(minute), zone: 0, device, kind, session, ...extra }) as unknown as Event;
const hour = (minute: number, id: string, device = "desktop", goal = 55) =>
  ev(minute, "start", id, { mode: "hour", depth: "deep", project: "Alpha", detail: "writing", task: "t1", goal: goal * MINUTE }, device);
const free = (minute: number, id: string, device = "desktop") =>
  ev(minute, "start", id, { mode: "free", depth: "shallow", project: "Life", detail: "dishes", card: "", goal: 0 }, device);

const at = (minute: number, ...events: Event[]) => {
  const sessions = sessionsFrom(events, min(minute));
  return Object.fromEntries(sessions.map((s) => [s.id, { ...s, minutes: worked(s.spans, min(minute)) / MINUTE }])) as Record<string, Session & { minutes: number }>;
};

describe("one device", () => {
  test("an hour counts while it runs", () => {
    const { a } = at(20, hour(0, "a"));
    expect(a!.minutes).toBe(20);
    expect(a!.ended).toBeNull();
  });

  test("pauses don't count, and the hour still gets its full 55 minutes of work", () => {
    const events = [hour(0, "a"), ev(10, "pause", "a"), ev(25, "resume", "a")];
    expect(at(69, ...events).a!.minutes).toBe(54);
    const done = at(200, ...events).a!;
    expect(done.minutes).toBe(55);
    expect(done.ended).toBe(min(70));
    expect(done.how).toBe("goal");
    expect(done.pauses).toBe(1);
  });

  test("a forgotten hour never counts more than 55 minutes", () => {
    expect(at(3 * 24 * 60, hour(0, "a")).a!.minutes).toBe(55);
  });

  test("'5 more minutes' extends it; pressed late, the time in between was work too", () => {
    expect(at(120, hour(0, "a"), ev(55, "more", "a", { minutes: 5 })).a!.minutes).toBe(60);
    expect(at(120, hour(0, "a"), ev(58, "more", "a", { minutes: 5 })).a!.minutes).toBe(63);
    expect(at(120, hour(0, "a"), ev(30, "more", "a", { minutes: 5 })).a!.minutes).toBe(60);
  });

  test("'5 more' does nothing once something else has run since the hour ended", () => {
    const s = at(120, hour(0, "a"), free(56, "f"), ev(60, "stop", "f"), ev(62, "more", "a", { minutes: 5 }));
    expect(s.a!.minutes).toBe(55);
    expect(s.f!.minutes).toBe(4);
  });

  test("a free timer runs until it's stopped, even for days", () => {
    expect(at(26 * 60, free(0, "f")).f!.minutes).toBe(26 * 60);
    expect(at(26 * 60, free(0, "f"), ev(30, "stop", "f")).f!.minutes).toBe(30);
  });

  test("'I stopped at 14:10', said a day later, counts until 14:10", () => {
    const later = ev(40, "stop", "f"); // written later, but its time is minute 40
    expect(at(25 * 60, free(0, "f"), later).f!.minutes).toBe(40);
  });

  test("a free timer pauses the hour; a new hour ends the old one", () => {
    const s = at(60, hour(0, "a"), free(20, "f"), ev(35, "stop", "f"), ev(36, "resume", "a"));
    expect(s.a!.minutes).toBe(44);
    expect(s.f!.minutes).toBe(15);
    // resuming the hour without stopping the free timer first pauses the free timer
    const r = at(60, hour(0, "a"), free(20, "f"), ev(35, "resume", "a"));
    expect(r.a!.minutes).toBe(45);
    expect(r.f!.minutes).toBe(15);
    const t = at(60, hour(0, "a"), ev(10, "pause", "a"), hour(30, "b"));
    expect(t.a!.how).toBe("replaced");
    expect(t.a!.minutes).toBe(10);
    expect(t.b!.minutes).toBe(30);
  });

  test("time away can be taken out, during the hour or after it", () => {
    const away = { from: min(10), to: min(22) };
    const during = [hour(0, "a"), ev(30, "away", "a", away)];
    expect(at(30, ...during).a!.minutes).toBe(18);
    expect(at(200, ...during).a!.minutes).toBe(55);
    expect(at(200, hour(0, "a"), ev(56, "away", "a", away)).a!.minutes).toBe(43);
    // away right up to now: the timer goes on from here
    const back = [hour(0, "a"), ev(30, "away", "a", { from: min(20), to: min(30) })];
    expect(at(35, ...back).a!.minutes).toBe(25);
  });

  test("a mistake can be removed", () => {
    expect(at(60, hour(0, "a"), ev(1, "void", "a")).a).toBeUndefined();
  });

  test("a session left paused is over after three hours, at the moment it was paused", () => {
    const events = [hour(0, "a"), ev(10, "pause", "a")];
    expect(at(60, ...events).a!.ended).toBeNull();
    const old = at(10 + 3 * 60 + 1, ...events).a!;
    expect(old.ended).toBe(min(10));
    expect(old.how).toBe("left paused");
    // but if he does come back to it, that's what counts
    expect(at(5 * 60 + 5, ...events, ev(5 * 60, "resume", "a")).a!.minutes).toBe(15);
  });

  test("the last note wins, field by field", () => {
    const { a } = at(60, hour(0, "a"), ev(56, "note", "a", { text: "outline" }), ev(58, "note", "a", { detail: "outlining" }));
    expect(a!.note).toBe("outline");
    expect(a!.detail).toBe("outlining");
  });

  test("events that make no sense change nothing", () => {
    const s = at(60, ev(0, "pause", "ghost"), hour(1, "a"), ev(5, "stop", "a"), ev(6, "resume", "a"), ev(7, "pause", "a"), hour(1, "a"));
    expect(Object.keys(s)).toEqual(["a"]);
    expect(s.a!.minutes).toBe(4);
  });
});

test("stopping an hour that already ended doesn't move its end", () => {
  const { a } = at(120, hour(0, "a"), ev(70, "stop", "a"));
  expect(a!.ended).toBe(min(55));
  expect(a!.how).toBe("goal");
});

test("the same start sent twice doesn't restart the session", () => {
  const { a } = at(60, hour(0, "a", "phone"), ev(20, "pause", "a"), hour(25, "a", "phone"));
  expect(a!.started).toBe(min(0));
  expect(a!.minutes).toBe(20);
});

describe("two devices that were offline together", () => {
  test("no minute is counted twice", () => {
    // The desktop's hour kept running while a free timer ran on the phone.
    const s = at(120, hour(0, "a", "desktop"), free(20, "f", "phone"), ev(50, "stop", "f", {}, "phone"));
    expect(s.a!.minutes).toBe(20);
    expect(s.f!.minutes).toBe(30);
  });

  test("a pause on one device pauses what another one started", () => {
    const { a } = at(60, hour(0, "a", "desktop"), ev(12, "pause", "a", {}, "phone"));
    expect(a!.minutes).toBe(12);
  });

  test("the order in which the logs arrive changes nothing", () => {
    // 400 random histories, each shuffled: the same sessions, and never more time than has passed.
    const random = randomFrom(42);
    for (let round = 0; round < 400; round++) {
      const events: Event[] = [];
      const ids: string[] = [];
      for (let i = 0; i < 40; i++) {
        const device = ["desktop", "laptop", "phone"][random(3)]!;
        const minute = random(600);
        if (ids.length < 3 || random(4) === 0) {
          const id = `s${ids.length}`;
          ids.push(id);
          // Short goals, so that many hours end and get "5 more" in the middle of other things.
          events.push(random(2) ? hour(minute, id, device, 5 + random(40)) : free(minute, id, device));
        } else {
          const id = ids[random(ids.length)]!;
          const kind = ["pause", "resume", "stop", "more", "more", "note", "away"][random(7)]!;
          const from = random(600);
          events.push(ev(minute, kind, id, { minutes: 5, text: `n${i}`, from: min(from), to: min(from + random(40)) }, device));
        }
      }
      // Two events of one device at the same instant keep their written order, so shuffle by device.
      const byDevice = new Map<string, Event[]>();
      for (const e of events) byDevice.set(e.device, [...(byDevice.get(e.device) ?? []), e]);
      const one = sessionsFrom([...byDevice.values()].flat(), min(700));
      const two = sessionsFrom([...byDevice.values()].reverse().flat(), min(700));
      expect(two).toEqual(one);
      expect(worked(one.flatMap((s) => s.spans), min(700))).toBeLessThanOrEqual(700 * MINUTE);
      const spans = one.flatMap((s) => s.spans.map((p) => [p.from, p.to ?? min(700)] as const)).filter(([f, t]) => t > f).sort((a, b) => a[0] - b[0]);
      for (let i = 1; i < spans.length; i++) expect(spans[i]![0]).toBeGreaterThanOrEqual(spans[i - 1]![1]);
      expect(openNow(one).running === null || openNow(one).running!.ended === null).toBe(true);
    }
  });

  test("a clock that runs ahead can't create time that hasn't happened", () => {
    expect(at(10, hour(30, "a", "phone")).a).toBeUndefined();
  });
});

test("an hour is what it says", () => expect(HOUR).toBe(60 * MINUTE));
