# Event Command Center — Complete Settings & Customization Guide

> Part of [**IEEE VTS (Volunteer Tools Suite)**](../README.md)

This manual explains **every single setting, environment variable, UI customization point, currency fallback, role permission, and automation rule** in `event-command-center/` so any volunteer can tailor it for a new event.

---

## Table of Contents
1. [Architecture at a Glance](#1-architecture-at-a-glance)
2. [Backend Environment Variables (`.env`)](#2-backend-environment-variables-env)
3. [Frontend Environment Variables (`frontend/.env.local`)](#3-frontend-environment-variables-frontendenvlocal)
4. [Event Dates & Scheduling Window Guards](#4-event-dates--scheduling-window-guards)
5. [Branding, Colors, Fonts, Logo & Labels (`frontend/`)](#5-branding-colors-fonts-logo--labels-frontend)
6. [Currency Defaults & Finance Tab Labels](#6-currency-defaults--finance-tab-labels)
7. [Tracks, Venues, Tiers, Departments & Demo Data](#7-tracks-venues-tiers-departments--demo-data)
8. [User Roles & Live RBAC Access Matrix](#8-user-roles--live-rbac-access-matrix)
9. [Automated Workflow Cascades (How to Edit Triggers)](#9-automated-workflow-cascades-how-to-edit-triggers)
10. [URL Reachability Validation Rules](#10-url-reachability-validation-rules)
11. [Database Migrations, Fresh Reset & Tests](#11-database-migrations-fresh-reset--tests)

---

## 1. Architecture at a Glance

- **Backend REST API (`src/`)**: Node.js + Express on port `4000`, connected to UTF-8 PostgreSQL (`event_command_center`).
- **Frontend Dashboard (`frontend/`)**: Next.js 14 App Router UI on port `3000`.
- **Optional Integrations**: Supabase (Auth + Realtime notifications), Resend (`RESEND_API_KEY` transactional email). The app boots cleanly with **local JWT auth only** if those optional keys are omitted.

---

## 2. Backend Environment Variables (`.env`)

Copy `event-command-center/.env.example` to `event-command-center/.env`. All variables below are read in `src/config/env.js`, `src/app.js`, `src/middleware/validateUrl.js`, and `scripts/createSuperAdmin.js`:

### Required Settings
| Variable | Default / Example | What it controls |
| :--- | :--- | :--- |
| `DATABASE_URL` | `postgresql://postgres@localhost:5433/event_command_center` | PostgreSQL connection string. If hostname matches `supabase.co` or `supabase.com`, SSL activates automatically in `src/config/db.js`. **Must be a UTF-8 database.** |
| `JWT_SECRET` | `replace-with-32-byte-secret` | Secret used to sign local JWT session tokens. Always replace with a strong random string in production. |
| `EVENT_START_DATE` | `2026-11-20` | First day of your event (`YYYY-MM-DD`). Server fails loudly on startup if omitted. Controls valid session scheduling boundaries. |

### Core Server, Auth & Scheduling Settings
| Variable | Default | What it controls |
| :--- | :--- | :--- |
| `PORT` | `4000` | Express API listening port. |
| `NODE_ENV` | `development` | Set to `production` when deployed. Also affects URL reachability fallback behavior (see Section 10). |
| `DB_POOL_MAX` | `10` (in `.env.example`) | Maximum PostgreSQL connection pool size. |
| `JWT_EXPIRES_IN` | `12h` | Token lifetime before team members must sign in again (supports `12h`, `24h`, `7d`, etc.). |
| `EVENT_DAY_COUNT` | `3` | Number of consecutive days starting from `EVENT_START_DATE`. Change to `1`, `2`, `4`, etc. for shorter/longer events. |
| `DEFAULT_CURRENCY` | `USD` | Default ISO 4217 currency code applied when creating expenses, leads, quotes, or sponsorships without an explicit currency. |
| `CORS_ORIGIN` | `http://localhost:3000` | Comma-separated list of production frontend origins allowed by CORS (`https://ops.myevent.org,https://www.myevent.org`). Any `http://localhost:<port>` is automatically allowed locally in `src/app.js`. |
| `URL_VALIDATION_TIMEOUT_MS` | `5000` | Timeout (ms) when checking speaker LinkedIn/Scholar or sponsor URLs. |
| `SKIP_URL_REACHABILITY` | *(unset)* | Set `true` to bypass outbound HTTP reachability probes completely (useful on offline/air-gapped event networks). |

### Super Admin Bootstrap Settings (Used by `npm run seed:admin` & `seed:demo`)
| Variable | Default (`.env.example`) | What it controls |
| :--- | :--- | :--- |
| `ADMIN_EMAIL` | `admin@events.local` | Login email created/updated when running `node scripts/createSuperAdmin.js`. |
| `ADMIN_PASSWORD` | `AdminPassword123!` | Bcrypt-hashed password for the initial `SUPER_ADMIN` account. **Change before production.** |
| `ADMIN_NAME` | `Super Administrator` | Display name for the initial Super Admin. |

### Optional Cloud, Email & Cron Settings
| Variable | Default | What it controls |
| :--- | :--- | :--- |
| `SUPABASE_URL` | `null` | Optional Supabase project URL. |
| `SUPABASE_ANON_KEY` | `null` | Optional Supabase anon key. |
| `SUPABASE_SERVICE_ROLE_KEY` | `null` | Optional service role key for server-side Supabase operations. |
| `RESEND_API_KEY` | `null` | Optional Resend API key for automated emails. Degrades gracefully if unset. |
| `EMAIL_FROM` | `Event Command Center <no-reply@events.local>` | Sender header for outbound emails sent via Resend. |
| `CRON_SECRET` | `null` | Shared secret for scheduled cron endpoints. |

---

## 3. Frontend Environment Variables (`frontend/.env.local`)

Copy `frontend/.env.example` to `frontend/.env.local`:

| Variable | Example | What it controls |
| :--- | :--- | :--- |
| `NEXT_PUBLIC_API_URL` | `http://localhost:4000/api` | Base URL for all frontend API queries. Set to your deployed API URL in production (`https://api.myevent.org/api`). |
| `NEXT_PUBLIC_EVENT_START_DATE` | `2026-11-20` | Aligns frontend day tabs and burn-chart baseline with backend `EVENT_START_DATE`. |
| `NEXT_PUBLIC_DEFAULT_CURRENCY` | `USD` | Default currency displayed in finance forms, quick-add actions, and summaries (`DEFAULT_CURRENCY` in `frontend/lib/mappers.js`). |
| `NEXT_PUBLIC_SUPABASE_URL` | *(blank)* | Optional Supabase URL for browser real-time updates (`RealtimeListener.jsx`). |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | *(blank)* | Optional Supabase anon key for browser real-time updates. |

---

## 4. Event Dates & Scheduling Window Guards

The backend validates sessions strictly against your event window:
- **Valid window**: `EVENT_START_DATE` through `EVENT_START_DATE + EVENT_DAY_COUNT - 1`.
- Sessions created outside this window return **`400 Bad Request`**.
- Overlapping sessions in the same physical/virtual venue return **`409 Conflict`**.
- Deleting a venue with assigned sessions is blocked with **`409 Conflict`**.

**To move your event to new dates or change day count:**
1. Update `EVENT_START_DATE` and `EVENT_DAY_COUNT` in `event-command-center/.env`.
2. Update `NEXT_PUBLIC_EVENT_START_DATE` in `event-command-center/frontend/.env.local`.
3. Restart both backend and frontend servers.

*(Note: `scripts/seedDemoData.js` reads `EVENT_START_DATE` and currently seeds across 3 offsets `[0, 1, 2]` — update `eventDays()` in `seedDemoData.js` if seeding a 1-day or 4+ day event.)*

---

## 5. Branding, Colors, Fonts, Logo & Labels (`frontend/`)

All frontend visual branding is localized into clean files so you don't need to hunt across every view:

| Setting | File & Location | What to edit |
| :--- | :--- | :--- |
| **Browser tab title & SEO meta** | `frontend/app/layout.js` (lines 4–7) | Edit `metadata.title` (`'Event Ops Command Center'`) and `metadata.description`. |
| **Google Fonts** | `frontend/app/layout.js` + `frontend/lib/theme.js` (`FONT`) | Swap Google Fonts `<link>` in `layout.js` and update `FONT` in `theme.js`. |
| **Obsidian color palette** | `frontend/lib/theme.js` (`C`, lines 6–24) | Customize background `#050505`, surface `#0A0A0B`, primary accent `blue` (`#00ABFC`), urgency/money accent `orange` (`#FF6900`), `ok` (`#34D399`), `danger` (`#F87171`). |
| **Status pill colors** | `frontend/lib/theme.js` (`STATUS_COLOR`, lines 49–92) | Adjust colors per workflow status (`CONFIRMED`, `APPROVED`, `FULFILLED`, `AT_RISK`, etc.). |
| **App SVG icon mark** | `frontend/lib/theme.js` (`LogoPaths`, lines 103–110) | Replace the two `<path>` elements (viewBox `0 0 34 34`) with your own event mark. Used in both the sidebar and login screen. |
| **Sidebar app name** | `frontend/components/shell/Shell.jsx` (line 114) | Change `'COMMAND CENTER'` to your event's short title. |
| **Login screen titles** | `frontend/components/shell/LoginScreen.jsx` (lines 34–35, 42–67) | Change `'EVENT OPS'` / `'COMMAND CENTER'`, input placeholders, and volunteer signup wording. |
| **Sidebar navigation structure** | `frontend/components/shell/Shell.jsx` (`NAV`, lines 24–32) | Rename labels (`Program`, `Finance`, `Logistics`, `Media & PR`, etc.) or adjust which `navIds` unlock each section. |

---

## 6. Currency Defaults & Finance Tab Labels

The backend finance summary (`src/modules/finance/summary.controller.js`) groups totals **by currency** rather than silently mixing currencies. Keep these defaults aligned for your country/event:

### Changing the Default Currency
Both backend controllers and frontend UI default uniformly to **`USD`**, controlled via two environment variables:
1. Set `DEFAULT_CURRENCY=EUR` (or `TND`, `GBP`, etc.) in `event-command-center/.env`.
2. Set `NEXT_PUBLIC_DEFAULT_CURRENCY=EUR` in `event-command-center/frontend/.env.local`.
3. Rebuild/restart frontend and backend so forms, placeholders, quick-add actions (`CommandPalette`), and backend fallbacks match.

*(Note: Individual sponsors, quotes, and expenses can still specify any 3-letter ISO currency code per row; `summary.controller.js` returns separate totals per currency. `scripts/seedDemoData.js` seeds sample records in `USD`.)*

### Finance Hub Tabs & Funding Sources
In `frontend/components/views/FinanceView.jsx` (`HUB_TABS`, lines 999–1005), income is separated into two top-level hubs using the PostgreSQL `funding_source` enum (`'IEEE_FUNDING'` and `'SPONSOR'`):
- `ieeeFunding` displays in the UI as **"Grants & Institutional"**.
- `sponsorships` displays in the UI as **"Sponsorships"**.
You can rename those tab labels directly in `HUB_TABS` without touching database migrations.

---

## 7. Tracks, Venues, Tiers, Departments & Demo Data

You can manage all of these live inside the dashboard UI (`/program`, `/logistics`, `/finance`), **or** customize `scripts/seedDemoData.js` before seeding a fresh event:

| Entity | Location in `scripts/seedDemoData.js` | Configurable fields |
| :--- | :--- | :--- |
| **Starter role accounts** | `wantUsers` (lines 46–52) | `fullName`, `email`, `role`, and password (currently `'event-demo-2026'`). |
| **Program tracks** | `trackDefs` (lines 62–66) | `name`, `description`, `colorCode` hex. |
| **Venues & capacity** | `venueDefs` (lines 75–79) | `name`, `capacity`, `locationDetails`, `isVirtual`, `supportsHybrid`. |
| **Sponsorship tiers** | `tierDefs` (lines 170–176) | `name`, `minAmount`, `maxAmount`, `benefitsDescription`. |
| **Committee departments** | `deptDefs` (lines 237–243) | `name`, `description`, `supervisorEmail`. |
| **Expense categories** | `catDefs` (lines 284–291) | `name`, `description`. |
| **Media assets & milestones** | `assetDefs`, `milestoneDefs` (lines 331–365) | Asset types (`LOGO`, `RULEBOOK`, `BANNER`, `VIDEO`, `PRESS_KIT`) and timeline milestones. |

---

## 8. User Roles & Live RBAC Access Matrix

The schema defines **7 user roles**:
- `SUPER_ADMIN`: Full unrestricted access, user management, and Access Matrix edits.
- `PROGRAM_MANAGER`: Speakers, sessions, tracks, and program agenda.
- `TREASURER`: Sponsorships, grants, leads, procurement quotes, expenses, and financial summary.
- `LOGISTICS`: Venues, registrations, hackathon teams, catering/AV tasks, and transport.
- `MEDIA`: Brand assets, press/social milestones, livestream links, and sponsor publicity tasks.
- `OPERATOR`: Operational desk staff for attendee check-ins and live session updates.
- `VOLUNTEER`: Read-only schedule visibility and tasks assigned directly to them.

**Editing Permissions Live (No Code Changes Needed):**
Sign in as `SUPER_ADMIN` -> open `/users` -> **Access Matrix**. Toggling any capability checkbox takes effect immediately on API routes and automatically propagates to signed-in browsers on tab focus or every 5 minutes (`Shell.jsx`).

---

## 9. Automated Workflow Cascades (How to Edit Triggers)

Cross-team automations run inside atomic PostgreSQL transactions using `spawnTask`, `spawnNotification`, and `logActivity` (`src/utils/cascade.js`). Edit the individual service files to change task wording, priority, or target role:

| Trigger Event | Source File | Resulting Task / Notification |
| :--- | :--- | :--- |
| Speaker -> `CONFIRMED` | `src/modules/speakers/speakers.service.js` | Creates `HIGH` task + notification for `LOGISTICS` (travel & accommodation). |
| Sponsorship -> `APPROVED` (or signed lead converted) | `src/modules/sponsorships/sponsorships.service.js` | Creates `HIGH` task + notification for `MEDIA` (publish sponsor logo). |
| Lead -> `SIGNED` / `VERBAL_COMMIT` | `src/modules/leads/leads.service.js` | `SIGNED` creates `HIGH` task for `TREASURER`; `VERBAL_COMMIT` notifies `PROGRAM_MANAGER`. |
| Committed registrations > physical venue capacity | `src/modules/registrations/registrations.service.js` | Emits one deduplicated `CRITICAL` capacity alert task + notification for `LOGISTICS`. |
| Procurement quote -> `CONFIRMED` | `src/modules/procurement/procurement.service.js` | Creates `HIGH` task for `TREASURER` to book expense in ledger (when no linked expense exists). |
| Compliance deadline -> `AT_RISK` or `MISSED` | `src/modules/compliance/compliance.service.js` | Creates `CRITICAL` task + notifies `PROGRAM_MANAGER` and the deadline's `owner_user_id`. |

---

## 10. URL Reachability Validation Rules

Speaker LinkedIn/Scholar/portfolio links and sponsor URLs pass through `src/middleware/validateUrl.js`:
- Rejects malformed non-`http(s)` URLs with `422`.
- Performs a `HEAD` (fallback `GET`) reachability check with `URL_VALIDATION_TIMEOUT_MS`, treating `2xx`, `3xx`, `401`, `403`, `405`, and `999` (bot shields like LinkedIn) as live.
- In `NODE_ENV !== 'production'`, network timeouts pass through automatically unless `SKIP_URL_REACHABILITY=false`. Set `SKIP_URL_REACHABILITY=true` if running completely offline in any environment.

---

## 11. Database Migrations, Fresh Reset & Tests

### Fresh Database Reset
```bash
dropdb -U postgres -p 5433 event_command_center
createdb -U postgres -p 5433 -E UTF8 event_command_center

# Apply schema.sql + sequential migrations (002–015)
npm run db:migrate

# Create initial Super Admin from .env
npm run seed:admin

# Optional: start API (`npm start`) and run generic demo seeder
npm run seed:demo
```

### Automated API Verification Suite (17 Checks)
```bash
npm test
```
Tests JWT auth across roles, Finance RBAC guards, live capability revocation, speaker & sponsorship cascades, event window (`400`) & venue overlap (`409`) rejection, guarded venue deletion, and partial `PATCH` registration updates.
