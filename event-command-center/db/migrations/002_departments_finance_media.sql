-- ============================================================================
-- Migration 002 — Departments, Financial Ledger, Media & PR Campaign Matrix
-- Additive only: no existing table is dropped or altered in a breaking way.
-- Safe to run once against the live DB, or as part of a fresh db/schema.sql
-- install (this file is also appended there).
-- ============================================================================

-- ----------------------------------------------------------------------------
-- ENUMS
-- ----------------------------------------------------------------------------

CREATE TYPE expense_status AS ENUM ('PLANNED', 'APPROVED', 'PAID', 'CANCELLED');
CREATE TYPE media_asset_type AS ENUM ('LOGO', 'RULEBOOK', 'BANNER', 'VIDEO', 'SOCIAL_POST', 'PRESS_KIT', 'OTHER');
CREATE TYPE media_asset_status AS ENUM ('NOT_STARTED', 'IN_PROGRESS', 'READY', 'PUBLISHED');
CREATE TYPE media_milestone_status AS ENUM ('PLANNED', 'IN_PROGRESS', 'DONE', 'MISSED');

-- ----------------------------------------------------------------------------
-- DEPARTMENTS
-- A department is a CRUD-managed org unit distinct from the RBAC `user_role`
-- enum — e.g. "Tech Ops" or "Volunteer Coordination" have no corresponding
-- role, but still need a supervisor and a task queue. supervisor_user_id and
-- users.department_id / tasks.department_id are added after both tables
-- exist, since departments <-> users is a circular reference.
-- ----------------------------------------------------------------------------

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

-- ----------------------------------------------------------------------------
-- FINANCIAL LEDGER — expense side. Income already exists as `sponsorships`;
-- a summary (net balance / burn-down) is computed by the API from both, not
-- stored redundantly.
-- ----------------------------------------------------------------------------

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
  currency       CHAR(3) NOT NULL DEFAULT 'TND',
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

-- ----------------------------------------------------------------------------
-- MEDIA & PR CAMPAIGN MATRIX
-- media_assets: readiness of concrete deliverables (a sponsor's logo, the
-- rulebook PDF, ...), optionally cross-referenced to the session or
-- sponsorship they belong to. media_milestones: the promotional calendar
-- (a post going out, a press release deadline, ...).
-- ----------------------------------------------------------------------------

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
