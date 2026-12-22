// server.ts: gives the browser its page, tells it what's going on, and passes on what you do there.
//
//   GET  /             the page (web/)
//   GET  /api/live     the state now, and again each time it changes
//   GET  /api/month    one month's numbers and the month before; also the deadlines
//   POST /api/do       one command, as JSON: { "do": "pause" }
import { join } from "node:path";
import { commandFrom, Refused } from "./commands";
import { addMonths } from "./days";
import { refuse, type House } from "./guard";
import { readReview, saveReview } from "./report";
import type { Tracker } from "./tracker";

const WEB = join(import.meta.dir, "../web");

const HEADERS = {
  "Content-Security-Policy": "default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
  "X-Content-Type-Options": "nosniff",
  "Cross-Origin-Resource-Policy": "same-origin",
  "Referrer-Policy": "no-referrer",
  "Cache-Control": "no-cache",
};

/** The page's files by address. app.ts and everything it uses become one script here, at the start. */
async function pageFiles(): Promise<Map<string, Response>> {
  const files = new Map<string, Response>();
  const built = await Bun.build({ entrypoints: [join(WEB, "app.ts")], target: "browser" });
  files.set("/app.js", new Response(await built.outputs[0]!.text(), { headers: { ...HEADERS, "Content-Type": "text/javascript; charset=utf-8" } }));
  for (const name of new Bun.Glob("**/*.{html,css,svg,woff2}").scanSync({ cwd: WEB })) {
    const file = Bun.file(join(WEB, name));
    files.set(name === "index.html" ? "/" : `/${name}`, new Response(await file.arrayBuffer(), { headers: { ...HEADERS, "Content-Type": file.type } }));
  }
  return files;
}

const json = (value: unknown, status = 200) => Response.json(value, { status, headers: HEADERS });

export async function serve(tracker: Tracker, house: House) {
  const files = await pageFiles();
  return Bun.serve({
    hostname: "127.0.0.1",
    port: house.port,
    async fetch(request, server) {
      const { address = "", port = 0 } = server.requestIP(request) ?? {};
      const reason = refuse({ method: request.method, headers: request.headers, address, port }, house);
      if (reason) return json({ problem: `Not allowed: ${reason}.` }, 403);
      const url = new URL(request.url);
      const month = url.searchParams.get("m") ?? "";
      const file = files.get(url.pathname);
      if (file) return file.clone();

      try {
        switch (`${request.method} ${url.pathname}`) {
          case "GET /api/state":
            return json(tracker.state());
          case "GET /api/live":
            server.timeout(request, 0); // Bun closes a quiet connection after 10 seconds; this one stays
            return live(tracker, request.signal);
          case "GET /api/done":
            return json(tracker.doneCards());
          case "GET /api/month":
            checkMonth(month);
            return json({ now: tracker.month(month), before: tracker.month(addMonths(month, -1)), deadlines: tracker.deadlines(), review: readReview(tracker.store.folder, month) });
          case "POST /api/review": {
            checkMonth(month);
            const { text, before } = (await request.json()) as { text: string; before: string };
            if (typeof text !== "string" || !saveReview(tracker.store.folder, month, text, before)) throw new Refused("The review changed somewhere else. Reload the page to see it.");
            return json({ said: "Saved." });
          }
          case "POST /api/do":
            return json({ said: tracker.do(commandFrom(await request.json())) });
        }
      } catch (problem) {
        if (problem instanceof Refused) return json({ problem: problem.message }, 409);
        if (problem instanceof SyntaxError) return json({ problem: "That isn't JSON." }, 400);
        console.error("server:", problem);
        return json({ problem: "The tracker made a mistake. The details are in: journalctl --user -u deepwork" }, 500);
      }
      return json({ problem: "There's nothing here." }, 404);
    },
  });
}

function checkMonth(month: string) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw new Refused("That isn't a month.");
}

/** Sends the state now, at every change, and every 20 seconds, so a broken connection gets noticed. */
function live(tracker: Tracker, signal: AbortSignal): Response {
  let stop = () => {};
  const body = new ReadableStream({
    start(controller) {
      const send = () => {
        try { controller.enqueue(`data: ${JSON.stringify(tracker.state())}\n\n`); } catch { stop(); }
      };
      const forget = tracker.onChange(send);
      const beat = setInterval(send, 20_000);
      stop = () => { forget(); clearInterval(beat); };
      signal.addEventListener("abort", stop);
      send();
    },
    cancel: () => stop(),
  });
  return new Response(body, { headers: { ...HEADERS, "Content-Type": "text/event-stream" } });
}
