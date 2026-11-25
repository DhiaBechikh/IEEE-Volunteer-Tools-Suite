# Event Command Center

> Part of [**IEEE VTS (Volunteer Tools Suite)**](../README.md) · Next.js 14 dashboard, Express REST API, PostgreSQL schema, 7-role RBAC matrix, and cross-team workflow cascades.

[![License: MIT](https://img.shields.io/badge/license-MIT-00629B?style=flat-square)](../LICENSE)
[![Node: >=18](https://img.shields.io/badge/Node-%3E%3D18-green.svg?style=flat-square)](/)
[![PostgreSQL: 14+](https://img.shields.io/badge/PostgreSQL-14%2B-blue.svg?style=flat-square)](https://www.postgresql.org)
[![Next.js: 14](https://img.shields.io/badge/Next.js-14-black.svg?style=flat-square)](https://nextjs.org)

---

## Features

- **Conflict-guarded event schedule**: Multi-day, multi-track agenda enforcing `EVENT_START_DATE` / `EVENT_DAY_COUNT` bounds and blocking venue double-booking (`409 Conflict`).
- **Seven-role RBAC & live Access Matrix**: `SUPER_ADMIN`, `PROGRAM_MANAGER`, `TREASURER`, `LOGISTICS`, `MEDIA`, `OPERATOR`, and `VOLUNTEER` with live capability toggles under `/users`.
- **Six automated cross-team cascades**: Confirming speakers, approving sponsors, signing leads, confirming vendor quotes, exceeding venue capacity, and flagging compliance deadlines automatically dispatch tasks and notifications to the responsible squad.
- **Multi-currency finance & procurement**: Separate tabs for institutional grants and private sponsorships, plus expenses, vendor quotes, and pipeline leads.
- **Registrations & hackathon teams**: Track tickets, dietary notes, team sizes, and venue capacity utilization.

---

## Quickstart

### 1. Create UTF-8 PostgreSQL database
```bash
createdb -U postgres -p 5433 -E UTF8 event_command_center
```

### 2. Configure & initialize backend
```bash
cp .env.example .env
# Edit .env with your DATABASE_URL, JWT_SECRET, EVENT_START_DATE, and ADMIN_* credentials
npm install
npm run db:migrate
npm run seed:admin
npm start
```

### 3. (Optional) Seed demo data
In a second terminal while the backend is running:
```bash
npm run seed:demo
```

### 4. Configure & launch Next.js frontend
```bash
cd frontend
cp .env.example .env.local
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) and sign in with the credentials configured in `.env`.

---

## Automated Tests

```bash
npm test
```
Runs the 17-point integration suite (`tests/system.test.js`) covering authentication, RBAC permissions, Access Matrix revocation, workflow cascades, scheduling bounds/overlaps, and registration partial updates.

---

## Full Settings Reference

Every environment variable, UI theme color, logo path, currency fallback, demo seed entry, role permission, and cascade rule is documented in:

**[Read the Complete Settings & Customization Guide (`MASTER_GUIDE.md`)](MASTER_GUIDE.md)**
