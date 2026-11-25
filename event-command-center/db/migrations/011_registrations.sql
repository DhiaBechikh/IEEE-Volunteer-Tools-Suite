-- Participant registration for the symposium + hackathon.
--
-- Scope is the pre-event intake side: who has registered, which hackathon
-- team they're on, and whether the headcount still fits the venues. Day-of
-- concerns (badge printing, check-in scanning) are deliberately NOT modelled
-- here — they'd need an arrival/attendance record per person per day, which
-- is a different shape from this table.

CREATE TYPE registration_type AS ENUM ('SYMPOSIUM', 'HACKATHON', 'BOTH');

CREATE TYPE registration_status AS ENUM (
  'PENDING', 'CONFIRMED', 'WAITLISTED', 'CANCELLED'
);

CREATE TYPE team_status AS ENUM ('FORMING', 'COMPLETE', 'WITHDRAWN');

-- ----------------------------------------------------------------------------
-- HACKATHON TEAMS
-- Created before participants so registrations can reference a team.
-- ----------------------------------------------------------------------------

CREATE TABLE hackathon_teams (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name          VARCHAR(150) NOT NULL UNIQUE,
  project_idea  TEXT,
  track_id      UUID REFERENCES tracks(id) ON DELETE SET NULL,
  status        team_status NOT NULL DEFAULT 'FORMING',
  max_members   INT NOT NULL DEFAULT 4 CHECK (max_members > 0),
  notes         TEXT,
  created_by    UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- REGISTRATIONS
-- One row per registered person. email is unique: a participant registers
-- once and picks SYMPOSIUM / HACKATHON / BOTH, rather than holding two rows
-- that could drift out of sync.
-- ----------------------------------------------------------------------------

CREATE TABLE registrations (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name         VARCHAR(150) NOT NULL,
  email             VARCHAR(200) NOT NULL UNIQUE,
  phone             VARCHAR(50),
  affiliation       VARCHAR(200),   -- university, company, or independent
  registration_type registration_type NOT NULL DEFAULT 'SYMPOSIUM',
  status            registration_status NOT NULL DEFAULT 'PENDING',
  team_id           UUID REFERENCES hackathon_teams(id) ON DELETE SET NULL,
  -- Logistics needs these for catering and swag headcounts; both optional
  -- because a symposium-only attendee may not be asked.
  dietary_notes     VARCHAR(200),
  tshirt_size       VARCHAR(10),
  notes             TEXT,
  registered_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by        UUID REFERENCES users(id) ON DELETE SET NULL,
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- A team slot only makes sense for someone actually doing the hackathon.
  CONSTRAINT chk_team_requires_hackathon CHECK (
    team_id IS NULL OR registration_type IN ('HACKATHON', 'BOTH')
  )
);

CREATE INDEX idx_registrations_status ON registrations(status);
CREATE INDEX idx_registrations_type   ON registrations(registration_type);
CREATE INDEX idx_registrations_team   ON registrations(team_id);

CREATE TRIGGER trg_registrations_updated_at BEFORE UPDATE ON registrations
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_hackathon_teams_updated_at BEFORE UPDATE ON hackathon_teams
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Registration is the sixth thing a task can be about (see migration 010's
-- single-link invariant).
ALTER TABLE tasks
  ADD COLUMN related_registration_id UUID REFERENCES registrations(id) ON DELETE CASCADE;

ALTER TABLE tasks DROP CONSTRAINT chk_task_single_link;
ALTER TABLE tasks ADD CONSTRAINT chk_task_single_link CHECK (
  (CASE WHEN related_session_id           IS NOT NULL THEN 1 ELSE 0 END +
   CASE WHEN related_speaker_id           IS NOT NULL THEN 1 ELSE 0 END +
   CASE WHEN related_sponsorship_id       IS NOT NULL THEN 1 ELSE 0 END +
   CASE WHEN related_procurement_item_id  IS NOT NULL THEN 1 ELSE 0 END +
   CASE WHEN related_lead_id              IS NOT NULL THEN 1 ELSE 0 END +
   CASE WHEN related_compliance_id        IS NOT NULL THEN 1 ELSE 0 END +
   CASE WHEN related_registration_id      IS NOT NULL THEN 1 ELSE 0 END) <= 1
);

CREATE INDEX idx_tasks_related_registration ON tasks(related_registration_id);

ALTER TABLE registrations    ENABLE ROW LEVEL SECURITY;
ALTER TABLE hackathon_teams  ENABLE ROW LEVEL SECURITY;
