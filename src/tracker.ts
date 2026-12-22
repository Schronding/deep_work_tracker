// tracker.ts: joins the parts. Everything you can do (start, pause, move a card...) is one
// command here, and the page, the hotkey and the notifications all use the same ones.
//
//   store.ts      the files            alarms.ts    when to ring
//   timeline.ts   the timers           desktop.ts   how to ring
//   cards.ts      the board            commands.ts  what you can ask for
import { Alarms, type Alarm } from "./alarms";
import { hasRoom, NAMES, placeBefore, whyNot } from "./board";
import { Board, same, UNDO } from "./cards";
import { Refused, type Command } from "./commands";
import { addMonths, dayOf, monthOf } from "./days";
import type { Answer, Desktop, Message, Shown } from "./desktop";
import { oneLine, wallClock, zoneAt } from "./formats";
import { monthOfNumbers, type Month } from "./month";
import type { Presence } from "./presence";
import type { Problem, Store } from "./store";
import type { Settings } from "./settings";
import { MINUTE, openNow, sessionsFrom, worked } from "./timeline";
import type { Card, Depth, Event, Happening, Project, Session } from "./types";

/** A session with its time added up, ready to show. */
export interface Shift extends Session {
  worked: number;
  running: boolean;
}

/** A card with the work done on it. */
export interface BoardCard extends Card {
  worked: number;
  /** What you wrote the last time you worked on it, so you can pick up where you left it. */
  last: string;
}

/** All the page needs to draw itself. */
export interface State {
  now: number;
  zone: number;
  today: string;
  device: string;
  running: Shift | null;
  paused: Shift[];
  /** The hour that just ended, while its 5 minutes last. */
  rest: { session: Shift; until: number } | null;
  /** The sessions of today, and of yesterday, oldest first. */
  day: Shift[];
  yesterday: Shift[];
  eyes: { in: number; here: boolean };
  quietUntil: number;
  /** The cards on the board and in Later. */
  cards: BoardCard[];
  done: { latest: Card[]; total: number; thisMonth: number };
  projects: Project[];
  settings: Settings;
  problems: Problem[];
  /** What you've typed before, most recent first, to pick from. */
  known: { details: { project: string; detail: string; depth: Depth; mode: Session["mode"]; note: string }[]; skills: string[] };
}

const DAY = 24 * 60 * MINUTE;

/** The eye alarm changes its words, because the same ones stop being read. */
const LOOK_AWAY = [
  "Finish the word. Then look at the farthest thing you can see, until the next sound.",
  "Out of the window, if there's one, until the next sound. Blink slowly, all the way.",
  "Far across the room, until the next sound. Let your shoulders drop.",
];

/** The name of a session: "Thesis: writing chapter 2". */
export const nameOf = (s: { project: string; detail: string }) => [s.project, s.detail].filter(Boolean).join(": ") || "work without a name";

export class Tracker {
  #alarms: Alarms;
  #presence: Presence = { idleSince: null, watching: false };
  #board = new Board([]);
  #sessions: Session[] = [];
  #openSince = 0;
  #refreshed = 0;
  #noted = 0;
  #version = -1;
  #picture = "";
  #looks = 0;
  #shown = new Map<string, Shown>();
  #hourShown = "";
  #listeners = new Set<() => void>();
  #stopWatching: () => void;

  constructor(readonly store: Store, private desktop: Desktop, private clock: () => number = Date.now) {
    this.#alarms = new Alarms(store.device, store.settings, store.lastRun);
    this.#stopWatching = desktop.watchPresence((presence) => (this.#presence = { ...presence }));
    this.#readAgain();
  }

  // ---- Every second ------------------------------------------------------------------------

