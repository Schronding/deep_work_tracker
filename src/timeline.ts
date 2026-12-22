// timeline.ts: turns the events of every device into sessions. This is the merge.
//
// Put all the events in order of time, from whatever device, and play them through one rule:
//
//     You do one thing at a time. Starting or resuming something pauses whatever was running.
//
// So two devices that were offline together can both have a timer running, and once their logs
// meet, no minute is counted twice. The result depends only on the events, never on the order
// they arrived in, so every device works out the same answer.
//
// The other rules:
//   - An hour ends by itself when its work reaches the goal (55 minutes). It can't run away.
//   - At most one hour and one free timer are open. A new hour ends the old one; a new free
//     timer ends the old free timer, and only pauses the hour.
//   - Events that no longer make sense (pausing something that ended) change nothing.
import type { Event, Session, Span } from "./types";

export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;

/** A paused session nobody came back to for this long is over. It ended when it was paused. */
export const LEFT_PAUSED = 3 * HOUR;

/** Time worked in these stretches, up to `now` if the last one is still running. */
export function worked(spans: Span[], now: number): number {
  let total = 0;
  for (const span of spans) total += Math.max(0, (span.to ?? Math.max(now, span.from)) - span.from);
  return total;
}

/** Removes the stretch from..to from the spans. */
function takeOut(spans: Span[], from: number, to: number): Span[] {
  const kept: Span[] = [];
  for (const span of spans) {
    const end = span.to ?? Infinity;
    if (end <= from || span.from >= to) kept.push(span);
    else {
      if (span.from < from) kept.push({ from: span.from, to: from });
      if (end > to) kept.push({ from: to, to: span.to });
    }
  }
  return kept;
}

export function inOrder(events: Event[]): Event[] {
  // Same time on two devices: the device's name decides, so every device agrees.
  // Same time on one device: the order they were written in (sort keeps it).
  return [...events].sort((a, b) => a.at - b.at || (a.device < b.device ? -1 : a.device > b.device ? 1 : 0));
}

/** Plays the events up to `now` and returns every session, oldest first. */
export function sessionsFrom(events: Event[], now: number): Session[] {
  const all = new Map<string, Session>();
  const voided = new Set<string>();
  let running: Session | null = null;

  const pauseAt = (time: number) => {
    const last = running?.spans.at(-1);
    if (last && last.to === null) last.to = Math.max(last.from, time);
    running = null;
  };
  const end = (session: Session, time: number, how: Session["how"]) => {
    if (running === session) pauseAt(time);
    session.ended = time;
    session.how = how;
  };
  /** If the running hour reaches its goal before `time`, it ends right there. */
  const goalBefore = (time: number) => {
    if (!running || running.mode !== "hour") return;
    const left = running.goal - worked(running.spans, time);
    if (left <= 0) end(running, time + left, "goal");
  };
  const lastWork = (session: Session) => session.spans.at(-1)?.to ?? session.started;

  for (const event of inOrder(events)) {
    if (event.at > now) break; // from a device whose clock runs ahead: it hasn't happened yet
    goalBefore(event.at);
    if (!("session" in event)) continue; // about the board, or your eyes

    if (event.kind === "start") {
      if (all.has(event.session)) continue; // the same event twice
      if (running) { running.pauses++; pauseAt(event.at); }
      for (const other of all.values()) {
        if (other.ended === null && other.mode === event.mode) end(other, lastWork(other), "replaced");
      }
      running = {
        id: event.session, mode: event.mode, depth: event.depth, project: event.project, detail: event.detail,
        card: event.card, device: event.device, started: event.at, zone: event.zone, spans: [{ from: event.at, to: null }],
        goal: event.goal, ended: null, how: null, pauses: 0, note: "", skill: "", stuck: false,
      };
      all.set(running.id, running);
      continue;
    }

    const session = all.get(event.session);
    if (!session) continue; // its start is in a log that hasn't arrived yet
    switch (event.kind) {
      case "pause":
        if (running === session) { session.pauses++; pauseAt(event.at); }
        break;
      case "resume":
        if (session.ended !== null || running === session) break;
        if (running) { running.pauses++; pauseAt(event.at); }
        session.spans.push({ from: event.at, to: null });
        session.device = event.device;
        running = session;
        break;
      case "more": {
        if (session.mode !== "hour" || (session.ended !== null && session.how !== "goal")) break;
        if (session.how === "goal") {
          // Pressed a little late, still working: the time since the goal was work too. Unless
          // something else ran since then: that time is already taken.
          const since = session.ended!;
          if ([...all.values()].some((s) => s !== session && (s.spans.at(-1)?.to ?? Infinity) > since)) break;
          session.ended = session.how = null;
          session.spans.at(-1)!.to = null;
          running = session;
        }
        session.goal = Math.max(session.goal, worked(session.spans, event.at)) + event.minutes * MINUTE;
        break;
      }
      case "stop":
        if (session.ended === null) end(session, event.at, "stopped");
        break;
      case "away": {
        const to = Math.min(event.to, event.at); // you can only have been away in the past
        if (event.from >= to) break;
        session.spans = takeOut(session.spans, event.from, to);
        if (running === session && session.spans.at(-1)?.to !== null) session.spans.push({ from: event.at, to: null });
        break;
      }
      case "note":
        if (event.text !== undefined) session.note = event.text;
        if (event.project !== undefined) session.project = event.project;
        if (event.detail !== undefined) session.detail = event.detail;
        if (event.skill !== undefined) session.skill = event.skill;
        if (event.stuck !== undefined) session.stuck = event.stuck;
        break;
      case "void":
        voided.add(session.id);
        if (session.ended === null) end(session, event.at, "stopped");
        break;
    }
  }

  goalBefore(now);
  for (const session of all.values()) {
    if (session.ended === null && session !== running && now - lastWork(session) > LEFT_PAUSED) {
      session.ended = lastWork(session);
      session.how = "left paused";
    }
  }
  return [...all.values()].filter((s) => !voided.has(s.id)).sort((a, b) => a.started - b.started);
}

/** What's open right now. */
export function openNow(sessions: Session[]) {
  const open = sessions.filter((s) => s.ended === null);
  const isRunning = (s: Session) => s.spans.at(-1)?.to === null;
  return {
    running: open.find(isRunning) ?? null,
    paused: open.filter((s) => !isRunning(s)),
  };
}
