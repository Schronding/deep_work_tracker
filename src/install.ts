// install.ts: sets the tracker up in your account. No admin rights, and nothing outside your home:
//
//   ~/.local/bin/deepwork                          the command
//   ~/.config/systemd/user/deepwork.service        starts it when you log in, and again if it fails
//   ~/.local/share/applications/deepwork.desktop   the app in the menu, and its hotkeys
//   ~/.config/deepwork.env                         this computer's settings
//   ~/.local/state/deepwork/                       links to notify-send and hypridle, from nixpkgs
//
// Running it again repairs everything, and never touches your data or your settings.
import { chmodSync, existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { backupsOf } from "./backup";
import { CONFIG_FILE, CONFIG_TEXT, type readConfig } from "./config";

const HOME = homedir();
const PROGRAM = join(import.meta.dir, "..");
const SHIM = join(HOME, ".local/bin/deepwork");
const UNITS = join(HOME, ".config/systemd/user");
const ENTRY = join(HOME, ".local/share/applications/deepwork.desktop");
const TOOLS = join(HOME, ".local/state/deepwork");
const SYSTEM = "/run/current-system/sw/bin";

/** Programs it needs, and the package in nixpkgs that has them. */
const PACKAGES = { "notify-send": "libnotify", hypridle: "hypridle", rsync: "rsync" };

/** NixOS keeps this path when it updates bun; the real one would disappear. */
const bun = existsSync(`${SYSTEM}/bun`) ? `${SYSTEM}/bun` : process.execPath;

async function run(...command: string[]) {
  const child = Bun.spawn(command, { stdout: "ignore", stderr: "inherit" });
  if ((await child.exited) !== 0) throw new Error(`This didn't work: ${command.join(" ")}`);
}

function write(path: string, text: string) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
}

export async function install(config: ReturnType<typeof readConfig>) {
  // notify-send and hypridle, if the system doesn't have them. The links keep them from being cleaned up.
  const folders: string[] = [];
  for (const [program, name] of Object.entries(PACKAGES)) {
    if (existsSync(`${SYSTEM}/${program}`)) continue;
    folders.push(join(TOOLS, name, "bin"));
    if (existsSync(join(TOOLS, name, "bin", program))) continue; // from last time, so a repair works offline
    console.log(`Getting ${name} from nixpkgs...`);
    mkdirSync(TOOLS, { recursive: true });
    await run("nix", "build", `nixpkgs#${name}`, "--out-link", join(TOOLS, name));
  }
  const path = [...folders, SYSTEM].join(":");

  if (!existsSync(CONFIG_FILE)) write(CONFIG_FILE, CONFIG_TEXT);
  write(SHIM, `#!/bin/sh\nPATH="${path}:$PATH" exec ${bun} "${PROGRAM}/src/main.ts" "$@"\n`);
  chmodSync(SHIM, 0o755);
  for (const folder of [config.folder, backupsOf(config.folder)]) mkdirSync(folder, { recursive: true, mode: 0o700 });

  write(join(UNITS, "deepwork.service"), `[Unit]
Description=Deep Work tracker
PartOf=graphical-session.target
After=graphical-session.target
StartLimitIntervalSec=0

[Service]
ExecStart=${bun} "${PROGRAM}/src/main.ts" serve
Environment="PATH=${path}"
Restart=on-failure
RestartSec=5
# It sees nothing of your home folder but its own data and program.
ProtectHome=tmpfs
BindPaths=%t "${config.folder}" "${backupsOf(config.folder)}"
BindReadOnlyPaths="${PROGRAM}" "${CONFIG_FILE}" -"${TOOLS}"
ProtectSystem=strict
PrivateTmp=yes
NoNewPrivileges=yes

[Install]
WantedBy=graphical-session.target
`);
  // Copying needs your SSH key, so it runs apart from the tracker, and only where there's a peer.
  write(join(UNITS, "deepwork-sync.service"), `[Unit]
Description=Deep Work: bring the two computers together

[Service]
Type=oneshot
ExecStart="${SHIM}" sync
`);
  write(join(UNITS, "deepwork-sync.timer"), `[Unit]
Description=Deep Work: bring the two computers together

[Timer]
OnActiveSec=20
OnUnitInactiveSec=60

[Install]
WantedBy=graphical-session.target
`);

  write(ENTRY, `[Desktop Entry]
Type=Application
Name=Deep Work
Comment=Board, timers and eye alarm
Exec=${SHIM} open
Icon=${PROGRAM}/web/icons/clock.svg
Categories=Office;
X-KDE-Shortcuts=Meta+F12
Actions=toggle;

[Desktop Action toggle]
Name=Pause or resume
Exec=${SHIM} toggle
X-KDE-Shortcuts=Pause,Meta+Space
`);
  await hotkeys();

  await run("systemctl", "--user", "daemon-reload");
  await run("systemctl", "--user", "enable", "--quiet", "deepwork.service");
  await run("systemctl", "--user", "restart", "deepwork.service");
  await run("systemctl", "--user", ...(config.peer ? ["enable", "--quiet", "--now"] : ["disable", "--quiet", "--now"]), "deepwork-sync.timer");

  for (let i = 0; i < 50; i++) {
    if (await fetch(`http://127.0.0.1:${config.port}/api/state`).then((r) => r.ok, () => false)) {
      console.log(`
It's running: http://127.0.0.1:${config.port}/
  Meta+F12             opens it
  Pause or Meta+Space  pauses and resumes, from any window
Your data is in ${config.folder}. Backups, one a day: ${backupsOf(config.folder)}`);
      return;
    }
    await Bun.sleep(200);
  }
  throw new Error("It didn't start. The reason is in: journalctl --user -u deepwork -n 30");
}

/** Plasma reads new hotkeys only at login, unless something registers with the same name. */
async function hotkeys() {
  const call = (method: string) =>
    Bun.spawn(["busctl", "--user", "call", "org.kde.kglobalaccel", "/kglobalaccel", "org.kde.KGlobalAccel", method, "as", "4", "deepwork.desktop", "", "Deep Work", ""], { stdout: "ignore", stderr: "ignore" }).exited;
  await call("doRegister");
  await call("unRegister");
}

export async function uninstall() {
  await Bun.spawn(["systemctl", "--user", "disable", "--now", "deepwork.service", "deepwork-sync.timer"], { stderr: "ignore" }).exited;
  for (const path of [SHIM, ENTRY, TOOLS, ...["deepwork.service", "deepwork-sync.service", "deepwork-sync.timer"].map((name) => join(UNITS, name))]) {
    rmSync(path, { recursive: true, force: true });
  }
  await Bun.spawn(["systemctl", "--user", "daemon-reload"]).exited;
  console.log(`Removed. Your data and its backups stay where they are, and so does ${CONFIG_FILE}.`);
}
