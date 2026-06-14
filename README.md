# Study Time

A small Chrome extension that enforces a whitelist of allowed websites during a study session. Designed as an **accountability tool, not parental control** — you can always end a session early.

## Features

- **Two modes**
  - **Timed** — defaults to 60 minutes, editable any time (before, during, or after a session).
  - **Manual** — runs indefinitely until you toggle it off.
- **Whitelist-only browsing** — during a session, every site that isn't on your list redirects to a "Study Time active" page.
- **Domain + subdomain matching** — add `wikipedia.org` and `en.wikipedia.org` is covered automatically.
- **Quick-add current site** — one-click adds the active tab's domain to the whitelist.
- **Locked whitelist during sessions** — you can remove sites mid-session, but not add new ones (a mild accountability nudge).
- **Badge countdown** — the toolbar icon shows minutes remaining (Timed) or `ON` (Manual).
- **Session log** — every session is recorded with date, start, end, duration, mode, and whether it ended early.
- **Survives restarts** — if you close Chrome mid-session, the rules and timer come back when you reopen.

## Install

### From source (unpacked)

1. Clone or download this repo.
2. Open `chrome://extensions`.
3. Enable **Developer mode** (top-right).
4. Click **Load unpacked** and select the project folder.
5. Pin the icon to the toolbar.

### From the Chrome Web Store

Coming soon.

## Usage

Click the icon to open the popup.

**To start a session**
1. Pick **Timed** or **Manual**.
2. If Timed, set the duration in minutes.
3. Add allowed sites — type a domain (`github.com`) or use **+ Add current site**.
4. Click **Start session**.

**During a session**
- Any non-whitelisted navigation lands on `blocked.html` with a live countdown.
- The popup shows time remaining (Timed) or elapsed time (Manual).
- You can remove sites from the whitelist; you can't add new ones.

**To end a session**
- Click **End session** in the popup (Timed sessions stop early; Manual sessions are stopped this way).
- Timed sessions also end automatically when the timer hits zero.

**View history**
- Click **View history** at the bottom of the popup.
- Shows totals for last 7 days and all time, plus a per-session log.

## How blocking works

At session start, the extension installs dynamic [declarativeNetRequest](https://developer.chrome.com/docs/extensions/reference/api/declarativeNetRequest) rules:

- One **block rule** (priority 1) matches all `^https?://.*` main-frame requests and redirects them to `blocked.html?from=<original-url>`.
- One **allow rule** per whitelisted domain (priority 100) uses `requestDomains` to let that domain *and all subdomains* through.

Higher priority wins, so whitelisted domains pass; everything else is redirected. All rules are removed at session end. The timer uses `chrome.alarms` so it survives the service worker sleeping.

## File structure

```
study-time/
├── manifest.json       Manifest V3 declaration
├── background.js       Service worker: state, alarms, DNR rules, badge
├── popup.html/css/js   Toolbar UI: mode, duration, whitelist, start/end
├── blocked.html/css/js Page shown when a blocked site is requested
├── history.html/css/js Session log view
└── icons/              16/32/48/128 px PNG icons
```

## Privacy

Study Time stores everything locally via [`chrome.storage.local`](https://developer.chrome.com/docs/extensions/reference/api/storage):

- Settings (mode, default duration, whitelist)
- Active session state
- Session log (last 500 entries)

No data leaves your machine. No analytics, no remote calls, no accounts.

## Permissions

| Permission | Why |
|---|---|
| `storage` | Persist settings, active session, and the log locally. |
| `declarativeNetRequest` | Install the block/allow rules that enforce the whitelist. |
| `tabs` | Read the active tab's URL for **+ Add current site**. |
| `alarms` | Schedule end-of-session and badge updates. |
| `<all_urls>` (host) | Required by `declarativeNetRequest` to redirect requests across origins. |

## Development

No build step — it's plain HTML/CSS/JS. Edit files, reload at `chrome://extensions`, and the changes apply immediately.

To package for the Chrome Web Store, zip the project root (excluding `.git/` and `.gitignore`). The store generates the CRX on its end.

## License

MIT.
