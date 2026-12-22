// main.ts: the "deepwork" command. Without a word after it, it lists what it can do.
import { mkdirSync } from "node:fs";
import { backUp } from "./backup";
import { readConfig } from "./config";
import { plasma } from "./desktop";
import { install, uninstall } from "./install";
import { writePages } from "./report";
import { serve } from "./server";
import { Store } from "./store";
import { sync, takeIn } from "./sync";
import { duration, nameOf, Tracker, type State } from "./tracker";

const config = readConfig();
const page = `http://127.0.0.1:${config.port}/`;
const [word = "help", ...words] = process.argv.slice(2);

const HELP = `deepwork open             the page
deepwork toggle           pause, or resume (this is what the hotkey does)
deepwork add "a thought"  a new card in the inbox
deepwork status           what's running
deepwork sync             bring this computer and the other together
deepwork restart          after an update, or a change in ~/.config/deepwork.env
deepwork install          set it up in your account, or repair it
deepwork uninstall        remove it. Your data stays.`;

/** Asks the tracker that's running. */
async function ask<T>(path: string, body?: object): Promise<T> {
  const options = body && { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };
  const response = await fetch(page + path, options).catch(() => null);
  if (!response) throw new Error("The tracker isn't running. Start it with: deepwork restart");
  const answer = await response.json();
  if (!response.ok) throw new Error(answer.problem);
  return answer as T;
}

/** Runs until it's stopped. systemd starts it when you log in. */
async function run() {
  mkdirSync(config.folder, { recursive: true, mode: 0o700 });
  const store = new Store(config.folder, config.device);
  const tracker = new Tracker(store, plasma(page));
  await serve(tracker, { port: config.port, uid: process.getuid!() });
  console.log(`Running at ${page} with ${config.folder}, as "${config.device}".`);

  let changed = true;
  tracker.onChange(() => (changed = true));
  const safely = async (what: string, work: () => unknown) => {
    try { await work(); } catch (problem) { console.error(`${what}:`, problem); } // the alarms go on, whatever happens
  };
  const everyMinute = () => {
    if (changed) void safely("pages", () => writePages(tracker));
    changed = false;
    void safely("backup", () => backUp(config.folder, tracker.state().today));
  };
  everyMinute();
  setInterval(() => void safely("tick", () => tracker.tick()), 1000);
  setInterval(everyMinute, 60_000);

  for (const signal of ["SIGTERM", "SIGINT"] as const) {
    process.on(signal, () => {
      tracker.finish();
      setTimeout(() => process.exit(0), 300); // time for its notifications to close
    });
  }
}

try {
  switch (word) {
    case "serve": await run(); break;
    case "open": Bun.spawn(["xdg-open", page]); break;
    case "toggle": console.log((await ask<{ said: string }>("api/do", { do: "toggle" })).said); break;
    case "add": console.log((await ask<{ said: string }>("api/do", { do: "card", title: words.join(" ") })).said); break;
    case "status": {
      const { running, paused, eyes, problems } = await ask<State>("api/state");
      console.log(running ? `Running: ${nameOf(running)}, ${duration(running.worked)}` : "Nothing is running.");
      for (const s of paused) console.log(`Paused: ${nameOf(s)}, ${duration(s.worked)}`);
      console.log(eyes.here ? `Next eye alarm in ${duration(eyes.in)}.` : "Nobody at the computer.");
      for (const p of problems) console.log(`Problem: ${p.file ? `${p.file}, line ${p.line}: ` : ""}${p.text}`);
      break;
    }
    case "sync":
      if (!config.peer) throw new Error("There's no other computer in ~/.config/deepwork.env (DEEPWORK_PEER).");
      await sync(config.folder, config.device, config.peer);
      console.log("Both computers have everything.");
      break;
    case "take-in": takeIn(config.folder, config.device); break; // the other computer asks for this, after it sent something
    case "restart": await Bun.spawn(["systemctl", "--user", "restart", "deepwork"]).exited; break;
    case "install": await install(config); break;
    case "uninstall": await uninstall(); break;
    default: console.log(HELP);
  }
} catch (problem) {
  console.error(problem instanceof Error ? problem.message : problem);
  process.exit(1);
}
