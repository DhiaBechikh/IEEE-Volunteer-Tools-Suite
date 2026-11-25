-- Seeds the Access Matrix rows for the registration module so the capability
-- resolver grants them explicitly rather than falling through to
-- deny-by-default (which would lock LOGISTICS out of the module they own).
-- Mirrors the authorize() role lists in registrations.routes.js.

INSERT INTO role_permissions (role, capability, granted) VALUES
  -- Read access (nav visibility): the venue/logistics squad owns it, Program
  -- Manager reads for session sizing, volunteers staff the desks.
  ('PROGRAM_MANAGER', 'nav.registrations', true),
  ('LOGISTICS',       'nav.registrations', true),
  ('VOLUNTEER',       'nav.registrations', true),

  -- Write: logistics + program management only. Volunteers read but do not
  -- edit the roster.
  ('PROGRAM_MANAGER', 'registrations.write', true),
  ('LOGISTICS',       'registrations.write', true),

  -- Delete is narrower still — removing a registration destroys a record of
  -- someone's sign-up, so it stays with logistics and SUPER_ADMIN.
  ('LOGISTICS',       'registrations.delete', true)
ON CONFLICT (role, capability) DO NOTHING;
