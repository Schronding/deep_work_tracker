// guard.ts: decides who may talk to the tracker.
//
// The tracker listens on 127.0.0.1, which keeps out the network but not everyone:
//   1. Other accounts on the same computer can connect to 127.0.0.1 too. Linux knows which
//      account opened each connection, so we ask it, and answer only yours.
//   2. Any web page open in your browser can send requests to 127.0.0.1, in your name.
//      Browsers say where a request comes from; only the tracker's own page may ask.
//   3. Your phone comes in through Tailscale, which runs as root on this computer and says
//      whose phone it is. That's allowed only for the login you name in the config.
import { readFileSync } from "node:fs";

export interface Visitor {
  method: string;
  headers: Headers;
  /** The other end of the connection. */
  address: string;
  port: number;
}

export interface House {
  port: number; // ours
  uid: number; // your account's number
  /** For the phone: "desktop.example.ts.net", and the Tailscale login that may use it. */
  phoneName?: string;
  phoneLogin?: string;
}

/** The account that opened the connection from 127.0.0.1:`clientPort` to our port, from the kernel's list. */
export function ownerOf(clientPort: number, ourPort: number, list = kernelList()): number | null {
  // The address too: 127.0.0.2 can use the same port number at the same time, for another account.
  const hex = (port: number) => "0100007F:" + port.toString(16).toUpperCase().padStart(4, "0");
  for (const line of list.split("\n")) {
    // "  0: 0100007F:DDB8 0100007F:1590 01 00000000:00000000 00:00000000 00000000  1000 ..."
    const columns = line.trim().split(/\s+/);
    if (columns[1] === hex(clientPort) && columns[2] === hex(ourPort)) return Number(columns[7]);
  }
  return null;
}

function kernelList(): string {
  try {
    return readFileSync("/proc/net/tcp", "utf8");
  } catch {
    return "";
  }
}

/** Null if this visitor may come in. Otherwise, why not. */
export function refuse(visitor: Visitor, house: House, list?: string): string | null {
  const host = visitor.headers.get("host") ?? "";
  const here = [`127.0.0.1:${house.port}`, `localhost:${house.port}`];
  const viaPhone = !!house.phoneName && host === house.phoneName;
  // A page can give its own name our address ("DNS rebinding"); then the Host is the wrong name.
  if (!here.includes(host) && !viaPhone) return "unknown host";

  const origin = visitor.headers.get("origin");
  const ours = viaPhone ? `https://${host}` : `http://${host}`;
  if (origin !== null && origin !== ours) return "another site";
  const site = visitor.headers.get("sec-fetch-site");
  if (site !== null && site !== "same-origin" && site !== "none") return "another site";
  // A form on another page can send text, but not JSON, without the browser asking us first.
  if (visitor.method !== "GET" && !visitor.headers.get("content-type")?.startsWith("application/json")) return "not JSON";

  if (visitor.address !== "127.0.0.1") return "another address";
  const owner = ownerOf(visitor.port, house.port, list);
  if (viaPhone) {
    if (owner !== 0) return "another account";
    return visitor.headers.get("tailscale-user-login") === house.phoneLogin ? null : "another login";
  }
  return owner === house.uid ? null : "another account";
}
