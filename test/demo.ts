// demo.ts: the page with two invented months in it, to look at. Your data isn't touched. bun run demo
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { commandFrom } from "../src/commands";
import { none } from "../src/desktop";
import { serve } from "../src/server";
import { Store } from "../src/store";
import { MINUTE } from "../src/timeline";
import { Tracker } from "../src/tracker";
import { randomFrom } from "./random";

export async function demo(port: number) {
  const store = new Store(join(mkdtempSync(join(tmpdir(), "deepwork-demo-")), "DeepWork"), "desktop");
  let ahead = 0; // the clock runs through the past while the months are invented, and then it's now
  let tell = (_: { idleSince: number | null; watching: boolean }) => {};
  const tracker = new Tracker(store, { ...none, watchPresence: (f) => { tell = f; return () => {}; } }, () => Date.now() + ahead);
  const go = (command: object) => tracker.do(commandFrom(command));
  const random = randomFrom(4);
  const card = (title: string, more: object = {}) => { go({ do: "card", title, ...more }); return tracker.cards().at(-1)!.id; };
  const DAY = 24 * 60 * MINUTE;
  const midnight = new Date().setHours(0, 0, 0, 0);
  const jobs = [["Thesis", "writing chapter 2", "deep", "LaTeX"], ["Thesis", "reading papers", "deep", "statistics"], ["Website", "programming the shop", "deep", "TypeScript"], ["Statistics exam", "practice problems", "deep", "statistics"], ["Website", "answering email", "shallow", ""]] as const;
  for (let day = 45; day >= 1; day--) {
    const at = (minutes: number) => { ahead = midnight - day * DAY + minutes * MINUTE - Date.now(); };
    if (new Date(midnight - day * DAY).getDay() === 0) continue;
    for (let hour = 0; hour < 3 + random(4); hour++) {
      const [project, detail, depth, skill] = jobs[random(5)]!;
      at(9 * 60 + hour * 65); go({ do: "start", depth, project, detail });
      const session = tracker.state().running!.id;
      if (random(3) === 0) { at(9 * 60 + hour * 65 + 20); go({ do: "pause" }); at(9 * 60 + hour * 65 + 24); go({ do: "resume", session }); }
      if (random(5) === 0) { at(9 * 60 + hour * 65 + 35); go({ do: "stop", session }); }
      at(9 * 60 + hour * 65 + 61); go({ do: "note", session, text: `Did: ${detail}, part ${random(9) + 1}. Next: read it again`, skill, stuck: !!skill && random(4) === 0 });
      store.record({ at: Date.now() + ahead, zone: -360, device: "desktop", kind: "eyes", rested: random(4) > 0 });
    }
    at(19 * 60); go({ do: "start", mode: "free", detail: ["cooking", "dishes", "cleaning"][random(3)] });
    at(19 * 60 + 25 + random(30)); go({ do: "stop", session: tracker.state().running!.id });
    if (random(2)) { const id = card(["Fix the menu", "Outline of chapter 2", "Send the invoice", "Problem set 3", "Read Ericsson 1993"][random(5)]!, { column: "deep", project: jobs[random(4)]![0] }); go({ do: "move", card: id, to: "done" }); }
  }
  ahead = 0;
  tell({ idleSince: null, watching: false }); tracker.tick();
  const due = (days: number) => new Date(midnight + days * DAY).toISOString().slice(0, 10);
  card("Write the methods section", { column: "deep", project: "Thesis", detail: "writing chapter 2", due: due(9) });
  card("Chapter 5 problems", { column: "deep", project: "Statistics exam", detail: "practice problems", due: due(2) });
  card("Answer the shop's email", { column: "shallow", project: "Website", detail: "answering email" });
  card("Clean the kitchen", { column: "shallow" });
  for (const title of ["Ask Ana for the dataset", "Buy batteries", "Idea: a map of the shop's visitors"]) card(title);
  card("Hand in the first draft", { column: "later", project: "Thesis", due: due(30) });
  setInterval(() => tracker.tick(), 1000);
  return { tracker, server: await serve(tracker, { port, uid: process.getuid!() }) };
}

if (import.meta.main) {
  const { server } = await demo(5521);
  console.log(`Invented data at ${server.url}  Stop it with Ctrl+C.`);
}
