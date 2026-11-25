# Email Template Studio

> Part of [**IEEE VTS (Volunteer Tools Suite)**](../README.md) · Zero-database visual editor for cross-client responsive HTML outreach emails.

[![License: MIT](https://img.shields.io/badge/license-MIT-00629B?style=flat-square)](../LICENSE)
[![Node: >=18](https://img.shields.io/badge/Node-%3E%3D18-green.svg?style=flat-square)](/)
[![Express: 4.x](https://img.shields.io/badge/Express-4.x-blue.svg?style=flat-square)](https://expressjs.com)

---

## Features

- **Seven EN/FR templates**: Speaker invites (`speakers-en`, `speakers-fr`), funding proposals (`funding-en`), sponsorship outreach (`sponsoring-fr`), quick replies (`generic-reply-en`, `generic-reply-fr`), and custom announcements (`custom-en`).
- **Stateless & collision-free**: All quick edits merge client-side (`lib/fields.js`) without mutating template files on disk, so multiple team members can compose emails simultaneously.
- **Cross-client safe**: Preserves Outlook Desktop VML buttons (`<v:roundrect>`) and responsive tables alongside Gmail/Apple Mail CSS.
- **Auto-scaled sponsor grid**: Drop sponsor logos into `sponsors/` and refresh — column widths automatically calculate to fit inside 600px without breaking mobile views.
- **Dynamic header texture**: Drop an image into `header-bg/` to update the email header banner automatically.
- **One-click HTML export**: Copy merged, inline-styled HTML straight to clipboard.

---

## Quickstart

```bash
npm install
npm start
```

Open [http://localhost:4300](http://localhost:4300) in your browser.

---

## Full Settings Reference

Important production details — including setting `PUBLIC_ASSET_BASE`, replacing `uploads/logo.png`, updating social icon URLs, customizing placeholders, adding sponsor logos, and editing `FIELDS` slots — are covered in:

**[Read the Complete Settings & Customization Guide (`MASTER_GUIDE.md`)](MASTER_GUIDE.md)**
