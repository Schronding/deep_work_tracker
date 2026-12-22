// A whole day in a real browser: cards, dragging, an hour, a pause, the note, Done, and the month.
// It needs Chromium:  CHROMIUM=$(nix build --no-link --print-out-paths nixpkgs#chromium)/bin/chromium bun test
import { afterAll, beforeAll, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { none } from "../src/desktop";
import type { Presence } from "../src/presence";
import { serve } from "../src/server";
import { Store } from "../src/store";
import { Tracker } from "../src/tracker";

const browser = process.env.CHROMIUM || Bun.which("chromium") || Bun.which("brave-origin");
const PORT = 5599;
const folder = mkdtempSync(join(tmpdir(), "deepwork-test-"));
let ahead = 0;
let tracker: Tracker;
let server: Awaited<ReturnType<typeof serve>>;
let page: { navigate(url: string): Promise<void>; evaluate<T>(code: string): Promise<T>; click(selector: string): Promise<void>; type(text: string): Promise<void>; press(key: string): Promise<void>; close(): void };
const rang: string[] = [];

/** Lets time pass, second by second. The last line sends the page the new time. */
const wait = (minutes: number) => {
  for (let i = 0; i < minutes * 60; i++) { ahead += 1000; tracker.tick(); }
  tracker.do({ do: "quiet", minutes: 0 });
};
/** Waits until the page says so, and fails with what it said instead. */
async function until(code: string, wanted: unknown = true) {
  let got: unknown;
  for (let i = 0; i < 60; i++) {
    got = await page.evaluate(code);
    if (JSON.stringify(got) === JSON.stringify(wanted)) return;
    await Bun.sleep(50);
  }
  expect(got).toEqual(wanted);
}
const cards = (column: string) => `[...document.querySelectorAll(".column.${column} .card .title")].map((x) => x.textContent)`;
const button = (words: string) => page.evaluate(`[...(document.querySelector("dialog[open]") ?? document).querySelectorAll("button, summary")].find((b) => b.textContent.startsWith(${JSON.stringify(words)}) && b.offsetParent).click()`);
const fill = (name: string, text: string) => page.evaluate(`(() => { const f = [...(document.querySelector("dialog[open]") ?? document).querySelectorAll("[name=${name}]")].find((x) => x.offsetParent); f.value = ${JSON.stringify(text)}; f.dispatchEvent(new Event("input", { bubbles: true })); })()`);
const drag = (title: string, to: string) => page.evaluate(`(() => {
  const data = new DataTransfer();
  const card = [...document.querySelectorAll(".card")].find((c) => c.querySelector(".title").textContent === ${JSON.stringify(title)});
  const event = (type) => new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: data });
  card.dispatchEvent(event("dragstart")); document.querySelector(${JSON.stringify(to)}).dispatchEvent(event("dragover")); document.querySelector(${JSON.stringify(to)}).dispatchEvent(event("drop")); })()`);
const add = async (title: string) => { await page.click(".capture input"); await page.type(title); await page.press("Enter"); await until(`document.querySelector(".capture input").value`, ""); };

beforeAll(async () => {
  if (!browser) return;
  ahead = new Date().setHours(9, 0, 0, 0) - Date.now(); // nine in the morning, so the day fits in one day
  const presence = (tell: (p: Presence) => void) => { tell({ idleSince: null, watching: false }); return () => {}; };
  tracker = new Tracker(new Store(join(folder, "data"), "desktop"), { ...none, play: (s) => void rang.push(s), watchPresence: presence }, () => Date.now() + ahead);
  server = await serve(tracker, { port: PORT, uid: process.getuid!() });
  page = new (Bun as unknown as { WebView: new (o: object) => typeof page }).WebView({ backend: { type: "chrome", path: browser, argv: ["--no-sandbox"] }, width: 1400, height: 900 });
  await page.navigate(`http://127.0.0.1:${PORT}/`);
}, 30_000);
afterAll(() => { page?.close(); server?.stop(true); rmSync(folder, { recursive: true, force: true }); });

test.skipIf(!browser)("a day with the tracker", async () => {
  // Thoughts go to the inbox. A title is text, even if it looks like code.
  await until(`document.querySelector("#start") !== null`);
  for (const title of ["Write article 1", "<img src=x onerror=document.body.remove()>", "Old plan", "Other plan"]) await add(title);
  await until(cards("inbox"), ["Write article 1", "<img src=x onerror=document.body.remove()>", "Old plan", "Other plan"]);
  await until(`document.querySelectorAll(".inbox .slot").length`, 5);

  // Dragging. The fourth card doesn't fit in Deep work: it changes places with one.
  for (const title of ["<img src=x onerror=document.body.remove()>", "Old plan", "Other plan"]) { await drag(title, ".column.deep"); await until(`${cards("deep")}.includes(${JSON.stringify(title)})`); }
  await drag("Write article 1", ".column.deep");
  await until(`document.querySelector("dialog[open] h2")?.textContent`, "Deep work is full");
  await page.evaluate(`[...document.querySelectorAll("dialog button")].find((b) => b.textContent === "Old plan").click()`);
  await until(cards("deep"), ["<img src=x onerror=document.body.remove()>", "Write article 1", "Other plan"]);
  await until(cards("inbox"), ["Old plan"]);

  // Its tags, from its own window.
  await button("Write article 1");
  await fill("project", "Blog"); await fill("detail", "writing article 1");
  await button("Save");
  await until(`document.querySelector("dialog").open`, false);

  // An hour on it, with an interruption.
  await page.evaluate(`[...document.querySelectorAll(".card")].find((c) => c.textContent.startsWith("Write article 1")).querySelector(".start").click()`);
  await until(`document.querySelector("#timer .name")?.textContent`, "Blog: writing article 1");
  wait(10);
  await until(`document.querySelector("#face").textContent.split(":")[0] >= 44 && document.querySelector("#face").textContent.split(":")[0] <= 45`);

  // Half a thought is typed while the board draws itself again, a minute later and with a new card.
  await page.click(".capture input"); await page.type("Half a tho");
  wait(1); tracker.do({ do: "card", title: "From somewhere else", column: "inbox", project: "", detail: "", due: "", link: "" });
  await until(`${cards("inbox")}.includes("From somewhere else")`);
  await page.type("ught"); await page.press("Enter");
  await until(`${cards("inbox")}.includes("Half a thought") && document.activeElement.name === "title" && document.activeElement.value === ""`);
  await page.type("next");
  await until(`document.querySelector(".capture input").value`, "next");
  await page.evaluate(`(() => { const f = document.querySelector(".capture input"); f.value = ""; f.dispatchEvent(new Event("input", { bubbles: true })); f.blur(); })()`);

  await button("Pause");
  await until(`document.querySelector(".paused span")?.textContent`, "Paused: Blog: writing article 1, 11 min");
  wait(4);
  await button("Resume");
  await until(`document.querySelector("#timer .kind")?.textContent`, "Deep work");
  wait(44.2);
  expect(rang).toContain("hour-done");
  expect(rang.filter((s) => s === "look-away").length).toBe(2);

  // The 5 minutes: what you did, the skill, and that you got stuck.
  await until(`document.querySelector("#timer .kind")?.textContent`, "5 minutes to rest and write");
  await page.click("#timer textarea"); await page.type("Did: the outline. ");
  wait(6); // the 5 minutes end in the middle of the sentence
  await page.type("Next: the ending");
  await until(`document.querySelector("#timer textarea")?.value`, "Did: the outline. Next: the ending");
  await until(`document.querySelector("#face").textContent`, "0:00");
  await fill("skill", "rhetoric");
  await page.evaluate(`document.querySelector("#timer [name=stuck]").click()`);
  await button("Save");
  await until(`document.querySelector("#log .said")?.textContent`, "Did: the outline. Next: the ending");
  wait(6);

  // A free timer.
  await until(`document.querySelector("#start") !== null`);
  await fill("detail", "dishes");
  await page.evaluate(`document.querySelector("#start [value=shallow]").click()`);
  await button("Free timer");
  await until(`document.querySelector("#timer .name")?.textContent`, "dishes");
  wait(20);
  await button("Finish");
  await until(`document.querySelector("#start") !== null`);

  // The page opened in the middle of a rest: something else can start, and an unsaved note is kept.
  tracker.do({ do: "start", mode: "hour", depth: "shallow", project: "", detail: "email", card: "" });
  wait(55.1);
  await page.navigate(`http://127.0.0.1:${PORT}/?again`);
  await until(`document.querySelector("#timer .kind")?.textContent`, "5 minutes to rest and write");
  await fill("text", "half a note");
  await button("Start something else");
  await until(`document.activeElement?.closest("form")?.id`, "start");
  await page.type("tea"); await button("Free timer");
  await until(`document.querySelector("#timer .name")?.textContent`, "tea");
  await until(`[...document.querySelectorAll("#log .soon")].map((x) => x.textContent)`, ["Your note isn't saved yet"]);
  await page.evaluate(`document.querySelector("#log .soon").closest("button").click()`);
  await until(`document.querySelector("dialog textarea").value`, "half a note");
  await button("Save");
  await until(`document.querySelectorAll("#log .soon").length`, 0);
  await button("Finish");
  await until(`document.querySelector("#timer .kind")?.textContent`, "5 minutes to rest and write"); // they aren't over yet
  wait(6);
  await until(`document.querySelector("#start") !== null`);

  // Done, by mistake; undone; done.
  await drag("Write article 1", ".column.done");
  await until(`document.querySelector(".count b").textContent`, "1");
  await button("Undo");
  await until(`document.querySelector(".count b").textContent`, "0");
  await drag("Write article 1", ".column.done");
  await until(`document.querySelector(".column.done li")?.textContent`, "Write article 1");

  // The calendar: a deadline becomes a card.
  await page.evaluate(`location.hash = "calendar"`);
  await until(`document.querySelector(".day.today") !== null`);
  await page.evaluate(`document.querySelector(".day.today .number").click()`);
  await fill("title", "Hand it in"); await button("Add");
  await until(`document.querySelector(".day.today .due")?.textContent`, "Hand it in");
  await page.evaluate(`document.querySelector(".day.today .due").click()`);
  await until(`document.querySelector("dialog [name=title]")?.value`, "Hand it in");
  await fill("project", "Blog"); await button("Save");
  await until(`document.querySelector(".day.today .due")?.title`, "Blog");

  // The month says what happened.
  await page.evaluate(`location.hash = "month"`);
  await until(`[...document.querySelectorAll(".tile b")].map((b) => b.textContent)`, ["55 min", "1", "1", "0%"]);
  await until(`document.querySelectorAll(".strokes i.finished").length`, 1);
  await until(`[...document.querySelectorAll(".share summary span")].map((x) => x.textContent)`, ["No project", "Blog"]);
  await until(`document.querySelector("#month").textContent.includes("rhetoric")`);
  await page.evaluate(`(() => { const t = document.querySelector(".review textarea"); t.value = t.value + "a good month"; })()`);
  await button("Save the review");
  await until(`document.querySelector("#toast").textContent`, "Saved.");

  // Everything is still there after a reload, and after the tracker starts again from its files.
  await page.navigate(`http://127.0.0.1:${PORT}/?again`);
  await until(cards("inbox"), ["Old plan", "From somewhere else", "Half a thought", "Hand it in"]);
  expect(new Tracker(new Store(join(folder, "data"), "desktop"), none, () => Date.now() + ahead).cards()).toEqual(tracker.cards());
}, 40_000);

test.skipIf(!browser)("the server: strangers, other methods and odd requests", async () => {
  const at = (path: string, options: RequestInit = {}) => fetch(`http://127.0.0.1:${PORT}${path}`, options);
  expect((await at("/api/state", { headers: { origin: "https://evil.example" } })).status).toBe(403);
  expect((await at("/api/do", { method: "POST", body: `{"do":"pause"}` })).status).toBe(403); // a form can send text, not JSON
  const json = { method: "POST", headers: { "Content-Type": "application/json" } };
  expect((await at("/api/do", { ...json, body: "{" })).status).toBe(400);
  expect((await at("/api/do", { ...json, body: `{"do":"dance"}` })).status).toBe(409);
  expect((await at("/api/month?m=../../etc")).status).toBe(409);
  expect((await at("/../src/main.ts")).status).toBe(404);
  expect((await at("/")).headers.get("content-security-policy")).toContain("default-src 'self'");
});
