# The smallest phone version worth having

22 December 2026. Topic: question 7.

How I know each thing:

- **READ**: I opened the source (document, source code, release notes) and it says this.
- **MEASURED**: I ran it here today, on Linux, with Chromium 158.0.8127.107 and Firefox 161.0.1.
- **RECALLED**: from memory, not checked.
- **INFERRED**: my conclusion from the facts next to it.

No phone was available. Nothing below was tried on a real iPhone or Android phone. Section 7 lists what to try on the user's phone before trusting it.


## 1. Short answer

**Build one web page, served by the tracker that already runs on the desktop, and add it to the phone's home screen.** It covers all four needs (pause/resume, free timers, current state, quick capture), works on both iPhone and Android, and needs no store, no developer account and no extra service.

1. **Reaching it:** one command on the desktop, `sudo tailscale serve --bg 8787`. It gives the page an HTTPS address that only the user's own devices can open. No firewall port to open. The ready-made NixOS option (`services.tailscale.serve`) does not fit this case (section 2.3).
2. **No signal:** the page opens from a copy on the phone, saves every tap on the phone first, and sends it when the desktop answers. My prototype is 162 lines with no packages (109 on the phone, 53 on the server). It lost nothing and counted nothing twice in every test I made (section 5).
3. **The main limit, on iPhone:** taps made without signal leave the phone only when the user opens the page again. iOS has no way for a web page to send later on its own.
4. **It cannot ring every 20 minutes with the screen off.** No phone web page can, on either system. Keep the eye alarm on the computers, which is where the screen time is.
5. **Being on the tailnet is not enough protection.** Any web page open in one of the user's browsers can post to the tracker unless the server checks two headers. I planted a fake entry this way in both Chromium and Firefox. About ten lines on the server stop it (section 6.2).
6. **One permanent cost:** HTTPS publishes the desktop's Tailscale name and the tailnet's name in public logs, for good. If the present name is not fine in public, rename the machine first.

Later, if one-press pause from the lock screen turns out to matter: an iOS Shortcut or an Android tile that calls the same address. Everything else in section 4 can be left out.


## 2. Reaching the desktop

### 2.1 Tailscale on the phone

