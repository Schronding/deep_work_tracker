// presence.ts: is anyone at the computer? Worked out from two watchers that hypridle runs:
//
//   input    the keyboard and mouse, and nothing else
//   screen   the same, but it never goes "still" while something like a video keeps the screen on
//
// Both still: nobody is there, or they stopped for a moment. Only input still: they're watching
// something, so their eyes are on the screen. Tried on Plasma 6.8: if a video starts by itself
// after the screen watcher went still, it misses your return and stays stuck. So when input moves
// and the screen watcher doesn't follow, it has to be started again.

/** Seconds without a key or the mouse before we call it "still". Short, to notice a 20-second rest. */
export const STILL_SECONDS = 15;

export interface Presence {
  /** When the keyboard and mouse were last touched, if they're still. Null while they're in use. */
  idleSince: number | null;
  /** Still, but something is playing on the screen. */
  watching: boolean;
}

export class Watchers {
  now: Presence = { idleSince: null, watching: false };
  #screenStill = false;

  /** Takes a line such as "input still". True if the screen watcher may be stuck: check again in a moment. */
  hear(line: string, time: number): boolean {
    if (line === "input still") this.now = { idleSince: time - STILL_SECONDS * 1000, watching: !this.#screenStill };
    if (line === "screen still") { this.#screenStill = true; this.now.watching = false; }
    if (line === "screen moving") { this.#screenStill = false; this.now.watching = this.now.idleSince !== null; }
    if (line !== "input moving") return false;
    this.now = { idleSince: null, watching: false };
    return this.#screenStill;
  }

  /** The input moved a moment ago, and the screen watcher still says "still": it's stuck. */
  get stuck() {
    return this.now.idleSince === null && this.#screenStill;
  }

  restarted() {
    this.now = { idleSince: null, watching: false };
    this.#screenStill = false;
  }
}

/** What hypridle should watch, and say. */
export const HYPRIDLE_CONF = ["input", "screen"].map((name) => `listener {
  timeout = ${STILL_SECONDS}
  on-timeout = echo ${name} still
  on-resume = echo ${name} moving
  ignore_inhibit = ${name === "input"}
}
`).join("");
