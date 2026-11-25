-- ============================================================================
-- ONE-TIME BOOTSTRAP for the production database this app already runs on.
--
-- db/migrate.js used to only ever apply schema.sql directly, so migrations
-- 002-015 were applied by hand (via the Supabase SQL editor) over time, with
-- nothing recording that they'd already run. migrate.js now tracks applied
-- files in a schema_migrations table so it can be re-run safely — but this
-- database needs that table seeded with what's already been applied FIRST,
-- or the next `npm run db:migrate` would try to re-run schema.sql and every
-- migration from scratch and fail immediately (e.g. CREATE TYPE on a type
-- that already exists).
--
-- Run this file ONCE, directly in the Supabase SQL editor, against the
-- existing production database. Do NOT run it against a fresh database —
-- a fresh database should go through `npm run db:migrate` normally instead,
-- which will apply schema.sql and every migration file in order for real.
-- ============================================================================
CREATE TABLE IF NOT EXISTS schema_migrations (
  filename    TEXT PRIMARY KEY,
  applied_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO schema_migrations (filename) VALUES
  ('schema.sql'),
  ('002_departments_finance_media.sql'),
  ('003_access_matrix.sql'),
  ('004_email_log.sql'),
  ('005_venue_created_by.sql'),
  ('006_media_milestone_channels_link.sql'),
  ('007_capability_seed_gaps.sql'),
  ('008_procurement_leads_compliance.sql'),
  ('009_capability_seed_new_modules.sql'),
  ('010_interconnect_activity_log.sql'),
  ('011_registrations.sql'),
  ('012_registration_capabilities.sql'),
  ('013_operator_role_enum.sql'),
  ('014_operator_role_seed.sql'),
  ('015_funding_source.sql')
ON CONFLICT (filename) DO NOTHING;
