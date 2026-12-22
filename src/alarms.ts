// alarms.ts: decides when to ring. Nothing else: it shows nothing, plays nothing, writes nothing.
//
// tracker.ts calls tick() once a second with the time, how long the keyboard has been still,
// and what's running. It gets back what should happen now. Because the time comes in from
// outside, the tests can play a whole day in a moment.
//
// Three words used here:
//   still    nobody has touched the keyboard or mouse for a few seconds
//   away     still for 5 minutes. A page can take minutes to read, so less than that doesn't count.
//   here     not away
import type { Settings } from "./settings";
import { MINUTE, openNow, worked } from "./timeline";
import type { Session } from "./types";

export interface Moment {
  now: number;
  /** When the keyboard and mouse were last touched, if they're still. Null while they're in use. */
  idleSince: number | null;
  /** Still, but watching something: a video holds the screen on. */
  watching?: boolean;
  sessions: Session[];
}

export type Alarm =
  | { kind: "look away" }
  | { kind: "look back"; rested: boolean }
  | { kind: "hour done"; session: Session }
  | { kind: "break over"; session: Session }
  | { kind: "are you working"; paused: Session | null }
  | { kind: "did you forget"; session: Session }
  | { kind: "slept"; from: number; to: number } // the computer (or the tracker) was off
  | { kind: "was here"; from: number; to: number }; // a stretch at the computer just ended

/** No tick for this long means the computer slept. A busy computer can miss a few seconds. */
const SLEPT = 60_000;
/** Time to finish the word you were typing when the eye alarm rang. */
const GRACE = 5_000;
/** Still for this long, even with a video on, and nobody is watching it any more. */
const LONG_FILM = 3 * 60 * MINUTE;
/** An eye alarm this close to the end of the hour waits for it: one interruption, not two. */
const NEAR_THE_END = 3 * MINUTE;

export class Alarms {
  quietUntil = 0;
  settings: Settings;
  #device: string;
  #last: number | null = null;
  #hereSince: number | null = null;
  #screen = 0; // time at the screen since your eyes last rested
  #untracked = 0; // time at the screen with nothing running
  #dontAskBefore = 0;
  #askedForgot = new Map<string, number>();
  #lookingAway: number | null = null; // when the current eye alarm rang
  #announced = new Set<string>();
  #breaks = new Map<string, Session>(); // hours that ended, whose break isn't over yet

  /** `last` is when the tracker last ran: a night with the computer switched off counts as sleep. */
  constructor(device: string, settings: Settings, last: number | null = null) {
    this.#device = device;
    this.settings = settings;
    this.#last = last;
  }