| Question | Answer | Source |
| --- | --- | --- |
| Cost | Personal plan: 0 USD, "free forever", unlimited user devices, up to 6 users | READ, [pricing page](https://tailscale.com/pricing) |
| Battery | "A known issue", most often caused by using an exit node. The issue has been open since November 2021. Staff said in May 2024 that a phone connected all day usually shows 5-10% of battery use, and in October 2025 that battery work "hasn't been prioritized in years" | READ, [docs, checked by them in March 2026](https://tailscale.com/docs/reference/troubleshooting/mobile/battery-drains), [#3363](https://github.com/tailscale/tailscale/issues/3363), [#17439](https://github.com/tailscale/tailscale/issues/17439) |
| Turning itself on (iPhone) | "VPN On Demand" can connect when an address ending in `.ts.net` is opened. A user reports that it then stays on | READ, [docs](https://tailscale.com/docs/features/client/ios-vpn-on-demand), [#17157](https://github.com/tailscale/tailscale/issues/17157) |
| Another VPN on the phone | iOS and Android allow one active VPN at a time. Tailscale and, say, Mullvad's own app cannot run together | READ, [docs](https://tailscale.com/docs/reference/faq/other-vpns) |
| Logging in again | Every 180 days by default. Can be turned off per device | READ, [docs](https://tailscale.com/docs/features/access-control/key-expiry) |
| Tailscale's own servers are down | Devices already connected keep working | READ, [docs](https://tailscale.com/docs/reference/coordination-server-down) |

The battery figures are staff estimates and user reports, not measurements.

**What this means for the design:** because taps are saved on the phone, Tailscale does not have to be on all day. If the battery cost annoys the user, he can switch it off; the desktop just hears about his taps later.

### 2.2 `tailscale serve`

All READ, in the [Serve docs](https://tailscale.com/docs/features/tailscale-serve), the [HTTPS docs](https://tailscale.com/docs/how-to/set-up-https-certificates) and the source of version 1.106.3, which is the one in the pinned nixpkgs.

- **What it does:** takes `https://<machine>.<tailnet>.ts.net`, handles the certificate, and passes requests to `http://127.0.0.1:8787`.
- **It survives reboots.** With `--bg` Tailscale remembers it.
- **Certificates renew themselves.** Tailscale checks every hour and renews at two thirds of the lifetime or when Let's Encrypt says so. Let's Encrypt shortens certificates from 90 to 64 days on [10 February 2027](https://letsencrypt.org/2026/10/07/64-day-certs.html); nothing to do.
- **Public names.** "Machine names and your tailnet DNS name will be published on a public ledger." The log cannot be erased. Access stays private; only the names are public.
- **Renaming has a side effect.** Changing the machine's Tailscale name also changes the name used for `ssh` between the machines. An alias in the SSH config fixes that.
- **No firewall hole needed.** Tailscale answers these connections itself, before they reach the machine's network stack ([netstack.go line 1321](https://github.com/tailscale/tailscale/blob/v1.106.3/wgengine/netstack/netstack.go#L1321)). Its own access rules are still applied first ([wrap.go line 1214](https://github.com/tailscale/tailscale/blob/v1.106.3/net/tstun/wrap.go#L1214)). So no port has to be opened for it.
- **It tells the server who is asking.** It adds `Tailscale-User-Login` (the account's email) and `X-Forwarded-For` (the device's tailnet address), and removes any copy the caller tried to send. Tagged devices get no login header.
- **Unix sockets work as a target but need root, and hide the original name** (`Host` becomes `localhost`). Use the plain port.
- **Never `tailscale funnel`.** It is the same command with one word changed, and it publishes to the whole internet. The first-time consent page offers both; leave Funnel off. The server can also refuse any request carrying `Tailscale-Funnel-Request`.

### 2.3 The NixOS option does not fit

The pinned nixpkgs has `services.tailscale.serve` ([tailscale-serve.nix](https://github.com/NixOS/nixpkgs/blob/4d32be5ef474bfdd57d7074c70e61e1f029b62af/nixos/modules/services/networking/tailscale-serve.nix)). READ: it only configures "Tailscale Services", a different feature. Those require a machine with a tag: "You cannot use a device authenticated with a user account as a Service host" ([docs, October 2026](https://tailscale.com/docs/features/tailscale-services)). Tagging the desktop would take the user's identity away from it. Passing a hand-written config file does not help either: the command it runs is "services-only", in the source's own words.

Use the command once, by hand. If it should live in the NixOS config, this does the same (not tested here):

```nix
systemd.services.tracker-on-tailnet = {
  after = [ "tailscaled.service" ];
  wants = [ "tailscaled.service" ];
  wantedBy = [ "multi-user.target" ];
  serviceConfig.Type = "oneshot";
  script = ''
    ${pkgs.tailscale}/bin/tailscale serve --bg 8787
  '';
};
```

### 2.4 Plain HTTP over the tailnet: not enough

A tailnet address or name is not a "secure context". The rule accepts only `https`, `127.0.0.0/8`, `::1` and `localhost` ([W3C](https://w3c.github.io/webappsec-secure-contexts/#is-origin-trustworthy), READ). The traffic is encrypted, but the browser does not know that.

MEASURED in Chromium 158:

| Feature | `127.0.0.1` | `http://name.ts.net` | `http://100.x.y.z` |
| --- | --- | --- | --- |
| Service worker (opening without signal) | yes | **no** | **no** |
| Saved copy of the page (`caches`) | yes | **no** | **no** |
| Ask to keep storage (`persist`) | yes | **no** | **no** |
| `crypto.randomUUID` | yes | **no** | **no** |
| Keep the screen on | yes | **no** | **no** |
| Notifications | can ask | **always denied** | **always denied** |
| localStorage, IndexedDB | yes | yes | yes |

Without HTTPS the page cannot open without signal, which is one of the needs. So HTTPS is required, and the public names come with it. The other ways to get HTTPS (an own certificate authority installed on the phone, or a bought domain) cost more than a neutral machine name.


## 3. A web app on the home screen

### 3.1 What it can and cannot do

State on 22 December 2026: Safari 27.3 (14 December) and Chrome 159 on Android. I read the release posts for Safari [27.0](https://webkit.org/blog/18325/webkit-features-for-safari-27-0/), [27.2](https://webkit.org/blog/18515/webkit-features-for-safari-27-2/) and [27.3](https://webkit.org/blog/18661/webkit-features-for-safari-27-3/): nothing new for background work or push.

| Need | iPhone (added to the home screen) | Android (Chrome) |
| --- | --- | --- |
| Opens with no signal | yes | yes |
| Keeps what was tapped | yes, exempt from Safari's 7-day deletion ([WebKit](https://webkit.org/tracking-prevention/)) | yes |
| Sends later with the page closed | **no** ([caniuse](https://caniuse.com/background-sync): "no" up to 27.3) | yes, optional. Chrome tries 3 times: at once, then after about 5 and 15 minutes ([source](https://chromium.googlesource.com/chromium/src/+/main/content/public/browser/background_sync_parameters.cc)) |
| Right elapsed time after the screen was off | yes, if computed from the saved start time | same |
| Ring at a set time on its own | **no** | **no** |
| Ring because the desktop asks (Web Push) | yes, through Apple's servers | yes, through Google's servers |
| Buttons inside a notification | **no** | yes |
| Number on the icon | only after allowing notifications | **no** |
| Keep the screen on | yes, since [iOS 18.4](https://webkit.org/blog/16574/webkit-features-in-safari-18-4/) | yes |
| Lock screen, Action button, quick tile | only through Shortcuts | only through another app |

Sources for the rows without a link: [MDN's compatibility data](https://github.com/mdn/browser-compat-data) of today, READ.

### 3.2 Can the page ring every 20 minutes with the screen off?

**No, on both systems.**

- **iPhone:** a WebKit engineer at Apple: "When you lock the screen or home out of Safari, our processes get suspended shortly after" ([bug 207256](https://bugs.webkit.org/show_bug.cgi?id=207256), 2020, READ). A suspended page runs no timers.
- **Android:** Chrome freezes a page 1 minute after it goes to the background; it was 5 minutes before [Android 139, August 2025](https://groups.google.com/a/chromium.org/g/blink-dev/c/NXZ_aTNzR2w) (READ).
- **Scheduled notifications for web pages do not exist.** Chrome tried and stopped: "The development of Notification Triggers API […] has ended" ([Chrome docs](https://developer.chrome.com/docs/web-platform/notification-triggers), READ). Safari never had it.

What could ring: the phone's own clock app, a push from the desktop (needs internet, Apple or Google in the middle), or a native app. None is needed for the first version: the alarm protects his eyes from the computer's screen, and the computers can ring themselves.

### 3.3 Web Push, for later

READ in WebKit's posts on [push](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/) and [Declarative Web Push](https://webkit.org/blog/16535/meet-declarative-web-push/), and in [RFC 8291](https://www.rfc-editor.org/rfc/rfc8291.txt).

- Needs HTTPS, the home-screen install (iPhone), a tap by the user to allow it, and a key pair on the server. No Apple developer account.
- Every push goes through Apple or Google. The text is encrypted for the phone. They still see when and how much: "The timing and length of communication cannot be hidden from the push service."
- A push every 20 minutes would hand a third party a log of his working hours.
- Declarative push (Safari 18.4 and later) needs no service worker; Chrome does not support it.

### 3.4 Traps to design around

1. **Answer from the saved copy first, not from the network.** A user on iOS 26.6.2 got a blank page when opening an installed app offline, because its service worker asked the network first and waited ([report, September 2026](https://github.com/DuarteSantos8/openGym/issues/274), READ; one project, but the cause was found and fixed). With Tailscale this is more likely: the VPN can be up while the desktop is unreachable, so requests hang instead of failing. MEASURED with a server that accepts and never answers: my page was usable in 34 ms.
2. **Open the icon once while connected.** The home-screen app has its own storage, separate from Safari ([WebKit](https://webkit.org/tracking-prevention/), READ). What Safari saved does not count.
3. **Use IndexedDB for the taps, not localStorage.** Chromium writes localStorage to disk up to 5 seconds late. MEASURED, killing the browser after a tap, 6 tries each:

   | Killed after | localStorage kept | IndexedDB kept |
   | --- | --- | --- |
   | 0 s | 0 of 6 | 6 of 6 |
   | 1 s | 1 of 6 | 6 of 6 |
   | 6 s | 6 of 6 | 6 of 6 |

   Chrome on Android also saves when the user leaves the app (READ in its source), so the risk there is smaller, but a crash would still lose a tap.
4. **Do not trust `navigator.onLine`.** It says "online" with Tailscale off. The only proof is an answer from the desktop within 5 seconds.
5. **iPhone in Lockdown Mode: no offline.** WebKit switches off service workers, the page cache, IndexedDB and push there ([WebKit source](https://github.com/WebKit/WebKit/blob/main/Source/WTF/Scripts/Preferences/UnifiedWebPreferences.yaml), READ). The site would have to be excluded in Lockdown Mode's settings.
6. **Android, "Install" in Chrome talks to Google.** Chrome sends the address of the app's description file (which contains the tailnet name), the app's name, its icons and the Android version to a Google server that builds the app package. "This feature cannot be disabled" ([source](https://chromium.googlesource.com/chromium/src/+/main/chrome/browser/android/webapk/webapk_installer.cc), READ). No entries are sent. Give the app a neutral name. "Create shortcut" in Chrome, or Firefox for Android, avoids it.
7. **Android 17 has a new "local network" permission.** Google's definition excludes VPNs but also lists Tailscale's address range ([docs](https://developer.android.com/privacy-and-security/local-network-definition)). In the Android 17 source, only the phone's own address counts as local on a VPN, so it should not matter (READ). If the page times out in Chrome, look at the permission "Nearby devices".
8. **Firefox with the strictest DNS setting cannot find `.ts.net` names** ([bug 2058229](https://bugzilla.mozilla.org/show_bug.cgi?id=2058229), open, READ).


## 4. The alternatives, ranked

| | Effort | Without signal | Privacy | Upkeep | Verdict |
| --- | --- | --- | --- | --- | --- |
| **1. Web page on the home screen** | small: about 110 lines on the phone | opens, saves, sends when opened again | names public; Google sees the app's name on Android if "installed" | low | **build this** |
| **2. iOS Shortcut / Android "HTTP Shortcuts"** | very small, no code | iPhone: fails with an error. Android: partly | good | low | later, for one-press pause |
| **3. ntfy (own server)** | medium: another service | not for control | Android fine; iPhone needs ntfy.sh, Google and Apple | medium | only if the phone must ring |
| **4. KDE Connect "Run Command"** | small | no | good | has broken before | no |
| **5. SSH from the phone** | small | no | good | an SSH key on the phone | no |
| **6. Native app** | large | full | best | high | no |

**2. Shortcuts.** On iPhone, "Get Contents of URL" can send a POST with a JSON body ([Apple](https://support.apple.com/guide/shortcuts/apd58d46713f/ios), iOS 27 guide, READ). A shortcut can start from Control Center, the Action button, a Home Screen widget, a tap on the phone's back, Siri or the Watch, and an NFC tag can run one without asking ([Apple](https://support.apple.com/guide/shortcuts/apdfbdbd7123/ios), READ). It cannot save a tap for later by itself, and it shows no state.
On Android, [HTTP Shortcuts](https://http-shortcuts.rmy.ch/advanced) (free, MIT license, version 4.10.0 of November 2026) adds home screen buttons and a quick-settings tile. Its "Wait for connection when offline" keeps the request together with the time and id of the tap, but only if the phone has no network at all, not if just the tailnet is unreachable, and it gives up after 5 tries (READ in its source).

**3. ntfy.** Good at ringing, not at control. On Android the phone app keeps its own connection to the user's server, no Google. On iPhone a self-hosted server must forward a notice through ntfy.sh, Google and Apple; it carries only a message number and a scrambled topic name, and without it delivery "can take hours" ([docs](https://docs.ntfy.sh/config/#ios-instant-notifications), READ).

**4. KDE Connect.** Attractive because Plasma has it. Against it, all READ:
- No state on the phone, no saving without signal.
- The Android app stopped working over Tailscale in version 1.35 and was fixed in 1.35.3, February 2026 ([bug 515707](https://bugs.kde.org/show_bug.cgi?id=515707)). It needs the computer's address typed in by hand.
- On iPhone, being "unresponsive in the background is more or less intended" ([README](https://github.com/KDE/kdeconnect-ios)).
- `programs.kdeconnect.enable` in NixOS opens ports 1714-1764 on every network, unless `openFirewall = false`.

**5. SSH.** Shortcuts has "Run Script Over SSH", HTTP Shortcuts has the same. It needs no HTTPS and no public names, if `sshd` already listens on the tailnet. But a mistake in setup gives a phone a full shell on the desktop, and it covers one need of four.

**6. Native app.** iPhone: with a free account the app expires after 7 days and must be rebuilt ([Apple](https://developer.apple.com/support/compare-memberships/), READ), and building needs a Mac (RECALLED). Android: installing outside a store stays possible, by cable (ADB) without changes, or through a one-time setup with a 24-hour wait once the new developer checks reach his country in 2027 ([Google](https://developer.android.com/developer-verification/guides/faq), READ).


## 5. Working without signal, and merging

### 5.1 What is stored and sent

Every tap is one small record. It is never edited, only added:

```json
{ "id": "0b7c…", "at": 1797952964025, "type": "pause", "block": "5e1a…" }
```

- `id`: made on the phone, random (`crypto.randomUUID()`).
- `at`: when he tapped, not when it was sent.
- `type`: `start`, `pause`, `resume`, `stop` or `note` (a captured thought).
- `block`: which timer it is about. For `start`, its own id.

The phone sends all waiting records together, plus its own clock: `POST /api/events` with `{ dev, sent, events }`. The desktop writes down those it has not seen and answers with the ids it now holds. **The phone deletes only the ids in that answer.** If the answer is lost, the phone sends again and the desktop recognises the ids. Sending twice is harmless, so nothing has to be sent exactly once.

The desktop must keep the ids with the data, so that a repeat is still recognised after a restart.

The official `Idempotency-Key` header does the same for whole requests, but it is still a draft ([version 09, 21 November 2026](https://www.ietf.org/archive/id/draft-ietf-httpapi-idempotency-key-header-09.html), READ). An id per record is simpler here.

**When the phone tries:** after each tap, on opening, on coming back to the page, when the network returns, and every 10 seconds while something is waiting. 5 seconds limit per try.

### 5.2 Two devices, one timer

The state is never stored. It is always computed from the list of records, sorted by time. Same records, same result, in whatever order they arrived.

1. `start` and `resume` close whatever was running. One thing at a time.
2. `pause` and `stop` name their block. If that block is not the one running, nothing happens.
3. **There is no "toggle" request.** A repeated or late toggle flips the state the wrong way.
4. Notes and tags belong to the block, not to its times. A late record can change the minutes, never the words. When it does, show it: "cooking: 60 → 40 min, corrected by the phone".

The whole rule, used by both the server and the page:

```js
export function fold(events) {
  const seen = new Map();
  for (const e of events) if (!seen.has(e.id)) seen.set(e.id, e);
  const list = [...seen.values()]
    .sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1));
  const blocks = new Map();
  let running = null; // { block, since }
  const close = (at) => {
    if (running)
      blocks.get(running.block).spans.push([running.since, at]);
    running = null;
  };
  for (const e of list) {
    const b = blocks.get(e.block);
    if (e.type === "start" && !b) {
      close(e.at);
      blocks.set(e.block,
        { label: e.label, kind: e.kind, spans: [], done: false });
      running = { block: e.block, since: e.at };
    } else if ((e.type === "pause" || e.type === "stop") && b) {
      if (running?.block === e.block) close(e.at);
      if (e.type === "stop") b.done = true;
    } else if (e.type === "resume" && b && !b.done
               && running?.block !== e.block) {
      close(e.at);
      running = { block: e.block, since: e.at };
    }
  }
  return { running, blocks: Object.fromEntries(blocks) };
}
```

(The version I tested is written slightly longer, with the same rules.)

### 5.3 What I tested

All MEASURED here.

| Test | Result |
| --- | --- |
| 200,000 random days on two devices, each replayed in 3 random orders with 30% of records repeated | same result every time, no overlapping blocks |
| Lost answers (20%), 1 to 6 taps: "toggle" requests | wrong final state in **35%** of runs |
| The same with named pause/resume and ids | wrong in **0%** |
| Real page: opened with the server off, 4 taps, page closed, server back, first two answers lost | 3 sends, 5 records on the server, 5 different ids, right state |
| Browser killed right after a tap, 5 times | 5 of 5 taps kept |
| Late pause from the phone, for a time 30 minutes before he started something else at the desk | the old block shortened from 60 to 40 min, the new one untouched |
| Phone clock 47 minutes ahead | block counted as the true 20 min, ended at the right time |

### 5.4 Wrong phone clocks

Each send carries the phone's clock (`sent`). The desktop compares it with its own. If they differ by more than 60 seconds, it moves the records by the difference and keeps the original time next to it. [Segment](https://www.twilio.com/docs/segment/connections/spec/common.md) uses the same formula for its phone data (READ). A record can never be later than the moment it arrives.

This is a safety net. Phones set their clocks from the network. I found no study of how many are wrong. It fails in one case: the clock was corrected between the tap and the sending.

Compute elapsed time from saved clock times. The browser's other clock (`performance.now()`) stops while the device sleeps ([WebKit bug 225610](https://bugs.webkit.org/show_bug.cgi?id=225610), open, READ).

### 5.5 What the user sees without signal

- The same page, with the state as of the last contact plus his own taps since.
- One line under the timer: "up to date", or "not connected, last seen 13:05, 2 waiting to send".
- If a tap could not be saved: "NOT KEPT", in red. Never pretend.
- On the desktop: "phone last heard at 13:05", because the desktop may be showing a timer he already paused.

### 5.6 A conflict with the fixed Inbox of 9

A captured thought may arrive when the Inbox already holds 9, and the phone cannot know that without signal. **Refusing it would lose the thought.** Accept it, show "Inbox 10/9" on the board, and block adding from the desk until he is back at 9. This bends the rule in one place, on purpose.


## 6. Security

### 6.1 Who can reach the server

The server listens on `127.0.0.1` only. Tailscale Serve is the only way in from outside the machine.

| Who | Reaches it? | What stops them |
| --- | --- | --- |
| The internet, the home Wi-Fi | no | listening on `127.0.0.1` |
| His other tailnet devices | yes, by default all of them | the tailnet policy, 6.3 |
| **Any web page open in his browsers** | **yes, to write blindly** | checking `Host` and `Origin`, 6.2 |
| Other accounts on the desktop | yes, through `127.0.0.1` | a firewall rule, 6.4 |
| Someone holding his unlocked phone | yes | 6.5 |

### 6.2 Other web pages: the real risk

A page he visits can tell his browser to send a form to `http://127.0.0.1:8787` or to the `.ts.net` address. The browser is on his machine and on his tailnet, so the request arrives. The address is no secret: the certificate logs list it.

**Browsers now block part of this, not all of it.** Chrome since version 142 and [Firefox since 153](https://www.firefox.com/en-US/firefox/153.0/releasenotes/) (July 2026) ask before a public page may contact the local network ([Chrome status](https://chromestatus.com/feature/5152728072060928), READ). Tailscale's range counts as local. Safari has it in its source, switched off. But the specification says it plainly: "Chromium only applies LNA restrictions to iframe navigations currently", and sites "should not rely on" browsers for this ([spec](https://wicg.github.io/local-network-access/), READ).

MEASURED, with a page the browser was told to treat as public:

| What the hostile page did | Chromium 158 | Firefox 161 |
| --- | --- | --- |
| `fetch` to the tracker | blocked by the browser | held for permission |
| Image, embedded frame | blocked by the browser | not tried |
| **A form that sends the whole page there** | **arrived, fake entry saved** | **arrived, fake entry saved** |
| The same form, with the check below | refused (403) | refused (403) |

**DNS rebinding** is the second trick: the page's own name starts pointing at `127.0.0.1`. The browser then believes the tracker *is* that page. MEASURED in Chromium: it could read everything and write. The request had a matching `Origin` and `Host` (both the attacker's name) and no `Sec-Fetch-Site`. So the common shortcut "accept if Origin equals Host", which [Go's built-in protection](https://github.com/golang/go/blob/master/src/net/http/csrf.go) also uses as its fallback, lets it through. Only a fixed list of allowed names stops it. Over HTTPS the trick fails anyway, because Tailscale has no certificate for other names.

The check, tested against every case above:

```js
const ORIGINS = ["http://127.0.0.1:8787",
                 "https://desk.example.ts.net"]; // fixed list
const HOSTS = ORIGINS.map((o) => new URL(o).host);

function refuse(req) {
  const h = (name) => req.headers.get(name);
  if (!HOSTS.includes(h("host") ?? "")) return "host";
  if (req.method === "GET") return null; // GET changes nothing
  const origin = h("origin"), site = h("sec-fetch-site");
  if (origin !== null && !ORIGINS.includes(origin)) return "origin";
  if (site !== null && site !== "same-origin") return "site";
  if (!(h("content-type") ?? "").startsWith("application/json"))
    return "type";
  return null;
}
```

- `same-site` must be refused too. All machines of one tailnet count as the same site, because `ts.net` is on the [public suffix list](https://publicsuffix.org/list/public_suffix_list.dat) (READ). For the same reason, `SameSite` cookies would not protect against a page on another of his machines.
- Requests without these headers (a Shortcut, `curl`) pass. A browser cannot leave them out of such a post.
- Never send `Access-Control-Allow-Origin`.
- Send with every answer: `X-Content-Type-Options: nosniff`, `Cross-Origin-Resource-Policy: same-origin`, `Content-Security-Policy: default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'`.
- Show notes and labels as text, never as HTML.
- If the page ever uses a WebSocket, check `Origin` there too.

### 6.3 Is the tailnet enough, or is a token needed?

**No token in the first version.** Two cheap checks do the job:

1. For requests on the `.ts.net` name, require `Tailscale-User-Login` to be his own login. This refuses tagged devices, devices shared by other people, and Funnel. Do not write the header to a log; it is his email.
2. Let the phone reach only this one port. By default every device reaches every other ([docs](https://tailscale.com/docs/reference/examples/acls), READ). In the tailnet policy file, with his real addresses:

```json
{
  "hosts": {
    "desk":   "100.64.0.1",
    "laptop": "100.64.0.2",
    "phone":  "100.64.0.3"
  },
  "grants": [
    { "src": ["desk", "laptop"],
      "dst": ["desk", "laptop"], "ip": ["*"] },
    { "src": ["phone"],
      "dst": ["desk"], "ip": ["tcp:443"] }
  ],
  "tests": [
    { "src": "phone",
      "accept": ["desk:443"],
      "deny": ["desk:22", "laptop:22"] },
    { "src": "laptop", "accept": ["desk:22"] }
  ]
}
```

This replaces the existing rules, so anything else he uses the tailnet for must be added. The `tests` part matters: Tailscale refuses the file if the phone could still reach SSH. I could not confirm from the docs that a file with only `grants` drops the "allow everything" default; the tests would catch it.
Do not put a tag on the phone. It would lose his login, and the docs advise against tagging phones.

The device's address (`X-Forwarded-For`, set by Tailscale) can name the device in each record, with nothing to set up on the phone.

### 6.4 Other accounts on the desktop

Any account on the machine can open `127.0.0.1:8787` and claim any header. Going through the `.ts.net` address does not help: Tailscale identifies the *machine*, so another local account would be stamped with his login (READ in the source, not tried).

A firewall rule can keep the port for one account, but **root must be allowed too**, because Tailscale connects to the tracker as root. The alternatives are a random token in the page's address, as Jupyter does, or asking the kernel which account opened each connection, which is what the tracker does (`src/guard.ts`).

### 6.5 A lost phone

Before: a screen lock, and "device approval" turned on in Tailscale (free on all plans). Without it, a removed phone that is still logged in can join again without asking ([docs](https://tailscale.com/docs/features/access-control/device-management/how-to/remove), READ).

After:

1. Tailscale admin console → Machines → the phone → Remove. It "will immediately lose connection to all resources".
2. Sign that phone out of the account used to log in to Tailscale.
3. Erase it with Apple's or Google's find-my-phone page.
4. If fake entries came in, delete the records of that device after that time. Each record names its device.

What a finder could see: today's timers and project names. So the page should fetch only today, never the history or the notes.

Optional, for someone who does not want to trust Tailscale itself: [Tailnet Lock](https://tailscale.com/docs/features/tailnet-lock) (included in the Personal plan), so that no device joins without a signature from one of his.


## 7. The first phone version

### 7.1 The pieces

1. **On the server**, next to the desktop page: `GET /api/state` (today's records), `POST /api/events`, and five small files. The check from 6.2 in front of everything.
2. **`fold.js`**, shared by the server, the desktop page and the phone page.
3. **The page**, one screen:
   - what is running and for how long, with one large Pause/Resume button
   - up to 6 buttons with the latest free timers (cooking, dishes…), and a field for a new one
   - a field "a thought" with a Keep button; it lands in the Inbox
   - the status line from 5.5
4. **`sw.js`**: answers from the saved copy, then refreshes it. 14 lines. It never touches `/api`.
5. **IndexedDB**, two drawers: taps waiting, and the desktop's last answer.
6. **Icon and app description** with a neutral name. PNG icons of 192 and 512 pixels for Chrome.
7. **`sudo tailscale serve --bg 8787`** on the desktop.
8. **In Tailscale's admin console:** decide on the machine's name first, then turn on HTTPS, leave Funnel off, turn on device approval, paste the policy.

The tracker must run without anybody logged in at the desktop (a system service, or a user service with lingering on). Until the desktop is up again, the phone just keeps saving.

### 7.2 Try this on the real phone before trusting it

1. Open the address, add it to the home screen, open it once from the icon.
2. Airplane mode. Close the app fully. Open it from the icon: it must appear.
3. Tap Start, Pause, and keep a thought. Close it fully. Open it again: still "3 waiting".
4. Airplane mode off. Open it: "up to date", and the desktop shows the times of the taps, not of the sending.
5. Turn Tailscale off but keep the internet on. Open it: it must appear at once, not hang.
6. Start a timer on the phone, pause it at the desk, look at the phone again.
7. Leave it unused for 10 days, then repeat step 2 (iPhone: this checks the 7-day exemption).
8. Compare a day's battery with Tailscale on and off.

### 7.3 What waits

| Later | Only if |
| --- | --- |
| One-press Pause and Resume (iOS Shortcut, Android tile), sending `pause` without a block, meaning "whatever is running at this time" | opening the page proves too slow |
| "I stopped earlier": a pause with a time he picks | he often forgets a kitchen timer |
| Sending in the background (Android only) | the phone is Android and late records bother him |
| Web Push ("still cooking?") | he wants to be told, and accepts Apple or Google in between |
| Board, tags, calendar on the phone | he asks for it after some weeks of use |
| NFC tag in the kitchen, ntfy, KDE Connect, native app | probably never |


## 8. Avoid

- "Toggle" requests.
- Plain HTTP over the tailnet, for the phone.
- A service worker that asks the network first.
- `localStorage` for taps.
- Accepting a request because `Origin` equals `Host`.
- `tailscale funnel`.
- Tagging the desktop or the phone, just to make a NixOS option or a policy fit.
- Playing silence or keeping the screen on to make the page ring.
- Opening the KDE Connect ports on every network.
- Writing captured thoughts into the notes vault. It is closed most of the time, and a file written there blocks its next opening.


## 9. What I could not confirm

1. **Anything on a real phone.** All tests ran on desktop Linux. iOS and Android behaviour comes from documents, source code and other people's reports.
2. **Tailscale's real battery cost** on his phone. Only staff estimates and complaints exist.
3. **`tailscale serve` itself, end to end.** It wasn't tried here. The firewall and header behaviour is READ in the source.
4. **Whether a policy with only `grants` removes the default "allow all".** The `tests` section guards against it.
5. **Android 17 and tailnet addresses in Chrome.** The source says no permission is needed. I found no report either way.
6. **Installing from a private address in Chrome on Android.** The request carries the icons and the description itself, so Google's server should not need to reach the page. One [2018 report](https://groups.google.com/a/chromium.org/g/chromium-discuss/c/ebh9p7M7P5o) says it works.
7. **How many phones have wrong clocks.** No study found.
8. **IndexedDB reliability on iPhone.** Safari 27.0 fixed a bug where one page could block another's saves for a long time. A developer reported in December 2026 that it sometimes fails to open after closing the app. That is why the page must say when a tap was not kept.


## 10. Questions for the user

1. iPhone or Android, and which browser? Is Lockdown Mode (iPhone) or Advanced Protection (Android) on?
2. May the desktop's present Tailscale name be public forever, or should it get another one first?
3. Does the phone use another VPN?
4. Can a kitchen timer and a work block run at the same time? I assumed not: starting one ends the other.


## 11. Files

The prototype was evidence, not the product, and isn't in this repository.

- `fold.js`, `server.js`, `public/`: the prototype.
- `sim.js`: random days on two devices, and lost answers.
- `t-offline.js`, `t-hang.js`, `t-killapp.js`, `t-kill.js`, `t-clock.js`: no signal, hanging network, sudden kill, wrong clock.
- `t-hostile.js`, `t-firefox.js`, `t-rebind.js`, `t-http.js`: hostile pages, rebinding, plain HTTP.
