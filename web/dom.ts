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

// ---- What you're typing ----------------------------------------------------------------------
//
// The page draws itself again whenever something changes, and that must never cost you a word. So a
// form with a name remembers what's typed in it, and the next copy of that form gets it back.

const typed = new Map<string, Map<string, string>>(); // the form's name, the field's name, the text

export function remembers<T extends HTMLFormElement>(name: string, form: T): T {
  form.dataset.name = name;
  for (const field of form.elements as unknown as Iterable<HTMLInputElement>) {
    const text = typed.get(name)?.get(field.name);
    if (text === undefined) continue;
    if (field.type === "radio") field.checked = field.value === text;
    else if (field.type === "checkbox") field.checked = text === "on";
    else field.value = text;
  }
  form.addEventListener("input", (e) => {
    const field = e.target as HTMLInputElement;
    const fields = typed.get(name) ?? new Map<string, string>();
    typed.set(name, fields.set(field.name, field.type === "checkbox" ? (field.checked ? "on" : "") : field.value));
  });
  return form;
}
export const isTyped = (name: string) => typed.has(name);
export const forget = (name: string) => typed.delete(name);

/** Draws a part of the page, and puts back the cursor and how far down you had scrolled. */
export function keepingYourPlace(draw: () => void) {
  const was = document.activeElement as HTMLInputElement | null;
  const reachable = () => [...document.querySelectorAll<HTMLInputElement>("main button, main input, main textarea, main select, main summary, main a")];
  const [place, count, form, name] = [was ? reachable().indexOf(was) : -1, reachable().length, was?.form?.dataset.name, was?.name];
  const [start, end] = [was?.selectionStart ?? null, was?.selectionEnd ?? null];
  const scrolled = [...document.querySelectorAll("[data-scrolls]")].map((e) => e.scrollTop);
  draw();
  document.querySelectorAll("[data-scrolls]").forEach((e, i) => { e.scrollTop = scrolled[i] ?? 0; });
  if (place < 0 || was!.isConnected) return;
  const same = form ? document.querySelector<HTMLInputElement>(`form[data-name="${CSS.escape(form)}"] [name="${CSS.escape(name ?? "")}"]`) : null;
  const next = same ?? (reachable().length === count ? reachable()[place] : undefined);
  next?.focus({ preventScroll: true });
  if (same && start !== null) same.setSelectionRange(start, end);
}

/** Asks for the page to be drawn again, with what's known now. */
export const redraw = () => dispatchEvent(new Event("redraw"));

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
