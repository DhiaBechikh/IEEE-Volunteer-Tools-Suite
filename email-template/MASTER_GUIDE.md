# Email Template Studio — Complete Settings & Customization Guide

> Part of [**IEEE VTS (Volunteer Tools Suite)**](../README.md)

This manual covers **every setting, placeholder, folder rule, slot marker, and production requirement** in `email-template/` so any volunteer can rebrand all 7 responsive email templates for a new event.

---

## Table of Contents
1. [How the Editor Works (Stateless Design)](#1-how-the-editor-works-stateless-design)
2. [Server & Environment Variables (`server.js`)](#2-server--environment-variables-serverjs)
3. [Pre-Built Templates & Dropdown Labels](#3-pre-built-templates--dropdown-labels)
4. [Event Checklist: Placeholders to Replace in `templates/*.html`](#4-event-checklist-placeholders-to-replace-in-templateshtml)
5. [Event Logo & Social Icons (`uploads/` — Important Production Tip!)](#5-event-logo--social-icons-uploads--important-production-tip)
6. [Managing Sponsor Logos (`sponsors/` & `lib/sponsors.js`)](#6-managing-sponsor-logos-sponsors--libsponsorsjs)
7. [Changing the Header Background (`header-bg/` & `lib/headerBg.js`)](#7-changing-the-header-background-header-bg--libheaderbgjs)
8. [Editable Slots Reference (`lib/fields.js`)](#8-editable-slots-reference-libfieldsjs)
9. [Customizing Button Colors & Outlook VML](#9-customizing-button-colors--outlook-vml)
10. [Customizing the Editor UI (`public/`)](#10-customizing-the-editor-ui-public)
11. [Deploying to Vercel & Copying Emails](#11-deploying-to-vercel--copying-emails)

---

## 1. How the Editor Works (Stateless Design)

The editor has **zero database** and **no save endpoint**:
- Opening a template fetches it from `/api/template?id=<name>`, dynamically injects images from `./sponsors/` and `./header-bg/`, and delivers it to your browser.
- Every keystroke inside **Quick Edit** merges client-side via `lib/fields.js` (served at `/shared/fields.js`), updating the live iframe preview (`150` ms debounce in `public/app.js`).
- Two volunteers editing the same template at the same time never collide — switching templates or closing the tab resets edits back to the clean template file on disk.
- **Raw HTML** tab takes the currently merged Quick Edit output so you can tweak custom tags directly before clicking **Copy HTML**.

---

## 2. Server & Environment Variables (`server.js`)

| Variable | Default | What it controls |
| :--- | :--- | :--- |
| `PORT` | `4300` | Express server port (`node server.js` / `npm start`). |
| `PUBLIC_ASSET_BASE` | `http://localhost:${PORT}` | **Critical for production.** Base URL prepended to all `./sponsors/` and `./header-bg/` images when templates load. Must be your public `https://your-domain.vercel.app` URL in production so pasted emails display images inside external inboxes (Gmail, Outlook, Apple Mail). |

### Dropdown Labels (`TEMPLATE_LABELS` in `server.js`, lines 49–57)
All `.html` files inside `email-template/templates/` are auto-discovered by filename. To customize dropdown display names or register labels for newly added `.html` templates, edit `TEMPLATE_LABELS` in `server.js`:
```javascript
const TEMPLATE_LABELS = {
  'sponsoring-fr': 'Sponsoring (FR)',
  'custom-en': 'Custom (eng)',
  'funding-en': 'Funding (EN)',
  'speakers-fr': 'Speakers (FR)',
  'speakers-en': 'Speakers (EN)',
  'generic-reply-fr': 'Generic reply (FR)',
  'generic-reply-en': 'Generic reply (EN)',
};
```

---

## 3. Pre-Built Templates & Dropdown Labels

All 7 responsive HTML files live in `email-template/templates/`:

| File | Language | Purpose & Special Slots |
| :--- | :--- | :--- |
| `speakers-en.html` | English | Speaker invitation (`preheader`, `greeting`, `message`, footer contact). No CTA button. |
| `speakers-fr.html` | French | Invitation conférencier (`preheader`, `greeting`, `message`, footer contact). No CTA button. |
| `funding-en.html` | English | Institutional funding outreach with CTA button (`ctaText`, `ctaUrl`). |
| `sponsoring-fr.html` | French | Dossier de sponsoring with CTA button (`ctaText`, `ctaUrl`). |
| `generic-reply-en.html` | English | Standard inquiry reply. No CTA button. |
| `generic-reply-fr.html` | French | Réponse générale en français. No CTA button. |
| `custom-en.html` | English | Flexible announcement with CTA button **and** `postCtaMessage` below the button. |

---

## 4. Event Checklist: Placeholders to Replace in `templates/*.html`

The **Quick Edit** sidebar intentionally exposes only per-email fields (message, greeting, CTA, sender name/role/phone). Fixed event metadata lives inside each `templates/*.html` file so volunteers don't break branding accidentally. Before using for a real event, find and replace these placeholders across `email-template/templates/`:

| Placeholder / Token | Where it appears | Example replacement |
| :--- | :--- | :--- |
| `[EVENT_NAME]` | `<title>`, `alt`, copy, legal footer | `Global Mobility Summit` |
| `[YEAR]` | `<title>`, copy, legal footer | `2026` |
| `[ORGANIZATION]` `[EVENT NAME]` `[SUBTITLE]` | Top header kicker (lines ~52–54) with `#3ba0e8` and `#ec6100` spans | `IEEE SB` `TECH` `SUMMIT` `2026` |
| `[EVENT_DATES]` | Header date line & email copy | `November 20–22` |
| `[EVENT_LOCATION]` | Header location line & email copy | `Tunis, Tunisia` |
| `[ORGANIZATION_NAME]` | Legal footer | `Tech Events Organizing Committee` |
| `[Organization / Event Name]` | Contact Us block in dark footer | `Global Tech Summit Team` |
| `[EVENT_WEBSITE_URL]` | Website social icon + default `custom-en` CTA link | `https://mysummit.org` |
| `[CALL_TO_ACTION_URL]` | Default button link in `funding-en` / `sponsoring-fr` | `https://mysummit.org/sponsor-deck.pdf` |
| `[FACEBOOK_URL]` / `[INSTAGRAM_URL]` | Social strip in dark footer | Your real social URLs (or remove unused `<td>` icon cells) |
| `[CONTACT_EMAIL]` | Contact Us `mailto:` link & visible text | `contact@mysummit.org` |
| `{{unsubscribe_link}}` / `{{preferences_link}}` | Legal footer links | Swap to your mailing platform's unsubscribe tags (e.g., Mailchimp `*|UNSUB|*`, Resend, or remove for direct 1-to-1 replies). |

---

## 5. Event Logo & Social Icons (`uploads/` & Automatic Asset Rewriting)

1. **Main Event Logo (`uploads/logo.png`)**:
   - Every template references `<img data-edit="mainLogo" src="uploads/logo.png" width="230" ...>`.
   - A clean generic placeholder sits at `email-template/uploads/logo.png` — overwrite this file with your own transparent PNG logo.
2. **Social Icons (`uploads/icons/`)**:
   - Three PNG icons live at `email-template/uploads/icons/website.png`, `facebook.png`, and `instagram.png` (`22x22`).
   - All 7 templates reference `src="uploads/icons/..."`.
3. **Production Asset URLs (`PUBLIC_ASSET_BASE`)**:
   - Whenever the server loads a template (`server.js` via `lib/uploads.js`, `lib/sponsors.js`, and `lib/headerBg.js`), every `src="uploads/..."`, `sponsors/...`, and `header-bg/...` path is automatically rewritten to `${PUBLIC_ASSET_BASE}/...`.
   - As long as `PUBLIC_ASSET_BASE` is set to your public `https://...` deployment URL on Vercel (or your server), **Copy HTML** outputs valid absolute image URLs that render cleanly inside Gmail, Outlook, and Apple Mail!

---

## 6. Managing Sponsor Logos (`sponsors/` & `lib/sponsors.js`)

Between `<!-- SPONSOR-LOGOS:START -->` and `<!-- SPONSOR-LOGOS:END -->`, `lib/sponsors.js` dynamically builds the centered sponsor table on every request:
- **Supported formats**: `.png`, `.jpg`, `.jpeg`, `.gif`, `.webp` (sorted alphabetically by filename).
- **Zero-overlap layout math**: Automatically fits all logos into one row within `CONTENT_WIDTH = 520` px and `GAP = 14` px (`MIN_LOGO_WIDTH = 32` px, `MAX_LOGO_WIDTH = 80` px, `max-height: 48px`).
- **Auto `alt` text**: `humanizeName()` converts `partner-1.png` -> `Partner 1` and keeps acronyms in `KNOWN_ACRONYMS` (`['ieee', 'acm', 'aws', 'gcp', 'mit', 'vts']`) uppercase. Edit `KNOWN_ACRONYMS` or width constants in `lib/sponsors.js` if desired.
- **No sponsors?** Delete all image files inside `email-template/sponsors/` and refresh — the sponsor row automatically hides without breaking spacing.

---

## 7. Changing the Header Background (`header-bg/` & `lib/headerBg.js`)

- Drop one banner image into `email-template/header-bg/` (the first sorted file is selected automatically).
- `lib/headerBg.js` outputs the background rule **both** inline on `<td data-header-bg="true">` (for Apple Mail, Outlook.com, Yahoo) and inside `.email-header-bg` inside `<style>` (`/* HEADER-BG:START */` ... `/* HEADER-BG:END */`) so Gmail also renders it properly.
- Remove the image from `header-bg/` to fall back cleanly to solid `#141414` dark background (or change `bgcolor="#141414"` and `background-color:#141414` in the template HTML to change the fallback header/footer colors).

---

## 8. Editable Slots Reference (`lib/fields.js`)

The Quick Edit panel detects which declarative markers exist in each template from `FIELDS` (`lib/fields.js`, lines 93–106):

| Field ID | Label in UI | Marker in Template HTML | Input Type |
| :--- | :--- | :--- | :--- |
| `preheader` | Preheader (inbox preview text) | `<!--EDIT:preheader-->...<!--/EDIT-->` | Single-line text |
| `greeting` | Greeting | `<!--EDIT:greeting-->...<!--/EDIT-->` | Single-line text |
| `message` | Message | `<!--EDIT:message-->...<!--/EDIT-->` | Rich-text editor |
| `ctaText` | Button text | `<!--EDIT:ctaText-->...<!--/EDIT-->` + `data-edit-text="ctaTextVml"` | Text (synced to Outlook VML!) |
| `ctaUrl` | Button link | `data-edit="ctaLink"` + `data-edit="ctaVml"` (`href`) | URL (synced to Outlook VML!) |
| `postCtaMessage` | Note below button | `<!--EDIT:postCtaMessage-->...<!--/EDIT-->` | Rich-text editor (`custom-en`) |
| `contactName` | Contact name | `<!--EDIT:contactName-->...<!--/EDIT-->` | Single-line text |
| `contactRole` | Contact position | `<!--EDIT:contactRole-->...<!--/EDIT-->` | Single-line text |
| `contactPhone` | Contact phone | `<!--EDIT:contactPhone-->...<!--/EDIT-->` | Single-line text |

*(Technical note: Outlook's `<!--[if mso]>...<![endif]-->` blocks cannot contain nested HTML comments `<!--EDIT:...-->`, which is why VML button labels use `data-edit-text="ctaTextVml"` instead. Add more slots to `FIELDS` in `lib/fields.js` if you want additional fields editable from the sidebar.)*

---

## 9. Customizing Button Colors & Outlook VML

In `funding-en.html`, `sponsoring-fr.html`, and `custom-en.html`, the CTA button must be updated in **two spots** so Windows Outlook Desktop matches webmail:
1. `<td data-edit="ctaCell" align="center" bgcolor="#ec6100" ...>`
2. `<v:roundrect data-edit="ctaVml" ... fillcolor="#ec6100">`

Also update link accent colors (`color:#3ba0e8;`) in the contact email link and header spans if rebranding away from blue/orange.

---

## 10. Customizing the Editor UI (`public/`)

- **App title & header**: Edit `<title>` and `.topbar-title` in `public/index.html` (lines 5 and 11).
- **Editor theme colors**: Adjust `:root` CSS variables in `public/style.css` (`--bg`, `--raised`, `--border`, `--text`, `--blue`, `--ok`, `--danger`).
- **Live preview delay & font options**: Configured at the top of `public/app.js` (`scheduleLivePreview` 150ms debounce; `FONT_FAMILIES` / `FONT_SIZES` for the rich-text toolbar).

---

## 11. Deploying to Vercel & Copying Emails

### Run Locally
```bash
npm install
npm start
# Open http://localhost:4300
```

### Deploy Standalone to Vercel
This directory includes a ready `vercel.json`:
```bash
vercel deploy
```
In Vercel Project Settings -> Environment Variables, set:
- `PUBLIC_ASSET_BASE` = `https://your-project-name.vercel.app`

### Sending Emails
1. Select your template in the top dropdown.
2. Fill in greeting, formatted body text, CTA link, and sender details.
3. Click **Copy HTML**.
4. Paste into your mailer or HTML-capable client (SendGrid, Mailchimp, Brevo, Resend, Thunderbird, or Gmail via HTML insert).
