# Jury Scoring System

> Part of [**IEEE VTS (Volunteer Tools Suite)**](../README.md) · Offline-first evaluation console and multi-award leaderboard for hackathons, pitch days, and technical tracks.

[![License: MIT](https://img.shields.io/badge/license-MIT-00629B?style=flat-square)](../LICENSE)
[![Node: >=18](https://img.shields.io/badge/Node-%3E%3D18-green.svg?style=flat-square)](/)

---

## Features

- **Zero build step**: Static HTML/CSS/JS that runs directly on GitHub Pages, Netlify, Vercel, or `node serve.js`.
- **Single-file configuration**: Edit branding, color palette, judges, teams, criteria scales, awards, and 24 system toggles in [`event-config.js`](event-config.js).
- **Offline-first resilience**: Automatically falls back to browser `localStorage` whenever Firebase is unconfigured or venue Wi-Fi drops.
- **Optional Firebase Realtime sync**: Drop your Firebase credentials into `event-config.js` for live multi-judge syncing, judge chat, and cross-device leaderboards.
- **Multi-award formulas & CSV export**: Calculate multiple weighted awards from one judge evaluation and export RFC 4180-compliant CSV breakdowns.

---

## Quickstart

### Option 1: Built-in local server (port 8080)
```bash
npm start
```
Open:
- **Single-Event Evaluation Console (`event-config.js` + offline ready)**: [http://localhost:8080/index-legacy.html](http://localhost:8080/index-legacy.html)
- **Multi-Event Portal (Firebase Auth required)**: [http://localhost:8080/index.html](http://localhost:8080/index.html)

### Option 2: Direct browser open / static hosting
Deploy `jury-scoring-system/` to GitHub Pages, Netlify, Vercel, or Cloudflare Pages (zero build script needed).

---

## Automated Tests

```bash
npm test
```
Runs `tests/scoring.test.js` (10 checks validating `EVENT_CONFIG`, criteria/award weights, multi-judge averages, leaderboard ranking, CSV quote escaping, and `localStorage` persistence).

---

## Full Settings Reference

Every field in `event-config.js` (including all 24 `settings` toggles, `theme` overrides, `firebase` setup, `database.rules.json`, judge photos, and dual-entry behavior) is documented in:

**[Read the Complete Settings & Customization Guide (`MASTER_GUIDE.md`)](MASTER_GUIDE.md)**
