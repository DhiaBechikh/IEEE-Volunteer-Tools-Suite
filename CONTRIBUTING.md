# Contributing to IEEE VTS (Volunteer Tools Suite)

Thank you for helping improve these tools for student branches, chapters, and community event organizers.

## Repository Scope

All three projects inside this monorepo are intentionally decoupled:
- `event-command-center/` — Express + PostgreSQL API (`src/`) and Next.js 14 dashboard (`frontend/`)
- `jury-scoring-system/` — Zero-build static evaluation console & Firebase portal
- `email-template/` — Stateless Express visual editor and responsive HTML email templates

## Ground Rules for Pull Requests

1. **Keep the repo brand-neutral.** Never introduce personal credentials, chapter-specific emails, private logos, or hardcoded organization names into templates or seed scripts.
2. **Never commit secrets or local `.env` files.** Always update `.env.example` when introducing a new environment variable.
3. **Document new settings.** If you add a config flag, env var, or UI toggle, document it in that project's `MASTER_GUIDE.md`.
4. **Verify locally before opening a PR:**
   - Jury Scoring System: `npm --prefix jury-scoring-system test`
   - Email Studio: `node -c email-template/server.js`
   - Command Center Frontend: `npm --prefix event-command-center/frontend run build`
   - Command Center API (if Postgres is running locally): `npm --prefix event-command-center test`

## Adding a New Email Template

1. Place your `.html` file inside `email-template/templates/`.
2. Reuse declarative comment slots (`<!--EDIT:preheader-->`, `<!--EDIT:greeting-->`, `<!--EDIT:message-->`, `<!--EDIT:contactName-->`, `<!--EDIT:contactRole-->`, `<!--EDIT:contactPhone-->`) from `email-template/lib/fields.js`.
3. Include `<!-- SPONSOR-LOGOS:START -->...<!-- SPONSOR-LOGOS:END -->` and `data-header-bg="true"` if you want automatic sponsor and banner syncing.
4. Register its dropdown label in `TEMPLATE_LABELS` inside `email-template/server.js`.