  tick() {
    const now = this.clock();
    // You may have changed a file by hand, or the other computer's log arrived.
    if (Math.abs(now - this.#refreshed) >= 2000) {
      this.#refreshed = now;
      this.#lookForChanges();
    }
    if (Math.abs(now - this.#noted) >= 30_000) {
      this.#noted = now;
      this.store.lastRun = now;
    }
    // If the clock was set back, "still since" can't stay in the future.
    if ((this.#presence.idleSince ?? 0) > now) this.#presence.idleSince = now;
    this.#sessions = this.#recent(now);
    for (const alarm of this.#alarms.tick({ now, ...this.#presence, sessions: this.#sessions })) this.#ring(alarm, now);
    const picture = this.#pictureOf(now);
    if (picture !== this.#picture) this.#tell(picture);
  }

  /** Before the tracker ends: writes down the time at the computer it was still counting. */
  finish() {
    for (const alarm of this.#alarms.finish()) this.#ring(alarm, this.clock());
    this.store.lastRun = this.clock();
    this.#hide(...this.#shown.keys());
    this.#stopWatching();
  }

  /** Calls back whenever the page should be drawn again. */
  onChange(listener: () => void): () => void {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  #lookForChanges() {
    this.store.refresh();
    if (this.store.version !== this.#version) this.#readAgain();
  }

  /** The files changed: work out the board and the open sessions again. */
  #readAgain() {
    const now = this.clock();
    this.#version = this.store.version;
    this.#alarms.settings = this.store.settings;
    this.#board = new Board(this.store.events);
    this.#sessions = this.#board.named(sessionsFrom(this.store.since(now - 40 * DAY), now));
    this.#openSince = Math.min(now - 3 * DAY, ...this.#sessions.filter((s) => s.ended === null).map((s) => s.started));
  }

  /** The sessions of the last days, at this moment. It runs every second, so it reads no more than it needs. */
  #recent(now: number): Session[] {
    return this.#board.named(sessionsFrom(this.store.since(this.#openSince), now));
  }

  /** What the page looks like now, in short. When this changes, the page needs to know. */
  #pictureOf(now: number): string {
    const { running, paused } = openNow(this.#sessions);
    return JSON.stringify([
      running?.id, running?.goal, paused.map((s) => s.id), this.#sessions.map((s) => s.ended), this.#rest(now)?.session.id,
      this.#alarms.hereSince !== null, this.#alarms.quietUntil > now, this.#today(now),
      Math.round((now + this.#alarms.eyesIn) / 5000), // the next eye alarm moved
    ]);
  }

  #tell(picture = "") {
    this.#picture = picture;
    for (const listener of this.#listeners) listener();
  }

  #today = (now: number) => dayOf(now, zoneAt(now), this.store.settings.dayStartsAt);

  #event = (what: Happening, at = this.clock()) => ({ ...what, at, zone: zoneAt(at), device: this.store.device }) as Event;

  #record(what: Happening, at?: number) {
    this.store.record(this.#event(what, at));
  }

  // ---- What you can do -----------------------------------------------------------------------

  /** Does it, or throws Refused with the reason. Returns what's worth telling you. */
  do(command: Command): string {
    this.#lookForChanges();
    const now = this.clock();
    this.#sessions = this.#recent(now);
    const said = this.#carryOut(command, now);
    this.#readAgain();
    this.#tell();
    return said;
  }

  #carryOut(command: Command, now: number): string {
    const { settings } = this.store;
    const cards = [...this.#board.cards.values()];
    const { running, paused } = openNow(this.#sessions);

    switch (command.do) {
      // Timers
      case "start": {
        const { mode, depth } = command;
        const { project, detail } = this.#tags(command);
        const card = this.#board.cards.has(command.card) ? command.card : "";
        this.#record({ kind: "start", session: newId(now), mode, depth, project, detail, card, goal: mode === "hour" ? settings.workFor * MINUTE : 0 });
        this.#hide("ask", "hour", "rest", "forgot", "slept");
        return `Started: ${nameOf({ project, detail })}`;
      }
      case "pause":
        if (!running) throw new Refused("Nothing is running.");
        this.#record({ kind: "pause", session: running.id });
        return `Paused: ${nameOf(running)}`;
      case "resume": {
        const session = this.#find(command.session);
        if (session.ended !== null) throw new Refused("That one is over. Start a new one.");
        this.#record({ kind: "resume", session: session.id });
        this.#hide("ask", "rest", "slept");
        return `Resumed: ${nameOf(session)}`;
      }
      case "toggle": {
        const last = [...paused].sort((a, b) => a.spans.at(-1)!.to! - b.spans.at(-1)!.to!).at(-1);
        if (!running && !last) {
          this.desktop.open("start");
          return "Nothing to resume. What are you starting?";
        }
        const said = this.#carryOut(running ? { do: "pause" } : { do: "resume", session: last!.id }, now);
        this.desktop.say("clock", said); // the hotkey works from any window, so say it on the screen
        return said;
      }
      case "stop": {
        const session = this.#find(command.session);
        if (session.ended !== null) throw new Refused("That one is already over.");
        const at = command.at ?? now;
        if (at > now || at < session.started) throw new Refused("It can only have stopped between its start and now.");
        this.#record({ kind: "stop", session: session.id }, at);
        this.#hide("forgot", "slept");
        return `Stopped: ${nameOf(session)}`;
      }
      case "more":
        this.#record({ kind: "more", session: this.#find(command.session).id, minutes: 5 });
        this.#hide("hour", "rest");
        return "5 more minutes.";
      case "note": {
        const { do: _, session, project, detail, ...rest } = command;
        const tags = this.#tags({ project: project ?? "", detail: detail ?? "" });
        this.#record({
          kind: "note", session: this.#find(session).id, ...rest,
          ...(project !== undefined && { project: tags.project }), ...(detail !== undefined && { detail: tags.detail }),
        });
        if (this.#hourShown === session) this.#hide("hour");
        return "Saved.";
      }
      case "remove": {
        const session = this.#find(command.session).id;
        this.#record(command.from === null || command.to === null ? { kind: "void", session } : { kind: "away", session, from: command.from, to: command.to });
        return "Taken out.";
      }
      case "add time":
        return this.#addTime(command, now);

      // The board
      case "card": {
        // A thought is never refused: when the column is full, the card waits in Later.
        const column = hasRoom(cards, command.column, settings) ? command.column : "later";
        const { title, due, link } = command;
        this.#record({ kind: "card", card: newId(now), title, column, ...this.#tags(command), due, link, order: placeBefore(cards, column, null) });
        return column === command.column ? `Added to ${NAMES[column]}.` : `${NAMES[command.column]} is full, so it's in Later.`;
      }
      case "move": {
        const card = this.#card(command.card);
        const { to } = command;
        const swap = command.swap ? this.#card(command.swap) : null;
        const events: Happening[] = [{ kind: "change", card: card.id, column: to, order: swap?.order ?? placeBefore(cards, to, command.before, card.id) }];
        const reason = whyNot(swap ? cards.filter((c) => c !== swap) : cards, card, to, settings);
        if (reason) throw new Refused(reason);
        // The two change places. From Done or Later there's always room for the other one.
        if (swap) events.push({ kind: "change", card: swap.id, column: card.column, order: card.order });
        this.store.record(...events.map((e) => this.#event(e)));
        return to === "done" ? `Done: ${card.title}` : `${card.title}: now in ${NAMES[to]}.`;
      }
      case "undo done": {
        const card = this.#card(command.card);
        if (!card.done || now - card.done.at > UNDO) throw new Refused("Done cards stay done.");
        const column = hasRoom(cards, card.done.from, settings) ? card.done.from : "later";
        this.#record({ kind: "change", card: card.id, column, order: placeBefore(cards, column, null), undo: true });
        return `${card.title}: back in ${NAMES[column]}.`;
      }
      case "change": {
        const { do: _, card, project, detail, ...rest } = command;
        const tags = this.#tags({ project: project ?? "", detail: detail ?? "" });
        this.#record({
          kind: "change", card: this.#card(card).id, ...rest,
          ...(project !== undefined && { project: tags.project }), ...(detail !== undefined && { detail: tags.detail }),
        });
        return "Saved.";
      }

      // Projects and tags
      case "project":
        this.#setProject(command.name, command.active);
        return command.active ? `${command.name} is active.` : `${command.name} is put away. Its hours stay in the months.`;
      case "rename":
        this.#record({ kind: "rename", what: command.what, from: command.from, to: oneLine(command.to) });
        return `${command.from} is now ${oneLine(command.to)}, in the past too.`;

      // Alarms
      case "quiet":
        this.#alarms.quietUntil = command.minutes > 0 ? now + command.minutes * MINUTE : 0;
        return command.minutes > 0 ? `Nothing rings for ${command.minutes} minutes.` : "The alarms are back.";
      case "not working":
        this.#alarms.dontAskFor(settings.notWorkingFor, now);
        this.#hide("ask", "rest");
        return `Fine. It won't ask for ${settings.notWorkingFor} minutes.`;
      case "try the alarm":
        this.#ring({ kind: "look away" }, now);
        return "This is how the eye alarm looks and sounds.";
    }
  }

  #find(id: string): Session {
    const session = this.#sessions.find((s) => s.id === id) ?? sessionsFrom(this.store.events, this.clock()).find((s) => s.id === id);
    if (!session) throw new Refused("That session isn't in the log.");
    return session;
  }

  #card(id: string): Card {
    const card = this.#board.cards.get(id);
    if (!card) throw new Refused("There's no such card.");
    return card;
  }

  /** The two tags, tidied up: a new project joins the list, and a known tag keeps its spelling. */
  #tags({ project, detail }: { project: string; detail: string }) {
    const [p, d] = [this.#board.called("project", oneLine(project)), this.#board.called("detail", oneLine(detail))];
    const known = this.#board.projects.find((x) => same(x.name) === same(p));
    if (p && !known?.active) this.#setProject(known?.name ?? p, true);
    const used = d ? this.#sessions.findLast((s) => same(s.detail) === same(d)) : undefined;
    return { project: known?.name ?? p, detail: used?.detail ?? d };
  }

  #setProject(name: string, active: boolean) {
    const old = this.#board.projects.find((p) => same(p.name) === same(name));
    const others = this.#board.projects.filter((p) => p.active && p !== old);
    const most = this.store.settings.projects;
    if (active && !old?.active && others.length >= most) {
      throw new Refused(`${most} projects are active already: ${others.map((p) => p.name).join(", ")}. Put one away first.`);
    }
    // A color of its own while it's active, if one is left.
    const taken = others.map((p) => p.color);
    const color = old && !taken.includes(old.color) ? old.color : ([1, 2, 3, 4, 5].find((c) => !taken.includes(c)) ?? old?.color ?? 1);
    this.#record({ kind: "project", project: old?.name ?? oneLine(name), color, active });
    this.#board = new Board(this.store.events);
  }

  /** Work done without a timer. It may only fill time that's empty. */
  #addTime({ depth, project, detail, from, to }: Extract<Command, { do: "add time" }>, now: number): string {
    if (!(from < to && to <= now)) throw new Refused("The end has to come after the start, and before now.");
    if (to - from > DAY) throw new Refused("That's longer than a day.");
    const session = newId(now);
    const events = [
      this.#event({ kind: "start", session, mode: "free", depth, ...this.#tags({ project, detail }), card: "", goal: 0 }, from),
      this.#event({ kind: "stop", session }, to),
    ];
    const near = this.store.since(from - 40 * DAY);
    const inTheWay = this.#board.named(sessionsFrom(near, now)).find((s) => s.spans.some((x) => x.from < to && (x.to ?? now) > from));
    if (inTheWay) throw new Refused(`That time already has something: ${nameOf(inTheWay)}, from ${wallClock(inTheWay.started, inTheWay.zone).slice(11, 16)}.`);
    // Try it first: nothing else may change because of it.
    const others = (list: Event[]) => JSON.stringify(sessionsFrom(list, now).filter((s) => s.id !== session).map((s) => [s.id, s.spans, s.ended]));
    if (others(near) !== others([...near, ...events])) throw new Refused("A timer was open then. Stop it first.");
    this.store.record(...events);
    return "Added.";
  }

  // ---- Ringing -------------------------------------------------------------------------------

  #ring(alarm: Alarm, now: number) {
    const s = this.store.settings;
    switch (alarm.kind) {
      case "look away":
        this.desktop.play("look-away");
        this.#show("eyes", { icon: "eye", alarm: true, seconds: s.eyesFor, title: "Look far away", body: LOOK_AWAY[this.#looks++ % LOOK_AWAY.length]! });
        break;
      case "look back":
        this.#hide("eyes");
        this.desktop.play("look-back");
        this.#record({ kind: "eyes", rested: alarm.rested });
        break;
      case "hour done": {
        const { session } = alarm;
        this.desktop.play("hour-done");
        this.#hourShown = session.id;
        this.#show("hour", {
          icon: "write", alarm: true, seconds: s.breakFor * 60, title: `The hour is done: ${nameOf(session)}`,
          body: "Stand up and look far away until the next sound. Then write what you did and what comes next.",
          reply: { button: "Write it", placeholder: "Did: ...  Next: ..." }, buttons: { more: "5 more minutes" },
        }, (answer) => {
          if (answer.text) return this.do({ do: "note", session: session.id, text: answer.text });
          if (answer.button === "more") return this.do({ do: "more", session: session.id });
        });
        break;
      }
      case "break over": {
        const { session } = alarm;
        this.desktop.play("ask");
        this.#show("rest", {
          icon: "clock", alarm: true, seconds: 60, title: "The 5 minutes are over", body: "Another hour?",
          buttons: { again: `Yes: ${nameOf(session)}`, other: "Something else", no: "Not now" },
        }, this.#next(session, null));
        break;
      }
      case "are you working": {
        const { paused } = alarm;
        const last = this.#sessions.findLast((x) => x.mode === "hour") ?? null;
        this.desktop.play("ask");
        this.#show("ask", {
          icon: "ask", alarm: true, seconds: 60, title: "Are you working?", body: `${s.askWorkingAfter} minutes at the computer, and no timer is running.`,
          buttons: {
            ...(paused ? { resume: `Resume: ${nameOf(paused)}` } : last && { again: `Yes: ${nameOf(last)}` }),
            other: paused || last ? "Something else" : "Yes", no: "No",
          },
        }, this.#next(last, paused));
        break;
      }
      case "did you forget": {
        const { session } = alarm;
        this.desktop.play("ask");
        this.#show("forgot", {
          icon: "ask", alarm: true, title: `Still going? ${nameOf(session)}`, body: `It has been running for ${s.askForgotAfter} hours.`,
          buttons: { yes: "Still going", fix: "No, I forgot it" },
        }, ({ button }) => {
          if (button === "fix") this.desktop.open(`fix=${session.id}`);
        });
        break;
      }
      case "slept": {
        // The lid was closed, or the computer switched off, during an hour started here. That time
        // wasn't work, unless you say so. (A free timer goes on: you don't cook at the computer.)
        const { running } = openNow(this.#board.named(sessionsFrom(this.store.since(alarm.from - 3 * DAY), alarm.from)));
        if (running?.mode !== "hour" || running.device !== this.store.device) break;
        this.#record({ kind: "pause", session: running.id }, alarm.from);
        this.#readAgain();
        this.#show("slept", {
          icon: "clock", alarm: true, title: `Paused: ${nameOf(running)}`, body: `The computer was asleep or off for ${duration(alarm.to - alarm.from)}, so the timer stopped then.`,
          buttons: { resume: "Resume", count: "I was working: count it" },
        }, ({ button }) => {
          if (button === "resume") return this.#pickUp(running);
          // Resuming at the very moment it was paused is the same as never having paused.
          if (button === "count") this.#record({ kind: "resume", session: running.id }, alarm.from);
          this.#readAgain();
          this.#tell();
        });
        break;
      }
      case "was here":
        // Under a minute says nothing, and a line for each would only fill the log.
        if (alarm.to - alarm.from >= MINUTE) this.#record({ kind: "here", from: alarm.from, to: alarm.to }, now);
        break;
    }
  }

  /** What the buttons of "Another hour?" and "Are you working?" do. */
  #next(last: Session | null, paused: Session | null) {
    return ({ button }: { button?: string }) => {
      if (button === "resume" && paused) this.#pickUp(paused);
      if (button === "again" && last) this.#again(last);
      if (button === "other") this.desktop.open("start");
      if (button === "no") this.do({ do: "not working" });
    };
  }

  #again = ({ depth, project, detail, card }: Session) => this.do({ do: "start", mode: "hour", depth, project, detail, card });

  /** Goes on with it. After three hours a pause is over, so then it's a new hour on the same thing. */
  #pickUp(paused: Session) {
    return this.#find(paused.id).ended === null ? this.do({ do: "resume", session: paused.id }) : this.#again(paused);
  }

  /** Shows a notification in the place of the last one of its kind, and does what its answer asks. */
  #show(place: string, message: Message, onAnswer?: (answer: { button?: string; text?: string }) => unknown) {
    this.#hide(place);
    const shown = this.desktop.notify(message);
    this.#shown.set(place, shown);
    void shown.answer.then((answer: Answer) => {
      if (this.#shown.get(place) === shown) this.#shown.delete(place);
      if (answer) onAnswer?.(answer);
    }).catch((problem) => {
      if (problem instanceof Refused) this.desktop.say("ask", problem.message);
      else console.error("tracker:", problem);
    });
  }

  #hide(...places: string[]) {
    for (const place of places) {
      this.#shown.get(place)?.close();
      this.#shown.delete(place);
    }
  }

  // ---- What the page shows ---------------------------------------------------------------------

  /** The hour that just ended, while its 5 minutes last and nothing else has started. */
  #rest(now: number) {
    const last = this.#sessions.findLast((s) => s.how === "goal");
    const until = last ? last.ended! + this.store.settings.breakFor * MINUTE : 0;
    return last && now < until && !openNow(this.#sessions).running ? { session: last, until } : null;
  }

  state(): State {
    const now = this.clock();
    const { settings, problems, device } = this.store;
    this.#sessions = this.#recent(now);
    const shift = (s: Session): Shift => ({ ...s, worked: worked(s.spans, now), running: s.ended === null && s.spans.at(-1)?.to === null });
    const { running, paused } = openNow(this.#sessions);
    const rest = this.#rest(now);
    const today = this.#today(now);
    const startOfDay = Date.parse(`${today}T00:00:00Z`) + (settings.dayStartsAt * 60 - zoneAt(now)) * MINUTE;
    const during = (from: number, to: number) =>
      this.#sessions.filter((s) => s.spans.some((x) => x.from < to && (x.to ?? now) > from) && worked(s.spans, now) >= (s.ended ? MINUTE : 0)).map(shift);

    // What you've done in three months: to pick from, and to show on the cards.
    const lately = this.#board.named(sessionsFrom(this.store.since(now - 90 * DAY), now));
    const details = new Map<string, State["known"]["details"][number]>();
    const skills = new Map<string, string>();
    const onCard = new Map<string, { worked: number; last: string }>();
    for (const s of lately) {
      const key = same(s.project) + "|" + same(s.detail);
      const { project, detail, depth, mode } = s;
      const note = s.note || details.get(key)?.note || "";
      if (detail) { details.delete(key); details.set(key, { project, detail, depth, mode, note }); }
      if (s.skill) { skills.delete(same(s.skill)); skills.set(same(s.skill), s.skill); }
      const card = onCard.get(s.card) ?? { worked: 0, last: "" };
      onCard.set(s.card, { worked: card.worked + worked(s.spans, now), last: s.note || card.last });
    }

    const done = this.doneCards();
    return {
      now, zone: zoneAt(now), today, device,
      running: running && shift(running), paused: paused.map(shift),
      rest: rest && { session: shift(rest.session), until: rest.until },
      day: during(startOfDay, now + 1), yesterday: during(startOfDay - DAY, startOfDay),
      eyes: { in: this.#alarms.eyesIn, here: this.#alarms.hereSince !== null }, quietUntil: this.#alarms.quietUntil,
      cards: [...this.#board.cards.values()].filter((c) => c.column !== "done" && c.column !== "dropped").map((c) => ({ ...c, worked: 0, last: "", ...onCard.get(c.id) })),
      done: { latest: done.slice(0, 60), total: done.length, thisMonth: done.filter((c) => monthOf(dayOf(c.done!.at, c.done!.zone, settings.dayStartsAt)) === monthOf(today)).length },
      projects: this.#board.projects, settings, problems: [...problems, ...this.desktop.problems().map((text) => ({ file: "", line: 0, text }))],
      known: { details: [...details.values()].reverse().slice(0, 200), skills: [...skills.values()].reverse().slice(0, 60) },
    };
  }

  /** Every finished card, newest first. */
  doneCards(): Card[] {
    return [...this.#board.cards.values()].filter((c) => c.done).sort((a, b) => b.done!.at - a.done!.at);
  }

  /** Deadlines, finished or not, for the calendar. */
  deadlines(): Card[] {
    return [...this.#board.cards.values()].filter((c) => c.due && c.column !== "dropped").sort((a, b) => (a.due < b.due ? -1 : 1));
  }

  cards(): Card[] {
    return [...this.#board.cards.values()];
  }

  month(month: string): Month {
    const now = this.clock();
    // A session can start in one month and be corrected in the next, so look a little to both sides.
    const [from, to] = [Date.parse(`${addMonths(month, -1)}-01`), Date.parse(`${addMonths(month, 3)}-01`)];
    const near = this.store.since(from).filter((e) => e.at < to);
    return monthOfNumbers(month, this.#board.named(sessionsFrom(near, now)), near, this.cards(), this.store.settings, now);
  }
}

/** A short name for a session or a card: when it was made, and two random letters. */
function newId(now: number): string {
  const random = crypto.getRandomValues(new Uint16Array(1))[0]!;
  return Math.floor(now / 1000).toString(36) + (random % 1296).toString(36).padStart(2, "0");
}

/** "45 min", "2 h 5 min". */
export function duration(ms: number): string {
  const minutes = Math.round(ms / MINUTE);
  const [h, m] = [Math.floor(minutes / 60), minutes % 60];
  return h ? (m ? `${h} h ${m} min` : `${h} h`) : `${m} min`;
}
