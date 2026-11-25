-- Pre-event orchestration modules identified in the UX/PM audit:
-- Procurement Pipeline (vendor quotes before they become an expense row),
-- Sponsor Prospecting CRM (the funnel before a sponsorship is signed), and
-- Risk & Compliance Tracker (external hard deadlines: insurance, venue
-- contracts, university approvals). Also adds task dependency links for the
-- Task Force Gantt view.

CREATE TYPE procurement_status AS ENUM (
  'QUOTE_REQUESTED', 'QUOTE_RECEIVED', 'NEGOTIATING', 'CONFIRMED', 'CANCELLED'
);

CREATE TYPE lead_stage AS ENUM (
  'RESEARCHING', 'CONTACTED', 'IN_CONVERSATION', 'VERBAL_COMMIT', 'SIGNED', 'COLD', 'DECLINED'
);

CREATE TYPE compliance_category AS ENUM (
  'UNIVERSITY_APPROVAL', 'INSURANCE', 'VENUE_CONTRACT', 'PERMIT', 'OTHER'
);

CREATE TYPE compliance_status AS ENUM (
  'PENDING', 'SUBMITTED', 'APPROVED', 'AT_RISK', 'MISSED'
);

-- ----------------------------------------------------------------------------
-- PROCUREMENT PIPELINE
-- ----------------------------------------------------------------------------

CREATE TABLE vendors (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name           VARCHAR(200) NOT NULL,
  category       VARCHAR(100),
  contact_name   VARCHAR(150),
  contact_email  VARCHAR(200),
  contact_phone  VARCHAR(50),
  notes          TEXT,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE procurement_items (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title             VARCHAR(200) NOT NULL,
  category          VARCHAR(100),
  vendor_id         UUID REFERENCES vendors(id) ON DELETE SET NULL,
  department_id     UUID REFERENCES departments(id) ON DELETE SET NULL,
  status            procurement_status NOT NULL DEFAULT 'QUOTE_REQUESTED',
  quoted_amount     NUMERIC(12,2),
  currency          CHAR(3) NOT NULL DEFAULT 'USD',
  quote_expires_at  DATE,
  linked_expense_id UUID REFERENCES expenses(id) ON DELETE SET NULL,
  notes             TEXT,
  created_by        UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_procurement_vendor     ON procurement_items(vendor_id);
CREATE INDEX idx_procurement_department ON procurement_items(department_id);
CREATE INDEX idx_procurement_status     ON procurement_items(status);

-- ----------------------------------------------------------------------------
-- SPONSOR PROSPECTING CRM (the funnel that precedes a `sponsorships` row)
-- ----------------------------------------------------------------------------

CREATE TABLE sponsor_leads (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_name   VARCHAR(200) NOT NULL,
  contact_name        VARCHAR(150),
  contact_email       VARCHAR(200),
  contact_phone       VARCHAR(50),
  target_tier_id      UUID REFERENCES sponsorship_tiers(id) ON DELETE SET NULL,
  stage               lead_stage NOT NULL DEFAULT 'RESEARCHING',
  estimated_value     NUMERIC(12,2),
  currency            CHAR(3) NOT NULL DEFAULT 'USD',
  last_contacted_at   DATE,
  next_follow_up_at   DATE,
  notes               TEXT,
  owner_user_id       UUID REFERENCES users(id) ON DELETE SET NULL,
  converted_sponsor_id UUID REFERENCES sponsors(id) ON DELETE SET NULL,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_leads_stage ON sponsor_leads(stage);
CREATE INDEX idx_leads_owner ON sponsor_leads(owner_user_id);

-- ----------------------------------------------------------------------------
-- RISK & COMPLIANCE TRACKER (external hard deadlines with legal/financial
-- consequence if missed — distinct from a Task Force item's soft priority)
-- ----------------------------------------------------------------------------

CREATE TABLE compliance_deadlines (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title          VARCHAR(200) NOT NULL,
  category       compliance_category NOT NULL DEFAULT 'OTHER',
  due_date       DATE NOT NULL,
  status         compliance_status NOT NULL DEFAULT 'PENDING',
  owner_user_id  UUID REFERENCES users(id) ON DELETE SET NULL,
  department_id  UUID REFERENCES departments(id) ON DELETE SET NULL,
  notes          TEXT,
  created_by     UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_compliance_due_date ON compliance_deadlines(due_date);
CREATE INDEX idx_compliance_status   ON compliance_deadlines(status);

-- ----------------------------------------------------------------------------
-- TASK DEPENDENCIES (for the Task Force Gantt lane view — "Venue contract
-- blocks AV vendor booking"). Plain UUID array, not a join table: dependency
-- sets are small (rarely >3) and always read as a whole with the task.
-- ----------------------------------------------------------------------------

ALTER TABLE tasks ADD COLUMN depends_on_task_ids UUID[] NOT NULL DEFAULT '{}';
