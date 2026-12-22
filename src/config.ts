// config.ts: what's different on each computer. It's in ~/.config/deepwork.env, one NAME=value per
// line. Every line can be left out.
import { existsSync, readFileSync } from "node:fs";
import { homedir, hostname } from "node:os";
import { join } from "node:path";

export const CONFIG_FILE = join(homedir(), ".config/deepwork.env");

export const CONFIG_TEXT = `# Settings of the Deep Work tracker on this computer. After a change: deepwork restart
#
# This computer's name in the log. Don't change it later: a new name starts a new log.
#DEEPWORK_DEVICE=${device()}
# Where your data is.
#DEEPWORK_FOLDER=${join(homedir(), "DeepWork")}
#DEEPWORK_PORT=5520
# On the laptop only: the other computer's data folder, as rsync writes it.
#DEEPWORK_PEER=desktop:DeepWork
`;

function device() {
  return hostname().toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-+/, "") || "computer";
}

export function readConfig() {
  const values: Record<string, string | undefined> = {};
  if (existsSync(CONFIG_FILE)) {
    for (const line of readFileSync(CONFIG_FILE, "utf8").split("\n")) {
      const m = /^\s*(DEEPWORK_[A-Z_]+)\s*=\s*(.*?)\s*$/.exec(line);
      if (m) values[m[1]!] = m[2];
    }
  }
  const get = (name: string) => process.env[name] || values[name] || "";
  return {
    device: get("DEEPWORK_DEVICE") || device(),
    folder: get("DEEPWORK_FOLDER").replace(/^~(?=\/)/, homedir()) || join(homedir(), "DeepWork"),
    port: Number(get("DEEPWORK_PORT")) || 5520,
    peer: get("DEEPWORK_PEER"),
  };
}
