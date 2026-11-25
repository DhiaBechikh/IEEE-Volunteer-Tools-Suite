-- ============================================================================
-- MIGRATION 014: OPERATOR role — capability seed
-- Run AFTER 013_operator_role_enum.sql has been committed.
--
-- Grants every capability except nav.users / users.write (user management
-- stays SUPER_ADMIN-only — enforced additionally at the route level in
-- users.routes.js and access.routes.js, which are hard-gated to SUPER_ADMIN
-- regardless of this table).
-- ============================================================================
INSERT INTO role_permissions (role, capability, granted) VALUES
  ('OPERATOR', 'nav.overview', true),
  ('OPERATOR', 'nav.speakers', true),
  ('OPERATOR', 'nav.sessions', true),
  ('OPERATOR', 'nav.venues', true),
  ('OPERATOR', 'nav.finance', true),
  ('OPERATOR', 'nav.media', true),
  ('OPERATOR', 'nav.tasks', true),
  ('OPERATOR', 'nav.users', false),
  ('OPERATOR', 'nav.procurement', true),
  ('OPERATOR', 'nav.leads', true),
  ('OPERATOR', 'nav.compliance', true),
  ('OPERATOR', 'nav.registrations', true),
  ('OPERATOR', 'speakers.write', true),
  ('OPERATOR', 'speakers.delete', true),
  ('OPERATOR', 'sessions.write', true),
  ('OPERATOR', 'sessions.delete', true),
  ('OPERATOR', 'venues.write', true),
  ('OPERATOR', 'venues.delete', true),
  ('OPERATOR', 'finance.write', true),
  ('OPERATOR', 'finance.delete', true),
  ('OPERATOR', 'media.write', true),
  ('OPERATOR', 'media.delete', true),
  ('OPERATOR', 'tasks.create', true),
  ('OPERATOR', 'tasks.manageAny', true),
  ('OPERATOR', 'users.write', false),
  ('OPERATOR', 'procurement.write', true),
  ('OPERATOR', 'procurement.delete', true),
  ('OPERATOR', 'leads.write', true),
  ('OPERATOR', 'leads.delete', true),
  ('OPERATOR', 'compliance.write', true),
  ('OPERATOR', 'compliance.delete', true),
  ('OPERATOR', 'registrations.write', true),
  ('OPERATOR', 'registrations.delete', true)
ON CONFLICT (role, capability) DO NOTHING;
