# Jury Scoring System — Complete Settings & Customization Guide

> Part of [**IEEE VTS (Volunteer Tools Suite)**](../README.md)

This manual covers **every single setting, toggle, visual token, storage key, and Firebase option** inside `jury-scoring-system/` so volunteers can adapt it for any hackathon, pitch competition, or awards night without guessing.

---

## Table of Contents
1. [Two Entry Points Explained (`index-legacy.html` vs `index.html`)](#1-two-entry-points-explained-index-legacyhtml-vs-indexhtml)
2. [Local HTTP Server Settings (`serve.js`)](#2-local-http-server-settings-servejs)
3. [`event-config.js` — Branding (`branding`)](#3-event-configjs--branding-branding)
4. [`event-config.js` — Theme & Styling (`theme`)](#4-event-configjs--theme--styling-theme)
5. [`event-config.js` — Judges (`judges`)](#5-event-configjs--judges-judges)
6. [`event-config.js` — Teams & Participants (`teams`)](#6-event-configjs--teams--participants-teams)
7. [`event-config.js` — Criteria & Multi-Award Formulas (`criteria` & `awards`)](#7-event-configjs--criteria--multi-award-formulas-criteria--awards)
8. [`event-config.js` — Chat & Comments (`chat` & `comments`)](#8-event-configjs--chat--comments-chat--comments)
9. [`event-config.js` — System Behavior Toggles (`settings`)](#9-event-configjs--system-behavior-toggles-settings)
10. [Offline `localStorage` vs Firebase Cloud Sync (`firebase`)](#10-offline-localstorage-vs-firebase-cloud-sync-firebase)
11. [Assets, Judge Photos & `database.rules.json`](#11-assets-judge-photos--databaserulesjson)
12. [Static Deployment & Automated Tests](#12-static-deployment--automated-tests)

---

## 1. Two Entry Points Explained (`index-legacy.html` vs `index.html`)

| File | Mode | When to use it |
| :--- | :--- | :--- |
| **`index-legacy.html`** | **Single-Event Console** *(Recommended for immediate event day use)* | Driven 100% by `event-config.js`. Works completely offline (`localStorage`) or multi-device via Firebase Realtime Database. Judges pick their avatar card and score immediately with zero account signup. |
| **`index.html`** | **Multi-Event Portal** *(Firebase Auth prototype)* | Uses Firebase Auth (`js/auth.js`) and Realtime Database (`js/firebase.js`). First user to sign in auto-promotes to global `admin`; per-event roles support `oc`, `judge`, and `applicant`. Includes a top switcher button to jump to `index-legacy.html`. |

*(Tip: Both pages load `event-config.js` first so branding and theme defaults remain synchronized.)*

---

## 2. Local HTTP Server Settings (`serve.js`)

The included zero-dependency static server (`serve.js`) listens on `process.env.PORT || 8080` and restricts file reads strictly to `jury-scoring-system/`. Run with:

```bash
npm start
# Or custom port:
PORT=9090 npm start
```

Wait — no build tools are needed at all. In production you can serve the folder straight from GitHub Pages, Netlify, Vercel, or Cloudflare Pages.

---

## 3. `event-config.js` — Branding (`branding`)

Open `jury-scoring-system/event-config.js` and edit `EVENT_CONFIG.branding`:

| Key | Default / Example | Effect in `index-legacy.html` & `script.js` |
| :--- | :--- | :--- |
| `organizationName` | `"Tech Events Community"` | Appears in browser `<title>`, login welcome subtitle, and app subtitle. |
| `eventName` | `"Annual Innovation Summit 2026"` | Appears in meta description, subtitle, and startup validation logs. |
| `eventTitle` | `"Professional Jury Scoring System"` | Main login heading (`<h1>`), header title, browser `<title>`, and footer. |
| `eventSubtitle` | `"Judge Evaluation Panel"` | Secondary heading label. |
| `eventYear` | `"2026"` | Display year metadata. |
| `eventLogo` | `"./assets/images/logo.svg"` | Path or external URL to your header/login logo. |
| `showLogo` | `true` | Toggle logo visibility in header. |
| `favicon` | `"./assets/images/logo.svg"` | Browser tab icon path (`index-legacy.html` and `index.html` also default their `<link rel="icon">` to `./assets/images/logo.svg`). |
| `footerText` | `"Annual Innovation Summit"` | Footer title prefix. |
| `footerYear` | `"2026"` | Footer year label. |
| `copyrightText` | `"© 2026 Annual Innovation Summit. All rights reserved."` | Footer copyright notice. |
| `organizationWebsite` | `"https://example.org"` | Optional link target for organization footer. |

*(Also update the top switcher banner text inside `index-legacy.html` line 142 and `index.html` line 34 if you want custom bar labels.)*

---

## 4. `event-config.js` — Theme & Styling (`theme`)

`applyTheme()` in `event-config.js` injects CSS custom properties (`--primary-color`, `--gradient-start`, etc.) onto `:root` automatically on load:

| Key | Format | Effect |
| :--- | :--- | :--- |
| `primaryColor`, `primaryColorLight`, `primaryColorDark` | Hex (`#RRGGBB`) | Main buttons, active tabs, borders, and browser `meta[name="theme-color"]`. |
| `secondaryColor`, `accentColor` | Hex (`#RRGGBB`) | Secondary badges and highlights. |
| `successColor`, `dangerColor`, `warningColor`, `infoColor` | Hex (`#RRGGBB`) | Score status pills, delete buttons, and toast notifications. |
| `backgroundColor`, `lightGray`, `mediumGray`, `darkGray` | Hex (`#RRGGBB`) | Surface neutrals. |
| `useGradient` | `true` / `false` | Enables `--gradient-start` to `--gradient-end` gradient headers/cards. |
| `gradientStart`, `gradientEnd` | Hex (`#RRGGBB`) | Login and header gradient endpoints. |
| `customCSS` | CSS string (`""`) | Injected into a `<style>` tag at runtime if you want quick overrides without editing `styles.css`. |

*(Note: Splash screen `#pageLoader` in `index-legacy.html` lines 37–136 and fallback `:root` variables in `styles.css` lines 9–38 render before `event-config.js` executes — edit those if you want the initial pre-load flash to match a non-blue/indigo palette.)*

---

## 5. `event-config.js` — Judges (`judges`)

Add or remove entries in the `EVENT_CONFIG.judges` array. Each judge card renders from these fields:

| Key | Required | Notes |
| :--- | :--- | :--- |
| `id` | Yes | Unique integer (`1`, `2`, `3`...). Used as key `judge${id}_teams` in `localStorage` and `judges/${id}` in Firebase. |
| `name` | Yes | Full display name on login card, header bar, and CSV export. |
| `title` | Optional | Subtitle on login card (e.g., `"Professor"`). |
| `organization` | Optional | Company or university shown on judge card. |
| `email`, `phone`, `bio` | Optional | Profile metadata. |
| `photo` | Optional | Relative path (`"./assets/images/judges/judge1.jpg"`) or `https://` URL. |
| `icon` | Fallback | Emoji fallback displayed automatically if `photo` fails to load or is omitted. |

---

## 6. `event-config.js` — Teams & Participants (`teams`)

| Key | Default | What it controls |
| :--- | :--- | :--- |
| `numberOfTeams` | `12` | Total competing slots (`1` to `N`). Must be `>= 1`. |
| `teamPrefix` | `"Team"` | Default prefix (`"Team 1"`, `"Team 2"`...) when no custom name is given (`"Startup"`, `"Track A"`, etc.). |
| `allowCustomNames` | `true` | Allows displaying/using custom team names. |
| `customTeamNames` | `[]` | Array of `{ id: 1, name: "NeuralNav AI" }` mapping slot numbers to actual team names. |

---

## 7. `event-config.js` — Criteria & Multi-Award Formulas (`criteria` & `awards`)

### Criteria Fields (`EVENT_CONFIG.criteria`)
- `id`: Sequential criterion ID (`1`, `2`, ...).
- `name`, `description`: Shown on the scorecard.
- `minScore`, `maxScore`, `step`: Slider/input bounds and increment (e.g., `0` to `5` in `0.5` steps, or `0` to `10` in whole steps).
- `weight`: Base criterion multiplier (`1.0`).
- `icon`: Visual emoji icon shown next to criterion title.

### Awards & Weighting Rules (`EVENT_CONFIG.awards`)
Each award calculates a separate ranking from the same judge scorecards:
- `id`, `name`, `icon`, `description`, `prizeDetails`
- `color`: Card style class (`"award-gold"`, `"award-silver"`, `"award-bronze"`)
- `criteriaWeights`: Array of numeric multipliers matching the **exact length and order** of `EVENT_CONFIG.criteria`. `validateConfig()` blocks startup with an alert if counts mismatch!
- `topCount`: Number of top-ranked teams highlighted on the podium/results view (e.g., `3`).

---

## 8. `event-config.js` — Chat & Comments (`chat` & `comments`)

### `chat`
| Key | Default | Purpose |
| :--- | :--- | :--- |
| `enabled` | `true` | Enables live judge-to-judge chat (requires Firebase for multi-device sync). |
| `enableNotifications` | `true` | Unread badge counter in UI. |
| `enableBrowserNotifications` | `false` | Browser desktop notification permission prompt. |
| `enableToastNotifications` | `true` | In-app popup toasts. |
| `maxMessageLength` | `500` | Max characters per message. |
| `showTimestamps` | `true` | Displays message send time. |
| `allowFileAttachments` | `false` | Toggles file attachments flag. |

### `comments`
| Key | Default | Purpose |
| :--- | :--- | :--- |
| `enabled` | `true` | Enables per-team qualitative judge notes. |
| `requireCommentOnSave` | `false` | Forces judges to write a comment before saving scores. |
| `maxCommentLength` | `1000` | Character limit per evaluation note. |
| `allowEditComments` | `true` | Lets judges revise saved notes. |
| `showCommentsToOtherJudges` | `true` | Shares judge notes across the panel when syncing via Firebase. |

---

## 9. `event-config.js` — System Behavior Toggles (`settings`)

Every toggle inside `EVENT_CONFIG.settings`:

### Auto-Save & Persistence
| Setting | Default | Effect |
| :--- | :--- | :--- |
| `autoSaveDelay` | `1500` | Debounce delay (ms) before saving score drafts to `localStorage`. |
| `enableAutoBackup` | `true` | Enables `localStorage` score backup. |
| `backupInterval` | `300000` | Backup interval (ms, default 5 minutes). |

### Scoring Rules
| Setting | Default | Effect |
| :--- | :--- | :--- |
| `allowEditAfterSave` | `true` | Set `false` to lock a team's scorecard immediately after a judge submits it. |
| `requireAllCriteria` | `true` | Rejects saving incomplete scorecards where a criterion is still empty. |
| `showProgressIndicator` | `true` | Shows percentage/fraction of teams scored by the current judge. |
| `confirmBeforeDelete` | `true` | Prompts before deleting a team evaluation. |

### Results & Exports
| Setting | Default | Effect |
| :--- | :--- | :--- |
| `resultsRequireAllJudges` | `false` | When `false`, leaderboard computes partial panel averages cleanly even if one judge hasn't scored yet. |
| `showLiveResults` | `false` | Hides live rankings during judging until an organizer/admin toggles results reveal. |
| `allowExport` | `true` | Enables RFC 4180 CSV & JSON exports. |

### UI, Accessibility & Session Security
| Setting | Default | Effect |
| :--- | :--- | :--- |
| `enableDarkMode` | `false` | Toggles dark theme support. |
| `enableKeyboardShortcuts` | `true` | Keyboard navigation shortcuts. |
| `enablePrintMode` | `true` | Enables print-friendly scorecard styling. |
| `showScoringTips` | `true` | Displays scoring guidance callouts. |
| `animationsEnabled` | `true` | Smooth UI transitions. |
| `accessibilityMode` | `false` | Larger text and higher visual contrast. |
| `enableStatistics` | `true` | Displays scoring statistics summary. |
| `enableJudgeComparison` | `true` | Allows comparing score distributions across judges. |
| `showTimestamps` | `true` | Records and displays submission timestamps. |
| `enableAuditLog` | `true` | Tracks edits in the audit feed. |
| `sessionTimeout` | `7200000` | Idle logout timer in ms (`7200000` = 2 hours). Warns 5 minutes prior. |
| `requireLoginConfirmation` | `true` | Asks judge to confirm identity before locking session. |
| `lockJudgeAfterLogin` | `true` | Prevents switching judge avatars mid-session without signing out. |

---

## 10. Offline `localStorage` vs Firebase Cloud Sync (`firebase`)

### Offline Mode (Zero Setup Default)
Whenever `EVENT_CONFIG.firebase.apiKey` contains `"YOUR_FIREBASE_API_KEY"`, `script.js` skips Firebase initialization and stores everything locally in browser `localStorage`:
- `currentJudge` — signed-in judge ID
- `judge${id}_teams` — saved scorecards for judge `id`
- `draft_judge${id}_team${slot}` — unsaved in-progress draft

*(Reset tip: When clearing test runs on a shared judging tablet, clear browser `localStorage` in DevTools -> Application -> Local Storage.)*

### Multi-Device Cloud Mode (Firebase Realtime Database)
To sync scores live across every judge's phone and tablet:
1. Create a project in [Firebase Console](https://console.firebase.google.com) -> **Build -> Realtime Database**.
2. Paste your Web App config into `EVENT_CONFIG.firebase` in `event-config.js` (`apiKey`, `authDomain`, `databaseURL`, `projectId`, `storageBucket`, `messagingSenderId`, `appId`).
3. If also using `index.html` (Multi-Event Portal), enable **Authentication -> Email/Password** (and optionally Google sign-in). The very first account created automatically becomes global `admin` (`js/auth.js`).

---

## 11. Assets, Judge Photos & `database.rules.json`

- **Event images & judge headshots**: See [`assets/README.md`](assets/README.md) for recommended dimensions (`logo.png` 300x100px, `judges/judge*.jpg` 300x300px, SVG fallback `assets/images/logo.svg`). If judge photos are absent, `event-config.js` falls back cleanly to each judge's `icon` emoji.
- **Firebase security rules**: Paste the contents of [`database.rules.json`](database.rules.json) into **Firebase Console -> Realtime Database -> Rules** to enforce required fields on `/judges`, `/comments`, `/chat/messages`, `/users/$uid`, and `/events`.

---

## 12. Static Deployment & Automated Tests

### Deploy Anywhere
- **GitHub Pages**: Root workflow [`../.github/workflows/deploy-jury-pages.yml`](../.github/workflows/deploy-jury-pages.yml) deploys `jury-scoring-system/` via **Actions -> Deploy Jury Scoring System to GitHub Pages -> Run workflow**.
- **Netlify / Vercel / Cloudflare Pages**: Point directly at `jury-scoring-system` as a static directory with zero build command.

### Automated Verification Tests (10 Checks)
```bash
npm test
```
Runs `tests/scoring.test.js`, verifying `validateConfig()`, `getTeamsList()`, `getJudgeNamesMap()`, weighted award math, multi-judge averages, leaderboard sorting, RFC 4180 CSV quote escaping, and offline `localStorage` round-trips.
