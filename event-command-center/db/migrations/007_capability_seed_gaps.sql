-- The Access Matrix (003_access_matrix.sql) is about to become *enforced*
-- (requireCapability middleware, resolved deny-by-default for non-SUPER_ADMIN
-- roles) instead of decorative. A few role/capability combinations that are
-- already permitted by the static authorize() role lists in routes were
-- never seeded here — without this, turning on enforcement would silently
-- lock those roles out of actions they currently perform successfully.

INSERT INTO role_permissions (role, capability, granted) VALUES
  ('PROGRAM_MANAGER', 'venues.write', true),
  ('PROGRAM_MANAGER', 'venues.delete', true),
  ('PROGRAM_MANAGER', 'comms.send', true),
  ('TREASURER', 'comms.send', true),
  ('LOGISTICS', 'comms.send', true),
  ('MEDIA', 'comms.send', true)
ON CONFLICT (role, capability) DO NOTHING;
