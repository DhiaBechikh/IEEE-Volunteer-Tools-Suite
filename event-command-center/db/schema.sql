-- ============================================================================
-- IEEE VTS (Volunteer Tools Suite) — Event Command Center
-- PostgreSQL relational schema
-- Run on a fresh database: npm run db:migrate (see db/migrate.js)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto"; -- gen_random_uuid()

-- ----------------------------------------------------------------------------
-- ENUMS (RBAC + workflow states)
-- ----------------------------------------------------------------------------

CREATE TYPE user_role AS ENUM (
  'SUPER_ADMIN', 'OPERATOR', 'PROGRAM_MANAGER', 'TREASURER', 'LOGISTICS', 'MEDIA', 'VOLUNTEER'
);

CREATE TYPE speaker_status AS ENUM (
  'INVITED', 'CONFIRMED', 'DECLINED', 'CANCELLED', 'COMPLETED'
);

CREATE TYPE session_status AS ENUM (
  'DRAFT', 'SCHEDULED', 'ONGOING', 'COMPLETED', 'CANCELLED'
);

CREATE TYPE session_speaker_role AS ENUM (
  'KEYNOTE', 'MODERATOR', 'PANELIST', 'PRESENTER', 'CO_PRESENTER'
);

CREATE TYPE sponsorship_status AS ENUM (
  'PROSPECT', 'APPLIED', 'UNDER_REVIEW', 'APPROVED', 'REJECTED', 'WITHDRAWN', 'FULFILLED'
);

CREATE TYPE task_status AS ENUM (
  'PENDING', 'IN_PROGRESS', 'BLOCKED', 'COMPLETED', 'CANCELLED'
);

CREATE TYPE task_priority AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL');

CREATE TYPE task_source AS ENUM ('SYSTEM', 'MANUAL');

CREATE TYPE notification_status AS ENUM ('UNREAD', 'READ');

-- ----------------------------------------------------------------------------
-- USERS (RBAC identity)
-- password_hash is nullable: accounts created via Supabase Auth (see the
-- auth-sync trigger below) authenticate through Supabase and never get a
-- local hash. Locally-issued accounts (npm run seed:admin, POST /api/users)
-- still set one and can log in through POST /api/auth/login as before.
-- ----------------------------------------------------------------------------

