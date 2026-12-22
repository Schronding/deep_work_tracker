// Who may talk to the tracker: you, from its own page or the terminal. Nobody else.
import { describe, expect, test } from "bun:test";
import { ownerOf, refuse, type House } from "../src/guard";

const house: House = { port: 5520, uid: 1000, phoneName: "desk.example.ts.net", phoneLogin: "me@example.com" };
// As the kernel writes it: port 5520 is 1590 in hexadecimal, 50000 is C350, 50001 is C351, 50002 is C352.
const list = `  sl  local_address rem_address   st tx_queue rx_queue tr tm->when retrnsmt   uid  timeout inode
   0: 0100007F:1590 00000000:0000 0A 00000000:00000000 00:00000000 00000000  1000        0 1 1
   4: 0100007F:1590 0100007F:C351 01 00000000:00000000 00:00000000 00000000  1000        0 5 1
   1: 0100007F:C350 0100007F:1590 01 00000000:00000000 00:00000000 00000000  1000        0 2 1
   2: 0100007F:C351 0100007F:1590 01 00000000:00000000 00:00000000 00000000  1100        0 3 1
   3: 0100007F:C352 0100007F:1590 01 00000000:00000000 00:00000000 00000000     0        0 4 1`;

const visit = (port: number, headers: Record<string, string> = {}, method = "GET") =>
  refuse({ method, address: "127.0.0.1", port, headers: new Headers({ host: "127.0.0.1:5520", ...headers }) }, house, list);
const json = { "content-type": "application/json" };

describe("which account", () => {
  test("yours comes in, another account on the same computer doesn't", () => {
    expect(visit(50000)).toBeNull();
    expect(visit(50001)).toBe("another account"); // and not fooled by our own side of its connection
    expect(visit(50002)).toBe("another account"); // root, without coming from the phone
    expect(visit(50003)).toBe("another account"); // not in the kernel's list at all
  });
  test("another account can't hide behind your port number by coming from 127.0.0.2", () => {
    // Yours is first in the list: 127.0.0.1:50000. Theirs is 127.0.0.2:50000, open at the same time.
    const both = `${list}\n   9: 0200007F:C350 0100007F:1590 01 00000000:00000000 00:00000000 00000000  1100        0 9 1`;
    const from = (address: string) => refuse({ method: "GET", address, port: 50000, headers: new Headers({ host: "127.0.0.1:5520" }) }, house, both);
    expect([from("127.0.0.1"), from("127.0.0.2")]).toEqual([null, "another address"]);
    expect(ownerOf(50000, 5520, both.split("\n").reverse().join("\n"))).toBe(1000); // whichever comes first
  });
  test("the real kernel list is read the same way", async () => {
    const server = Bun.serve({ port: 0, hostname: "127.0.0.1", fetch: (req, s) => new Response(String(ownerOf(s.requestIP(req)!.port, s.port!))) });
    expect(Number(await (await fetch(server.url)).text())).toBe(process.getuid!());
    server.stop(true);
  });
});

describe("web pages in your browser", () => {
  test("the tracker's own page may ask; other sites may not", () => {
    expect(visit(50000, { ...json, origin: "http://127.0.0.1:5520", "sec-fetch-site": "same-origin" }, "POST")).toBeNull();
    expect(visit(50000, { ...json, origin: "https://evil.example" }, "POST")).toBe("another site");
    expect(visit(50000, { ...json, origin: "null" }, "POST")).toBe("another site");
    expect(visit(50000, { "sec-fetch-site": "cross-site" })).toBe("another site");
    expect(visit(50000, { "sec-fetch-site": "same-site" })).toBe("another site"); // another port of 127.0.0.1
  });
  test("a site that points its own name at 127.0.0.1 is turned away", () => {
    expect(visit(50000, { host: "evil.example:5520" })).toBe("unknown host");
    expect(visit(50000, { host: "127.0.0.1:80" })).toBe("unknown host");
  });
  test("a form can't post", () => {
    expect(visit(50000, { "content-type": "text/plain" }, "POST")).toBe("not JSON");
    expect(visit(50000, json, "POST")).toBeNull(); // the command line
  });
});

describe("the phone", () => {
  const phone = { host: "desk.example.ts.net", "tailscale-user-login": "me@example.com" };
  test("comes in through Tailscale (root) with your login", () => {
    expect(visit(50002, phone)).toBeNull();
    expect(visit(50002, { ...phone, ...json, origin: "https://desk.example.ts.net" }, "POST")).toBeNull();
  });
  test("nobody else does", () => {
    expect(visit(50002, { ...phone, "tailscale-user-login": "guest@example.com" })).toBe("another login");
    expect(visit(50002, { host: phone.host })).toBe("another login");
    expect(visit(50001, phone)).toBe("another account"); // an account here pretending to be Tailscale
    expect(refuse({ method: "GET", address: "127.0.0.1", port: 50002, headers: new Headers(phone) }, { port: 5520, uid: 1000 }, list)).toBe("unknown host"); // phone not set up
  });
});
