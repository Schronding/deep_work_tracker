// desktop.ts: talks to the Linux desktop. Notifications, sounds, and "is anyone at the keyboard?"
//
// Everything here was tried on KDE Plasma 6.8 (Wayland), and three facts shape it:
//   - Plasma hides a NORMAL notification while a window is full screen or Do Not Disturb is on.
//     Only a CRITICAL one shows. So alarms are critical.
//   - Plasma never takes a critical notification away by itself. So we close it by its number.
//   - The buttons vanish when the program that sent the notification ends. So `notify-send`
//     stays running until the notification is answered or closed.
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { HYPRIDLE_CONF, Watchers, type Presence } from "./presence";

const ROOT = join(import.meta.dir, "..");

export interface Message {
  title: string;
  body: string;
  icon: "eye" | "write" | "clock" | "ask";
  /** Shows even over a full-screen window, and stays until answered or closed. */
  alarm?: boolean;
  /** What the buttons say, by the name you get back: { more: "5 more minutes" } */
  buttons?: Record<string, string>;
  /** Adds a text field inside the notification. Its text comes back as `text`. */
  reply?: { button: string; placeholder: string };
  /** Take it away after this long, answered or not. */
  seconds?: number;
}

/** What you did: pressed a button, typed a reply, or nothing (null). */
export type Answer = { button?: string; text?: string } | null;

export interface Shown {
  answer: Promise<Answer>;
  close(): void;
}

export interface Desktop {
  notify(message: Message): Shown;
  /** A few words in the middle of the screen for two seconds, like when you change the volume. */
  say(icon: Message["icon"], words: string): void;
  play(sound: Sound): void;
  /** Opens the tracker's page. `where` is the part after "#". */
  open(where: string): void;
  /** What's missing on this computer, in words for the page. */
  problems(): string[];
  /** Calls back whenever someone comes to the computer or leaves it. */
  watchPresence(onChange: (presence: Presence) => void): () => void;
}

export type Sound = "look-away" | "look-back" | "hour-done" | "ask";

const BUS = "org.freedesktop.Notifications /org/freedesktop/Notifications org.freedesktop.Notifications".split(" ");

function run(command: string[]) {
  // A missing program must never stop the tracker: the page still works without it.
  try {
    return Bun.spawn(command, { stdout: "pipe", stderr: "ignore", stdin: "ignore" });
  } catch (error) {
    console.error(`desktop: can't run ${command[0]}: ${error instanceof Error ? error.message : error}`);
    return null;
  }
}

/** Calls `onLine` for each line a running program prints. */
async function eachLine(stream: ReadableStream<Uint8Array>, onLine: (line: string) => void) {
  let rest = "";
  const decoder = new TextDecoder();
  for await (const chunk of stream) {
    const lines = (rest + decoder.decode(chunk, { stream: true })).split("\n");
    rest = lines.pop()!;
    for (const line of lines) onLine(line);
  }
  if (rest) onLine(rest);
}

