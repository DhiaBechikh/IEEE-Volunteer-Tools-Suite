# IEEE VTS (Volunteer Tools Suite) — Setup & Deployment Guide

Complete local setup, test verification, and production deployment instructions for all three standalone tools in **IEEE VTS (Volunteer Tools Suite)**.

> **New to the project?** Start with each tool's `MASTER_GUIDE.md` when you want to change event dates, colors, logos, judges, currency defaults, or email templates:
> - [`event-command-center/MASTER_GUIDE.md`](event-command-center/MASTER_GUIDE.md)
> - [`jury-scoring-system/MASTER_GUIDE.md`](jury-scoring-system/MASTER_GUIDE.md)
> - [`email-template/MASTER_GUIDE.md`](email-template/MASTER_GUIDE.md)

---

## Table of Contents
1. [Prerequisites](#1-prerequisites)
2. [Quickstart (All Services Together)](#2-quickstart-all-services-together)
3. [PostgreSQL Database Setup](#3-postgresql-database-setup)
4. [Event Command Center Setup](#4-event-command-center-setup)
5. [Email Template Studio Setup](#5-email-template-studio-setup)
6. [Jury Scoring System Setup](#6-jury-scoring-system-setup)
7. [Automated Verification Tests](#7-automated-verification-tests)
8. [Default Accounts & Local URLs](#8-default-accounts--local-urls)
9. [Production Deployment](#9-production-deployment)

---

## 1. Prerequisites

Install the following before running locally:
- **Node.js** `>= 18.0.0` ([nodejs.org](https://nodejs.org))
- **PostgreSQL** `>= 14` with UTF-8 database encoding ([postgresql.org](https://www.postgresql.org/download/)) — *only needed for Event Command Center*
- **Git**

---

## 2. Quickstart (All Services Together)

Once dependencies are installed and PostgreSQL is running locally, launch all services from the repository root:

- **Windows (PowerShell)**:
  ```powershell
  .\start-all.ps1
  ```
- **macOS / Linux (Bash)**:
  ```bash
  chmod +x start-all.sh && ./start-all.sh
  ```

You can also run individual tools or test suites from the root via `package.json`:
```bash
npm run test                 # Jury Scoring unit tests
npm run test:command-center  # Command Center API integration suite (requires running API + DB)
npm run build:frontend       # Build Next.js Command Center frontend
```

This starts:
1. **Event Command Center API**: `http://localhost:4000`
2. **Event Command Center Frontend**: `http://localhost:3000`
3. **Email Template Studio**: `http://localhost:4300`
4. **Jury Scoring System**: `http://localhost:8080/index-legacy.html`

Press `Ctrl+C` in the terminal window to stop all four processes.

---

## 3. PostgreSQL Database Setup

The **Event Command Center** requires a **UTF-8** PostgreSQL database (Unicode arrows and symbols inside workflow cascades fail on legacy `WIN1252` encodings).

```bash
createdb -U postgres -p 5433 -E UTF8 event_command_center
```
*(Adjust `-p 5433` if your local PostgreSQL runs on default port `5432`, and match `DATABASE_URL` in `event-command-center/.env`.)*

---

## 4. Event Command Center Setup

```bash
cd event-command-center

# 1. Install backend dependencies
npm install

# 2. Configure backend environment variables
cp .env.example .env
# Edit .env to set DATABASE_URL, JWT_SECRET, EVENT_START_DATE, EVENT_DAY_COUNT, and ADMIN_* credentials

# 3. Apply database schema and migrations
npm run db:migrate

# 4. Create the initial Super Admin user (reads ADMIN_EMAIL, ADMIN_PASSWORD, ADMIN_NAME from .env)
npm run seed:admin

# 5. Install frontend dependencies and configure frontend env
cd frontend
npm install
cp .env.example .env.local
# Ensure NEXT_PUBLIC_API_URL, NEXT_PUBLIC_EVENT_START_DATE, and NEXT_PUBLIC_DEFAULT_CURRENCY match your backend .env
npm run build

# 6. Start backend API (terminal 1, from event-command-center/)
cd ..
npm start

# 7. (Optional) Seed demo data while the backend API is running on PORT
npm run seed:demo

# 8. Start frontend dashboard (terminal 2, from event-command-center/frontend/)
cd frontend
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

> To customize tracks, venues, currency defaults, theme colors, branding, RBAC permissions, or workflow cascades, see [`event-command-center/MASTER_GUIDE.md`](event-command-center/MASTER_GUIDE.md).

---

## 5. Email Template Studio Setup

Zero database required:

```bash
cd email-template
npm install
npm start
```

Open [http://localhost:4300](http://localhost:4300).

- Drop sponsor images into `email-template/sponsors/` to update the header partner strip on reload.
- Drop a banner texture into `email-template/header-bg/` to change the header background image.
- Before sending real emails, replace placeholders (`[EVENT_NAME]`, `[CONTACT_EMAIL]`, etc.), overwrite the generic placeholder at `email-template/uploads/logo.png`, and set `PUBLIC_ASSET_BASE` in production. See [`email-template/MASTER_GUIDE.md`](email-template/MASTER_GUIDE.md) for all details.

---

## 6. Jury Scoring System Setup

Zero dependencies or build steps required:

```bash
cd jury-scoring-system
npm start
```

- **Single-Event Console (offline-ready, driven by `event-config.js`)**: [http://localhost:8080/index-legacy.html](http://localhost:8080/index-legacy.html)
- **Multi-Event Portal (requires Firebase Auth + RTDB)**: [http://localhost:8080/index.html](http://localhost:8080/index.html)

Customize branding, colors, judges, team count, scoring criteria, awards, and Firebase credentials in [`jury-scoring-system/event-config.js`](jury-scoring-system/event-config.js). Full instructions in [`jury-scoring-system/MASTER_GUIDE.md`](jury-scoring-system/MASTER_GUIDE.md).

---

## 7. Automated Verification Tests

### Command Center API Tests (17 integration checks)
Requires PostgreSQL and `event-command-center/.env` configured:
```bash
cd event-command-center
npm test
```
Verifies JWT login, RBAC capability checks, live Access Matrix revocation, speaker/sponsorship cascades, event window validation, venue double-booking rejection (`409`), guarded venue deletion, and partial `PATCH` registration updates.

### Jury Scoring Math & Storage Tests (10 unit checks)
```bash
cd jury-scoring-system
npm test
```
Verifies `EVENT_CONFIG` structure validation, weighted award calculations, multi-judge averages, leaderboard sorting, RFC 4180 CSV escaping, and `localStorage` persistence.

---

## 8. Default Accounts & Local URLs

| Tool | Local URL | Default Login |
| :--- | :--- | :--- |
| **Command Center UI** | [http://localhost:3000](http://localhost:3000) | `admin@events.local` / `AdminPassword123!` *(from `.env.example`)* |
| **Command Center API** | [http://localhost:4000](http://localhost:4000) | JWT Auth (`/api/auth/login`) |
| **Email Template Studio** | [http://localhost:4300](http://localhost:4300) | Open local designer |
| **Jury Scoring Console** | [http://localhost:8080/index-legacy.html](http://localhost:8080/index-legacy.html) | Click any judge profile |

### Seeded Demo Accounts (created when you run `npm run seed:demo`)
All demo users share password `event-demo-2026` — **do not run `seed:demo` in production without changing passwords or trimming `scripts/seedDemoData.js`**:
- **Program Manager**: `program@events.local`
- **Treasurer**: `treasurer@events.local`
- **Logistics Lead**: `logistics@events.local`
- **Media Coordinator**: `media@events.local`
- **Volunteer**: `volunteer@events.local`

---

## 9. Production Deployment

| Component | Recommended Host | Required Configuration |
| :--- | :--- | :--- |
| **Command Center UI** | Vercel | Root dir: `event-command-center/frontend`. Set `NEXT_PUBLIC_API_URL` and `NEXT_PUBLIC_EVENT_START_DATE`. |
| **Command Center API** | Railway / Render | Root dir: `event-command-center`. Set `DATABASE_URL` (UTF-8 Postgres), `JWT_SECRET`, `EVENT_START_DATE`, `EVENT_DAY_COUNT`, and `CORS_ORIGIN` (comma-separated frontend URLs). Run `npm run db:migrate` and `npm run seed:admin`. |
| **Email Template Studio** | Vercel | Root dir: `email-template` (uses included `vercel.json`). Set `PUBLIC_ASSET_BASE` to your live `https://...` origin so email images stay publicly reachable. |
| **Jury Scoring System** | GitHub Pages / Netlify / Cloudflare Pages | Serve `jury-scoring-system/` statically. For multi-device judging, configure `firebase` inside `event-config.js` and apply `database.rules.json`. |
