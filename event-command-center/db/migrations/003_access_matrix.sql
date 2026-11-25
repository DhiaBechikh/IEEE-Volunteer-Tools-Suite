-- ============================================================================
-- MIGRATION 003: Access Matrix & Role/User Capabilities
-- Allows SUPER_ADMIN (webmaster) to dynamically grant or revoke capabilities
-- for roles and individual users.
-- ============================================================================

CREATE TABLE IF NOT EXISTS role_permissions (
  role          user_role NOT NULL,
  capability    VARCHAR(80) NOT NULL,
  granted       BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (role, capability)
);

CREATE TABLE IF NOT EXISTS user_permissions (
  user_id       UUID REFERENCES users(id) ON DELETE CASCADE,
  capability    VARCHAR(80) NOT NULL,
  granted       BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, capability)
);

-- Seed default initial role capabilities
INSERT INTO role_permissions (role, capability, granted) VALUES
  ('SUPER_ADMIN', 'nav.overview', true),
  ('SUPER_ADMIN', 'nav.speakers', true),
  ('SUPER_ADMIN', 'nav.sessions', true),
  ('SUPER_ADMIN', 'nav.finance', true),
  ('SUPER_ADMIN', 'nav.tasks', true),
  ('SUPER_ADMIN', 'nav.media', true),
  ('SUPER_ADMIN', 'nav.venues', true),
  ('SUPER_ADMIN', 'nav.users', true),
  ('SUPER_ADMIN', 'nav.comms', true),
  ('SUPER_ADMIN', 'speakers.write', true),
  ('SUPER_ADMIN', 'speakers.delete', true),
  ('SUPER_ADMIN', 'sessions.write', true),
  ('SUPER_ADMIN', 'sessions.delete', true),
  ('SUPER_ADMIN', 'venues.write', true),
  ('SUPER_ADMIN', 'venues.delete', true),
  ('SUPER_ADMIN', 'finance.write', true),
  ('SUPER_ADMIN', 'finance.delete', true),
  ('SUPER_ADMIN', 'media.write', true),
  ('SUPER_ADMIN', 'media.delete', true),
  ('SUPER_ADMIN', 'users.write', true),
  ('SUPER_ADMIN', 'users.delete', true),

  ('PROGRAM_MANAGER', 'nav.overview', true),
  ('PROGRAM_MANAGER', 'nav.speakers', true),
  ('PROGRAM_MANAGER', 'nav.sessions', true),
  ('PROGRAM_MANAGER', 'nav.finance', true),
  ('PROGRAM_MANAGER', 'nav.tasks', true),
  ('PROGRAM_MANAGER', 'nav.media', true),
  ('PROGRAM_MANAGER', 'nav.venues', true),
  ('PROGRAM_MANAGER', 'speakers.write', true),
  ('PROGRAM_MANAGER', 'sessions.write', true),
  ('PROGRAM_MANAGER', 'sessions.delete', true),

  ('TREASURER', 'nav.overview', true),
  ('TREASURER', 'nav.finance', true),
  ('TREASURER', 'nav.tasks', true),
  ('TREASURER', 'finance.write', true),
  ('TREASURER', 'finance.delete', true),

  ('LOGISTICS', 'nav.overview', true),
  ('LOGISTICS', 'nav.speakers', true),
  ('LOGISTICS', 'nav.sessions', true),
  ('LOGISTICS', 'nav.venues', true),
  ('LOGISTICS', 'nav.tasks', true),
  ('LOGISTICS', 'venues.write', true),
  ('LOGISTICS', 'venues.delete', true),

  ('MEDIA', 'nav.overview', true),
  ('MEDIA', 'nav.speakers', true),
  ('MEDIA', 'nav.sessions', true),
  ('MEDIA', 'nav.media', true),
  ('MEDIA', 'nav.tasks', true),
  ('MEDIA', 'media.write', true),
  ('MEDIA', 'media.delete', true),

  ('VOLUNTEER', 'nav.overview', true),
  ('VOLUNTEER', 'nav.tasks', true),
  ('VOLUNTEER', 'nav.media', true),
  ('VOLUNTEER', 'tasks.create', true)
ON CONFLICT (role, capability) DO NOTHING;