CREATE TABLE users (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name     VARCHAR(150) NOT NULL,
  email         VARCHAR(255) NOT NULL UNIQUE,
  password_hash TEXT,
  role          user_role NOT NULL,
  phone         VARCHAR(30),
  is_active     BOOLEAN NOT NULL DEFAULT TRUE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- TRACKS & VENUES (dynamic, CRUD-managed — e.g. IoT / V2X / Embedded Systems
-- are created by a PROGRAM_MANAGER at runtime, never hardcoded here)
-- ----------------------------------------------------------------------------

CREATE TABLE tracks (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name        VARCHAR(120) NOT NULL UNIQUE,
  description TEXT,
  color_code  VARCHAR(7),
  created_by  UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE venues (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name              VARCHAR(150) NOT NULL,
  is_virtual        BOOLEAN NOT NULL DEFAULT FALSE,
  capacity          INTEGER CHECK (capacity IS NULL OR capacity >= 0),
  location_details  TEXT,
  stream_url        TEXT,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- SPEAKERS
-- ----------------------------------------------------------------------------

CREATE TABLE speakers (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name           VARCHAR(150) NOT NULL,
  email               VARCHAR(255) UNIQUE,
  phone               VARCHAR(30),
  bio                 TEXT,
  organization        VARCHAR(200),
  job_title           VARCHAR(150),
  photo_url           TEXT,
  linkedin_url        TEXT,
  portfolio_url       TEXT,
  google_scholar_url  TEXT,
  status              speaker_status NOT NULL DEFAULT 'INVITED',
  created_by          UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- SESSIONS
-- primary_speaker_id: ON DELETE SET NULL — deleting a speaker orphans the
-- session's speaker slot but never deletes the session itself.
-- ----------------------------------------------------------------------------

CREATE TABLE sessions (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title               VARCHAR(200) NOT NULL,
  description         TEXT,
  track_id            UUID REFERENCES tracks(id) ON DELETE SET NULL,
  venue_id            UUID REFERENCES venues(id) ON DELETE SET NULL,
  primary_speaker_id  UUID REFERENCES speakers(id) ON DELETE SET NULL,
  session_day         DATE NOT NULL,
  start_time          TIMESTAMPTZ NOT NULL,
  end_time            TIMESTAMPTZ NOT NULL,
  status              session_status NOT NULL DEFAULT 'DRAFT',
  capacity            INTEGER CHECK (capacity IS NULL OR capacity >= 0),
  is_hybrid           BOOLEAN NOT NULL DEFAULT FALSE,
  created_by          UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_session_time CHECK (end_time > start_time)
);

-- Many-to-many co-speakers / panelists. Removing a speaker only removes
-- their row here (CASCADE) — the session and other panelists are untouched.
CREATE TABLE session_speakers (
  session_id    UUID NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  speaker_id    UUID NOT NULL REFERENCES speakers(id) ON DELETE CASCADE,
  speaker_role  session_speaker_role NOT NULL DEFAULT 'PANELIST',
  PRIMARY KEY (session_id, speaker_id)
);

-- ----------------------------------------------------------------------------
-- SPONSORS / FUNDING
-- ----------------------------------------------------------------------------

CREATE TABLE sponsors (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_name   VARCHAR(200) NOT NULL,
  website_url    TEXT,
  logo_url       TEXT,
  contact_name   VARCHAR(150),
  contact_email  VARCHAR(255),
  contact_phone  VARCHAR(30),
  created_by     UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Dynamic, CRUD-managed tiers (Platinum/Gold/etc. are data, not code).
CREATE TABLE sponsorship_tiers (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name                  VARCHAR(100) NOT NULL UNIQUE,
  min_amount            NUMERIC(12,2) NOT NULL DEFAULT 0,
  max_amount            NUMERIC(12,2),
  benefits_description  TEXT,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_tier_amounts CHECK (max_amount IS NULL OR max_amount >= min_amount)
);

CREATE TABLE sponsorships (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sponsor_id           UUID NOT NULL REFERENCES sponsors(id) ON DELETE CASCADE,
  tier_id              UUID REFERENCES sponsorship_tiers(id) ON DELETE SET NULL,
  amount               NUMERIC(12,2) NOT NULL CHECK (amount >= 0),
  currency             CHAR(3) NOT NULL DEFAULT 'USD',
  status               sponsorship_status NOT NULL DEFAULT 'PROSPECT',
  funding_portal_url   TEXT,
  guidelines_url       TEXT,
  application_date     DATE,
  decision_date        DATE,
  notes                TEXT,
  created_by           UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- TASKS (cross-role work items; SYSTEM tasks are generated by cascades)
-- A task may reference at most one domain entity — enforced below.
-- ----------------------------------------------------------------------------

CREATE TABLE tasks (
  id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title                    VARCHAR(200) NOT NULL,
  description              TEXT,
  assigned_role            user_role,
  assigned_to              UUID REFERENCES users(id) ON DELETE SET NULL,
  related_session_id       UUID REFERENCES sessions(id) ON DELETE CASCADE,
  related_speaker_id       UUID REFERENCES speakers(id) ON DELETE CASCADE,
  related_sponsorship_id   UUID REFERENCES sponsorships(id) ON DELETE CASCADE,
  status                   task_status NOT NULL DEFAULT 'PENDING',
  priority                 task_priority NOT NULL DEFAULT 'MEDIUM',
  due_date                 DATE,
  source                   task_source NOT NULL DEFAULT 'MANUAL',
  created_by               UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at               TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at               TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at             TIMESTAMPTZ,
  CONSTRAINT chk_task_single_link CHECK (
    (CASE WHEN related_session_id     IS NOT NULL THEN 1 ELSE 0 END +
     CASE WHEN related_speaker_id     IS NOT NULL THEN 1 ELSE 0 END +
     CASE WHEN related_sponsorship_id IS NOT NULL THEN 1 ELSE 0 END) <= 1
  )
);

-- ----------------------------------------------------------------------------
-- NOTIFICATIONS (targets either one user or an entire role — a broadcast)
-- ----------------------------------------------------------------------------

CREATE TABLE notifications (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_user_id   UUID REFERENCES users(id) ON DELETE CASCADE,
  recipient_role      user_role,
  title               VARCHAR(200) NOT NULL,
  message             TEXT NOT NULL,
  status              notification_status NOT NULL DEFAULT 'UNREAD',
  related_task_id     UUID REFERENCES tasks(id) ON DELETE CASCADE,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_notification_target CHECK (recipient_user_id IS NOT NULL OR recipient_role IS NOT NULL)
);

-- ----------------------------------------------------------------------------
-- AUDIT LOG (telemetry trail for cross-role cascades)
-- ----------------------------------------------------------------------------

CREATE TABLE audit_logs (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id    UUID REFERENCES users(id) ON DELETE SET NULL,
  action      VARCHAR(100) NOT NULL,
  entity_type VARCHAR(50) NOT NULL,
  entity_id   UUID,
  metadata    JSONB,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- INDEXES
-- ----------------------------------------------------------------------------

CREATE INDEX idx_sessions_track      ON sessions(track_id);
CREATE INDEX idx_sessions_venue      ON sessions(venue_id);
CREATE INDEX idx_sessions_speaker    ON sessions(primary_speaker_id);
CREATE INDEX idx_sessions_status     ON sessions(status);
CREATE INDEX idx_sessions_day        ON sessions(session_day);

CREATE INDEX idx_speakers_status     ON speakers(status);

CREATE INDEX idx_sponsorships_status  ON sponsorships(status);
CREATE INDEX idx_sponsorships_sponsor ON sponsorships(sponsor_id);
CREATE INDEX idx_sponsorships_tier    ON sponsorships(tier_id);

CREATE INDEX idx_tasks_status         ON tasks(status);
CREATE INDEX idx_tasks_assigned_role  ON tasks(assigned_role);
CREATE INDEX idx_tasks_assigned_to    ON tasks(assigned_to);

CREATE INDEX idx_notifications_user   ON notifications(recipient_user_id);
CREATE INDEX idx_notifications_role   ON notifications(recipient_role);
CREATE INDEX idx_notifications_status ON notifications(status);

CREATE INDEX idx_audit_logs_entity    ON audit_logs(entity_type, entity_id);

-- ----------------------------------------------------------------------------
-- updated_at housekeeping trigger
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION set_updated_at() RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Pin search_path: an unset/mutable search_path on a SECURITY-relevant
-- function is a known injection vector (a malicious schema earlier in the
-- caller's path could shadow objects this function references).
ALTER FUNCTION set_updated_at() SET search_path = public;

CREATE TRIGGER trg_users_updated_at         BEFORE UPDATE ON users         FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_tracks_updated_at        BEFORE UPDATE ON tracks        FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_venues_updated_at        BEFORE UPDATE ON venues        FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_speakers_updated_at      BEFORE UPDATE ON speakers      FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_sessions_updated_at      BEFORE UPDATE ON sessions      FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_sponsors_updated_at      BEFORE UPDATE ON sponsors      FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_sponsorships_updated_at  BEFORE UPDATE ON sponsorships  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_tasks_updated_at         BEFORE UPDATE ON tasks         FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ----------------------------------------------------------------------------
-- SUPABASE AUTH SYNC
--
-- Mirrors every new Supabase Auth signup (a row landing in auth.users) into
-- public.users, keyed on the same id, so src/middleware/auth.js can resolve
-- an RBAC role for a Supabase-issued token without trusting token claims.
-- New signups land as the least-privileged role; promote via
-- PATCH /api/users/:id (SUPER_ADMIN only) — this trigger never grants
-- elevated access on its own.
--
-- Guarded to run only when deployed on Supabase: plain local Postgres (dev
-- without Supabase) has no `auth` schema, so this whole block is a no-op
-- there and the rest of this file stays runnable either way.
-- ----------------------------------------------------------------------------

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'auth') THEN

    CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
    RETURNS TRIGGER
    LANGUAGE plpgsql
    SECURITY DEFINER SET search_path = public
    AS $fn$
    BEGIN
      INSERT INTO public.users (id, full_name, email, password_hash, role)
      VALUES (
        NEW.id,
        COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email, '@', 1)),
        NEW.email,
        NULL,
        'VOLUNTEER'
      )
      ON CONFLICT (id) DO NOTHING;
      RETURN NEW;
    EXCEPTION
      WHEN unique_violation THEN
        -- email already claimed by a locally-seeded account (e.g. the
        -- bootstrap SUPER_ADMIN) — leave it untouched rather than fail
        -- the Supabase signup.
        RETURN NEW;
    END;
    $fn$;

    DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;

    CREATE TRIGGER on_auth_user_created
      AFTER INSERT ON auth.users
      FOR EACH ROW EXECUTE FUNCTION public.handle_new_auth_user();

    -- This is a SECURITY DEFINER function meant to run ONLY via the trigger
    -- above. Supabase exposes every public-schema function as a PostgREST
    -- RPC endpoint by default; revoke that so it can't be invoked directly
    -- by the anon/authenticated roles. Triggers fire regardless of these
    -- grants, so this only closes the direct-RPC path.
    REVOKE EXECUTE ON FUNCTION public.handle_new_auth_user() FROM PUBLIC, anon, authenticated;

  END IF;
END $$;

-- ----------------------------------------------------------------------------
-- ROW LEVEL SECURITY — deny-by-default
--
-- Enabled with zero policies on every table. This backend is the only
-- intended write/read path (it connects as a role that bypasses RLS, so
-- these lines are a no-op for src/config/db.js either locally or on
-- Supabase's pooler). What this actually locks down is Supabase's
-- auto-generated PostgREST API: with RLS on and no policies, the anon/
-- authenticated roles — i.e. anyone holding the public anon key — get zero
-- direct access to any row. If you later want the frontend to query
-- Supabase directly (bypassing this API), add scoped policies then; until
-- you do, RLS-with-no-policies is the safe default, not a temporary state.
-- ----------------------------------------------------------------------------

ALTER TABLE users              ENABLE ROW LEVEL SECURITY;
ALTER TABLE tracks             ENABLE ROW LEVEL SECURITY;
ALTER TABLE venues             ENABLE ROW LEVEL SECURITY;
ALTER TABLE speakers           ENABLE ROW LEVEL SECURITY;
ALTER TABLE sessions           ENABLE ROW LEVEL SECURITY;
ALTER TABLE session_speakers   ENABLE ROW LEVEL SECURITY;
ALTER TABLE sponsors           ENABLE ROW LEVEL SECURITY;
ALTER TABLE sponsorship_tiers  ENABLE ROW LEVEL SECURITY;
ALTER TABLE sponsorships       ENABLE ROW LEVEL SECURITY;
ALTER TABLE tasks              ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications      ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs         ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- MIGRATION 002 — Departments, Financial Ledger, Media & PR Campaign Matrix
-- Additive only. See db/migrations/002_departments_finance_media.sql for the
-- standalone version this was applied from (identical DDL, kept for anyone
-- migrating an existing install rather than running this file fresh).
-- ============================================================================

CREATE TYPE expense_status AS ENUM ('PLANNED', 'APPROVED', 'PAID', 'CANCELLED');
CREATE TYPE media_asset_type AS ENUM ('LOGO', 'RULEBOOK', 'BANNER', 'VIDEO', 'SOCIAL_POST', 'PRESS_KIT', 'OTHER');
CREATE TYPE media_asset_status AS ENUM ('NOT_STARTED', 'IN_PROGRESS', 'READY', 'PUBLISHED');
CREATE TYPE media_milestone_status AS ENUM ('PLANNED', 'IN_PROGRESS', 'DONE', 'MISSED');

-- Departments are a CRUD-managed org unit distinct from the RBAC `user_role`
-- enum. departments <-> users is circular (a department has a supervisor
-- user; a user belongs to a department), so users.department_id and
-- tasks.department_id are added via ALTER after both tables exist.
CREATE TABLE departments (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name                VARCHAR(120) NOT NULL UNIQUE,
  description         TEXT,
  supervisor_user_id  UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_departments_updated_at BEFORE UPDATE ON departments FOR EACH ROW EXECUTE FUNCTION set_updated_at();

ALTER TABLE users ADD COLUMN department_id UUID REFERENCES departments(id) ON DELETE SET NULL;
ALTER TABLE tasks ADD COLUMN department_id UUID REFERENCES departments(id) ON DELETE SET NULL;

CREATE INDEX idx_departments_supervisor ON departments(supervisor_user_id);
CREATE INDEX idx_users_department        ON users(department_id);
CREATE INDEX idx_tasks_department        ON tasks(department_id);

-- Financial ledger, expense side. Income is the existing `sponsorships`
-- table; net balance is computed by the API from both, not stored twice.
CREATE TABLE expense_categories (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name        VARCHAR(100) NOT NULL UNIQUE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE expenses (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title          VARCHAR(200) NOT NULL,
  description    TEXT,
  category_id    UUID REFERENCES expense_categories(id) ON DELETE SET NULL,
  department_id  UUID REFERENCES departments(id) ON DELETE SET NULL,
  vendor         VARCHAR(200),
  amount         NUMERIC(12,2) NOT NULL CHECK (amount >= 0),
  currency       CHAR(3) NOT NULL DEFAULT 'USD',
  status         expense_status NOT NULL DEFAULT 'PLANNED',
  due_date       DATE,
  paid_date      DATE,
  created_by     UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_expenses_updated_at BEFORE UPDATE ON expenses FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE INDEX idx_expenses_status     ON expenses(status);
CREATE INDEX idx_expenses_category   ON expenses(category_id);
CREATE INDEX idx_expenses_department ON expenses(department_id);

-- Media & PR campaign matrix: asset readiness + the promotional calendar.
CREATE TABLE media_assets (
  id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name                     VARCHAR(200) NOT NULL,
  asset_type               media_asset_type NOT NULL DEFAULT 'OTHER',
  status                   media_asset_status NOT NULL DEFAULT 'NOT_STARTED',
  owner_user_id            UUID REFERENCES users(id) ON DELETE SET NULL,
  related_sponsorship_id   UUID REFERENCES sponsorships(id) ON DELETE SET NULL,
  related_session_id       UUID REFERENCES sessions(id) ON DELETE SET NULL,
  asset_url                TEXT,
  due_date                 DATE,
  notes                    TEXT,
  created_by               UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at               TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at               TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_media_assets_updated_at BEFORE UPDATE ON media_assets FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE INDEX idx_media_assets_status ON media_assets(status);
CREATE INDEX idx_media_assets_owner  ON media_assets(owner_user_id);

CREATE TABLE media_milestones (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title               VARCHAR(200) NOT NULL,
  description         TEXT,
  channel             VARCHAR(100),
  milestone_date      DATE NOT NULL,
  status              media_milestone_status NOT NULL DEFAULT 'PLANNED',
  related_session_id  UUID REFERENCES sessions(id) ON DELETE SET NULL,
  created_by          UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_media_milestones_updated_at BEFORE UPDATE ON media_milestones FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE INDEX idx_media_milestones_date   ON media_milestones(milestone_date);
CREATE INDEX idx_media_milestones_status ON media_milestones(status);

ALTER TABLE departments        ENABLE ROW LEVEL SECURITY;
ALTER TABLE expense_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE expenses           ENABLE ROW LEVEL SECURITY;
ALTER TABLE media_assets       ENABLE ROW LEVEL SECURITY;
ALTER TABLE media_milestones   ENABLE ROW LEVEL SECURITY;