function notify(message: Message): Shown {
  const args = [
    "notify-send", "--print-id", "--app-name=Deep Work",
    `--icon=${join(ROOT, "web/icons", `${message.icon}.svg`)}`,
    `--urgency=${message.alarm ? "critical" : "normal"}`,
    "--hint=string:desktop-entry:deepwork",
  ];
  // The tracker plays its own sounds, so Plasma's would only double them.
  args.push("--hint=boolean:suppress-sound:true");
  if (message.reply) {
    args.push(`--action=inline-reply=${message.reply.button}`);
    args.push(`--hint=string:x-kde-reply-placeholder-text:${message.reply.placeholder}`);
    args.push("--hint=string:x-kde-reply-submit-button-text:Save");
  }
  for (const [name, label] of Object.entries(message.buttons ?? {})) args.push(`--action=${name}=${label}`);
  if (message.seconds && !message.alarm) args.push(`--expire-time=${message.seconds * 1000}`);
  args.push("--", message.title, message.body);

  let number: string | null = null; // the notification's number, once Plasma gives it
  let closed = false;
  let finish: (answer: Answer) => void = () => {};
  const answer = new Promise<Answer>((resolve) => (finish = resolve));

  // Plasma announces a typed reply to everyone listening, but notify-send doesn't pass it on.
  const listener = message.reply
    ? run(["stdbuf", "-oL", "busctl", "--user", "--json=short", "monitor", `--match=type=signal,interface=${BUS[2]}`])
    : null;
  if (listener) {
    void eachLine(listener.stdout, (line) => {
      try {
        const signal = JSON.parse(line);
        if (signal.member === "NotificationReplied" && String(signal.payload.data[0]) === number) {
          finish({ text: String(signal.payload.data[1]) });
        }
      } catch { /* not a line for us */ }
    });
  }

  const close = () => {
    closed = true;
    if (number) run(["busctl", "--user", "call", ...BUS, "CloseNotification", "u", number]);
  };

  const sender = run(args);
  if (!sender) {
    listener?.kill();
    finish(null);
    return { answer, close };
  }
  void eachLine(sender.stdout, (line) => {
    if (number === null) {
      number = line.trim();
      if (closed) close(); // it was closed before we knew its number
    } else if (line.trim() && line.trim() !== "inline-reply") finish({ button: line.trim() });
  }).then(async () => {
    await Bun.sleep(300); // a typed reply can arrive just after notify-send ends
    listener?.kill();
    finish(null); // does nothing if there was an answer
  });
  if (message.seconds) setTimeout(close, message.seconds * 1000);
  return { answer, close };
}

function play(sound: Sound) {
  run(["pw-play", join(ROOT, "sounds", `${sound}.wav`)]);
}

function say(icon: Message["icon"], words: string) {
  run(["busctl", "--user", "call", "org.kde.plasmashell", "/org/kde/osdService", "org.kde.osdService", "showText", "ss", join(ROOT, "web/icons", `${icon}.svg`), words]);
}

/** Runs hypridle, and starts it again if it ends (the desktop restarted) or its watcher is stuck. */
function watchPresence(onChange: (presence: Presence) => void): () => void {
  const watchers = new Watchers();
  const folder = mkdtempSync(join(tmpdir(), "deepwork-"));
  const conf = join(folder, "hypridle.conf");
  writeFileSync(conf, HYPRIDLE_CONF);
  let stopped = false;
  let child: ReturnType<typeof run> = null;
  const start = () => {
    if (stopped) return;
    watchers.restarted();
    onChange(watchers.now); // until it says otherwise, assume you're here
    child = run(["hypridle", "-c", conf]);
    if (!child) return void setTimeout(start, 60_000);
    void eachLine(child.stdout, (line) => {
      const maybeStuck = watchers.hear(line, Date.now());
      onChange(watchers.now);
      if (maybeStuck) setTimeout(() => watchers.stuck && child?.kill(), 1000);
    }).then(() => setTimeout(start, 2000));
  };
  start();
  return () => {
    stopped = true;
    child?.kill();
    rmSync(folder, { recursive: true, force: true });
  };
}

const NEEDED = {
  "notify-send": "no alarm can be shown", busctl: "alarms can't be closed", hypridle: "it can't tell when you're away",
  "pw-play": "alarms have no sound", "xdg-open": "notifications can't open this page",
};

/** The Plasma desktop. `page` is the address of the tracker's page. */
export const plasma = (page: string): Desktop => ({
  notify, say, play, watchPresence,
  // Through systemd, because the tracker's own service can't see your home, and your browser needs it.
  open: (where) => void run(["systemd-run", "--user", "--quiet", "--collect", "xdg-open", `${page}#${where}`]),
  problems: () => Object.entries(NEEDED).filter(([name]) => !Bun.which(name)).map(([name, so]) => `${name} isn't installed, so ${so}.`),
});

/** For computers without a desktop, and for the tests: does nothing. */
export const none: Desktop = {
  notify: () => ({ answer: Promise.resolve(null), close() {} }),
  say() {},
  play() {},
  open() {},
  problems: () => [],
  watchPresence: () => () => {},
};
