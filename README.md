<div align="center">

<br/>

<img src="assets/ieee-logo.png" alt="IEEE — Advancing Technology for Humanity" width="210" />

# IEEE VTS (Volunteer Tools Suite)

Three decoupled, self-hostable tools for running conferences, hackathons, and technical summits.<br/>
*Made from the community, for the community.*

<a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-00629B?style=flat-square" alt="MIT License" /></a>

[Setup Guide](SETUP.md) &nbsp;·&nbsp; [Command Center](event-command-center/MASTER_GUIDE.md) &nbsp;·&nbsp; [Jury Scoring](jury-scoring-system/MASTER_GUIDE.md) &nbsp;·&nbsp; [Email Studio](email-template/MASTER_GUIDE.md)

</div>

<br/>

> [!NOTE]
> **Not affiliated with IEEE.**  
> In this repository, **VTS stands for Volunteer Tools Suite**. This project is independent volunteer work built during 2 years of volunteering at IEEE VTS Tunisia. It is not an official IEEE product and is not endorsed or maintained by IEEE. All chapter-specific branding has been stripped so any student branch, chapter, or organizing team can adapt it as a starting shell.

<br/>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/suite-overview-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="assets/suite-overview-light.svg">
  <img alt="IEEE VTS (Volunteer Tools Suite) overview showing Email Studio, Command Center, and Jury Scoring" src="assets/suite-overview-light.svg" width="100%">
</picture>

<br/>

## 💙 From the Webmaster: Why This Was Built

> *"Advancing Technology for Humanity — Made from the community, for the community."*

<br/>

Across **two years of volunteering as Webmaster at the IEEE Vehicular Technology Society (VTS) Tunisia Chapter**, I lived through the recurring operational chaos behind the scenes that challenges almost every IEEE student branch, technical society chapter, and volunteer organizing team:

- **Fragmented, Costly SaaS Subscriptions**: Juggling separate paid platforms for scheduling, hackathon judging, email outreach, and attendee management — watching tight student branch budgets disappear into recurring monthly fees for tools that still do not talk to each other.
- **The "Spotty Venue Wi-Fi" Nightmare**: We have all experienced that moment — hundreds of attendees pack the venue, connect their devices at once, and cloud-only judging sheets or schedules freeze right in the middle of final pitches.
- **Overcomplicated, Clunky Tools**: Dedicated volunteers and track chairs spending hours fighting spreadsheets and confusing dashboards instead of welcoming speakers, helping participants, and actually enjoying the event they worked months to build.

This suite was never meant to be an abstract side project. It was forged late at night before real summits, tested under pressure during real event days, and refined around every bottleneck our organizing team hit over those two years.

The worst part of finishing a volunteer term is letting tools you poured real effort into disappear into private folders. Instead, everything here has been stripped of chapter branding, decoupled into clean starter shells, and shared openly — for every student branch, chapter, and organizing committee putting in those same late nights to build something unforgettable.

Take what helps, make it your own, and focus on the people in the room. Each directory works completely independently — use all three together or pick just the one you need.

---

## Suite at a glance

| Tool | Purpose | Infrastructure needed | Configuration |
| :--- | :--- | :--- | :--- |
| [**Event Command Center**](event-command-center) | Operations hub for committees, schedules, sponsors, and check-ins | Node.js + PostgreSQL | [Master Guide](event-command-center/MASTER_GUIDE.md) |
| [**Jury Scoring System**](jury-scoring-system) | Judge scorecards, multi-award math, and live or offline leaderboards | Static hosting (optional Firebase) | [Master Guide](jury-scoring-system/MASTER_GUIDE.md) |
| [**Email Template Studio**](email-template) | Live slot editor and HTML builder for responsive outreach emails | Lightweight Node server (no DB) | [Master Guide](email-template/MASTER_GUIDE.md) |

---

## The tools

### 1. Event Command Center

An operations dashboard organized around how real organizing committees split work — **Program**, **Finance**, **Logistics**, **Media & PR**, and **Desk Operations**.

