// dom.ts: small helpers to build the page and talk to the tracker.

type Child = Node | string | number | null | undefined | false;

/** el("p.note", { onclick: ... }, "text", ...) makes <p class="note">. Text is always text, never HTML. */
export function el<T extends HTMLElement = HTMLElement>(what: string, props: Record<string, unknown> = {}, ...children: Child[]): T {
  const [tag, ...classes] = what.split(".");
  const node = document.createElement(tag!) as T;
  if (classes.length) node.className = classes.join(" ");
  for (const [name, value] of Object.entries(props)) {
    if (value === undefined || value === false || value === null) continue;
    if (name in node && !["list", "form", "style"].includes(name)) (node as unknown as Record<string, unknown>)[name] = value;
    else node.setAttribute(name, value === true ? "" : String(value));
  }
  node.append(...children.filter((c) => c !== null && c !== undefined && c !== false).map(String2Node));
  return node;
}
const String2Node = (c: Child) => (c instanceof Node ? c : String(c));

export const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

/** Asks the tracker to do something. Shows what it says, or why it can't. Returns whether it worked. */
export async function send(command: object, undo?: { label: string; command: object }): Promise<boolean> {
  try {
    const response = await fetch("/api/do", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(command) });
    const answer = await response.json();
    toast(answer.said ?? answer.problem, !response.ok, undo);
    return response.ok;
  } catch {
    toast("The tracker isn't answering. In a terminal: deepwork restart", true);
    return false;
  }
}

let hiding: ReturnType<typeof setTimeout>;
export function toast(text: string, problem = false, undo?: { label: string; command: object }) {
  const button = undo && el("button", { onclick: () => send(undo.command) }, undo.label);
  $("toast").replaceChildren(el(`div${problem ? ".problem" : ""}`, {}, text, button));
  clearTimeout(hiding);
  hiding = setTimeout(() => $("toast").replaceChildren(), undo || problem ? 8000 : 3000);
}

/** Opens the dialog with this inside. Escape, or a click outside, closes it. */
export function openDialog(...content: Child[]) {
  const dialog = $<HTMLDialogElement>("dialog");
  dialog.replaceChildren(el("div.inside", {}, ...content));
  dialog.onclick = (e) => { if (e.target === dialog) dialog.close(); };
  if (!dialog.open) dialog.showModal();
}
export const closeDialog = () => $<HTMLDialogElement>("dialog").close();

/** A labelled text field. */
export const field = (label: string, props: Record<string, unknown>) => el("label.field", {}, el("span", {}, label), el("input", { autocomplete: "off", ...props }));

/** What's in a form, by the names of its fields. */
export const values = (form: HTMLFormElement) => Object.fromEntries([...new FormData(form)].map(([k, v]) => [k, String(v)])) as Record<string, string>;

/** Two or more choices side by side, as radio buttons. */
export const choice = (name: string, options: [value: string, label: string][], chosen: string) =>
  el("fieldset.choice", { "aria-label": name }, ...options.map(([value, label]) => el(`label.${value}`, {}, el("input", { type: "radio", name, value, checked: value === chosen }), el("span", {}, label))));

// ---- Times ---------------------------------------------------------------------------------

const two = (n: number) => String(n).padStart(2, "0");
/** "54:07", or "3:05:00" past the hour. */
export function clockFace(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(s / 3600);
  return `${h ? `${h}:${two(Math.floor(s / 60) % 60)}` : Math.floor(s / 60)}:${two(s % 60)}`;
}
/** "2 h 5 min" */
export function long(ms: number): string {
  const m = Math.round(ms / 60_000);
  return m >= 60 ? `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ""}` : `${m} min`;
}
export const hhmm = (ms: number) => { const d = new Date(ms); return `${two(d.getHours())}:${two(d.getMinutes())}`; };
export const dayName = (day: string, options: Intl.DateTimeFormatOptions) => new Date(`${day}T12:00:00Z`).toLocaleDateString("en-GB", { ...options, timeZone: "UTC" });
export const nameOf = (s: { project: string; detail: string }) => [s.project, s.detail].filter(Boolean).join(": ") || "work without a name";