  /** Time until the next eye alarm, for the page. */
  get eyesIn(): number {
    return Math.max(0, this.settings.eyesEvery * MINUTE - this.#screen);
  }
  get hereSince(): number | null {
    return this.#hereSince;
  }

  /** You said you aren't working (or answered in some other way): it leaves you alone for a while. */
  dontAskFor(minutes: number, now: number) {
    this.#untracked = 0;
    this.#dontAskBefore = Math.max(this.#dontAskBefore, now + minutes * MINUTE);
  }

  tick({ now, idleSince, watching = false, sessions }: Moment): Alarm[] {
    const alarms: Alarm[] = [];
    const s = this.settings;
    const last = this.#last ?? now;
    const passed = Math.max(0, now - last);
    this.#last = now;
    if (now < last) this.#clockSetBack(last - now);

    if (passed > SLEPT) {
      if (this.#hereSince !== null) alarms.push({ kind: "was here", from: this.#hereSince, to: last });
      alarms.push({ kind: "slept", from: last, to: now });
      this.#hereSince = null;
      this.#screen = this.#untracked = 0;
      this.#lookingAway = null;
      // The tracker will pause an hour that was running. So look at the timers in the next tick,
      // not in this one, where they still seem to have run all night.
      return alarms;
    }

    const away = idleSince !== null && now - idleSince >= (watching ? LONG_FILM : s.awayAfter * MINUTE);
    if (away) {
      if (this.#hereSince !== null) {
        alarms.push({ kind: "was here", from: this.#hereSince, to: Math.max(this.#hereSince, idleSince) });
        this.#hereSince = null;
      }
      this.#screen = this.#untracked = 0; // away from the screen: your eyes have rested
    } else {
      this.#hereSince ??= now;
      if (passed <= SLEPT) this.#screen += passed;
    }

    const { running, paused } = openNow(sessions);
    const quiet = now < this.quietUntil;

    // The 20 seconds of an eye alarm are over: did the keyboard go still?
    if (this.#lookingAway !== null && now - this.#lookingAway >= s.eyesFor * 1000) {
      const rested = idleSince !== null && !watching && idleSince <= this.#lookingAway + GRACE;
      alarms.push({ kind: "look back", rested });
      this.#lookingAway = null;
      this.#screen = 0;
    }

    // The 55 minutes are over. This asks you to look away too, so it counts as an eye alarm:
    // the "look back" sound follows, and the 20 minutes start again.
    for (const session of sessions) {
      if (session.how !== "goal" || this.#announced.has(session.id)) continue;
      this.#announced.add(session.id);
      if (now - session.ended! > s.breakFor * MINUTE) continue; // long over: the computer was off
      this.#breaks.set(session.id, session);
      // On another computer that nobody is using, it would only make noise.
      if (quiet || (away && session.device !== this.#device)) continue;
      if (this.#lookingAway !== null) alarms.push({ kind: "look back", rested: false });
      this.#screen = 0;
      this.#lookingAway = now;
      alarms.push({ kind: "hour done", session });
    }
    // "5 more minutes" opens an hour again; it can end again later.
    for (const session of sessions) {
      if (session.ended === null) { this.#announced.delete(session.id); this.#breaks.delete(session.id); }
    }

    for (const [id, session] of this.#breaks) {
      if (running) { this.#breaks.delete(id); continue; } // already on to something else
      if (now - session.ended! < s.breakFor * MINUTE) continue;
      this.#breaks.delete(id);
      if (!quiet && !away) {
        alarms.push({ kind: "break over", session });
        this.dontAskFor(s.askWorkingAfter, now); // it asks the same thing
      }
    }

    if (this.#screen >= s.eyesEvery * MINUTE && this.#lookingAway === null) {
      const left = running?.mode === "hour" ? running.goal - worked(running.spans, now) : Infinity;
      if (left > NEAR_THE_END) {
        this.#screen = 0;
        if (!quiet) {
          this.#lookingAway = now;
          alarms.push({ kind: "look away" });
        }
      }
    }

    // At the computer for 10 minutes with no timer: are you working?
    if (running || this.#breaks.size > 0) {
      this.#untracked = 0;
      if (running) this.#dontAskBefore = 0;
    } else if (!away && !quiet && passed <= SLEPT && now >= this.#dontAskBefore) {
      this.#untracked += passed;
      if (this.#untracked >= s.askWorkingAfter * MINUTE) {
        alarms.push({ kind: "are you working", paused: paused.find((p) => p.mode === "hour") ?? null });
        this.dontAskFor(s.askWorkingAgainAfter, now);
      }
    }

    // A free timer has been running for a day. Asked only when you're here to answer.
    if (running?.mode === "free" && !away && !quiet) {
      const stretch = now - running.spans.at(-1)!.from;
      const asked = this.#askedForgot.get(running.id) ?? -Infinity;
      if (stretch >= s.askForgotAfter * 60 * MINUTE && now - asked >= 2 * 60 * MINUTE) {
        this.#askedForgot.set(running.id, now);
        alarms.push({ kind: "did you forget", session: running });
      }
    }
    return alarms;
  }

  /** The clock was corrected. Every moment remembered here moves with it, or an alarm would wait for hours. */
  #clockSetBack(by: number) {
    if (this.#hereSince !== null) this.#hereSince -= by;
    if (this.#lookingAway !== null) this.#lookingAway -= by;
    this.#dontAskBefore -= by;
    this.quietUntil -= by;
  }

  /** The tracker is stopping: the stretch at the computer that hasn't been written yet. */
  finish(): Alarm[] {
    if (this.#hereSince === null || this.#last === null) return [];
    const stretch: Alarm = { kind: "was here", from: this.#hereSince, to: this.#last };
    this.#hereSince = null;
    return [stretch];
  }
}