- **Conflict-guarded schedule.** Multi-day, multi-track agenda planning that rejects room double-booking and out-of-window session times automatically.
- **Automated cross-team cascades.** Confirming a speaker opens a logistics prep task; approving a sponsorship alerts the media team to collect brand assets.
- **Seven-tier role matrix.** Separate permissions for Super Admin, Program Manager, Treasurer, Logistics, Media, Operator, and Volunteer — adjustable live without server restarts.
- **Finance and sponsor tracking.** Keeps institutional grants separate from private sponsorships alongside vendor quotes, outreach leads, and categorized expenses.
- **Registrations and hackathon teams.** Track ticket types, dietary notes, and participant check-ins with safe partial updates.

> Customization details for dates, rooms, tracks, sponsorship tiers, and user roles live in [`event-command-center/MASTER_GUIDE.md`](event-command-center/MASTER_GUIDE.md).

---

### 2. Jury Scoring System

A zero-signup evaluation web app built for hackathons, pitch days, and technical tracks. Judges open a link on their phone or laptop, tap their profile, and start scoring.

- **Single-file configuration.** Change branding, theme colors, judge profiles, team rosters, criteria scales, and award weights inside `event-config.js` without touching HTML or CSS.
- **Works offline first.** All draft scores and evaluations save directly to browser storage right away, so dropped venue Wi-Fi never loses a judge's sheet.
- **Optional real-time panel sync.** Add Firebase Realtime Database credentials when you want live leaderboard updates synced across every judge device.
- **Multi-award formulas.** Derive multiple awards (Overall Winner, Best Innovation, Technical Execution, etc.) from the same scorecard using custom criteria multipliers.
- **Clean spreadsheet export.** Download properly escaped CSV breakdowns and rankings with one click.

> Customization details for rubrics, judges, multi-award weights, and Firebase live in [`jury-scoring-system/MASTER_GUIDE.md`](jury-scoring-system/MASTER_GUIDE.md).

---

### 3. Email Template Studio

A stateless, browser-based editor for outreach emails so team members can customize invitations and sponsorship proposals without breaking responsive table layouts.

- **Seven EN/FR templates.** Pre-built layouts for speaker invitations, institutional funding proposals, sponsorship dossiers, general replies, and custom announcements.
- **Safe slot editing.** Edit only greetings, message copy, call-to-action links, and contact details in a side-by-side live preview while keeping Outlook VML buttons intact.
- **Automatic sponsor grid.** Drop sponsor logos into one folder and reload; the server calculates balanced column widths and updates the email footer automatically.
- **One-click HTML copy.** Copies merged, inline-styled HTML straight to your clipboard for Gmail, Outlook, Thunderbird, or bulk mailers.

> Customization details for header images, sponsor strips, template placeholders, and deployment live in [`email-template/MASTER_GUIDE.md`](email-template/MASTER_GUIDE.md).

---

## Documentation

Technical commands, environment setup, and deployment instructions are kept out of this overview and organized into dedicated guides:

| File | Contents |
| :--- | :--- |
| [**`SETUP.md`**](SETUP.md) | Prerequisites, PostgreSQL setup, one-command local startup (`start-all.ps1`), test verification, default logins, and cloud hosting options. |
| [**`event-command-center/MASTER_GUIDE.md`**](event-command-center/MASTER_GUIDE.md) | Environment configuration, date bounds, venues & tracks, RBAC matrix, cascades, and database resets. |
| [**`jury-scoring-system/MASTER_GUIDE.md`**](jury-scoring-system/MASTER_GUIDE.md) | `event-config.js` reference, branding, scoring criteria, award formulas, offline storage, and GitHub Pages hosting. |
| [**`email-template/MASTER_GUIDE.md`**](email-template/MASTER_GUIDE.md) | Editable template slots, auto-scaled sponsor logos, header backgrounds, VML buttons, and Vercel setup. |

---

<div align="center">
  <sub><a href="LICENSE">MIT License</a> · Volunteer work built across IEEE VTS Tunisia · Not affiliated with IEEE</sub>
</div>
