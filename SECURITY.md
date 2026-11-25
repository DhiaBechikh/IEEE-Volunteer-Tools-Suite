# Security Policy

> **Disclaimer:** IEEE VTS (Volunteer Tools Suite) is independent volunteer work and is **not** affiliated with or maintained by IEEE.

## Before Deploying to Production

Always verify these minimum security steps before hosting a live event:

1. **Event Command Center (`event-command-center/`)**
   - Generate a strong random `JWT_SECRET` (do not keep the `.env.example` placeholder).
   - Change `ADMIN_EMAIL` and `ADMIN_PASSWORD` before running `npm run seed:admin`.
   - Do **not** run `npm run seed:demo` on a live production database (seeded demo users share a public test password).
   - Set `CORS_ORIGIN` to your exact deployed frontend origin(s).

2. **Jury Scoring System (`jury-scoring-system/`)**
   - Review `database.rules.json` before attaching Firebase Realtime Database.
   - Because `index-legacy.html` uses honor-system profile login (`lockJudgeAfterLogin`) for zero-friction event-day judging, switch to `index.html` (Firebase Authentication) if judges need authenticated accounts across the internet.

3. **Reporting a Vulnerability**
   - Please do **not** open a public GitHub issue with exploit details or exposed secrets.
   - Report suspected security issues privately via GitHub's **Security -> Advisories -> Report a vulnerability** tab (if enabled on the fork) or contact the repository maintainer directly.
