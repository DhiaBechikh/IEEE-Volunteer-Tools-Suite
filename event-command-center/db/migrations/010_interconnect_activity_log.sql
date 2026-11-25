-- Interconnection layer. Two things:
--
-- 1. Tasks can already link to a session/speaker/sponsorship, but the three
--    new pre-event modules (procurement, sponsor leads, compliance) had no
--    way to be the subject of a task — so their cascades couldn't spawn a
--    task that points back at what caused it. Adds those FKs and widens the
--    single-link CHECK to cover them.
--
-- 2. activity_log: an append-only cross-module event stream. Every cascade
--    already writes tasks + notifications, but there was no single place to
--    answer "what happened across the whole platform today". Notifications
--    are per-recipient and get marked read; this is the durable shared
--    timeline that powers the Overview feed.

ALTER TABLE tasks
  ADD COLUMN related_procurement_item_id UUID REFERENCES procurement_items(id) ON DELETE CASCADE,
  ADD COLUMN related_lead_id             UUID REFERENCES sponsor_leads(id) ON DELETE CASCADE,
  ADD COLUMN related_compliance_id       UUID REFERENCES compliance_deadlines(id) ON DELETE CASCADE;

-- Widen the "at most one domain entity" invariant to the new link columns.
ALTER TABLE tasks DROP CONSTRAINT chk_task_single_link;
ALTER TABLE tasks ADD CONSTRAINT chk_task_single_link CHECK (
  (CASE WHEN related_session_id           IS NOT NULL THEN 1 ELSE 0 END +
   CASE WHEN related_speaker_id           IS NOT NULL THEN 1 ELSE 0 END +
   CASE WHEN related_sponsorship_id       IS NOT NULL THEN 1 ELSE 0 END +
   CASE WHEN related_procurement_item_id  IS NOT NULL THEN 1 ELSE 0 END +
   CASE WHEN related_lead_id              IS NOT NULL THEN 1 ELSE 0 END +
   CASE WHEN related_compliance_id        IS NOT NULL THEN 1 ELSE 0 END) <= 1
);

CREATE INDEX idx_tasks_related_procurement ON tasks(related_procurement_item_id);
CREATE INDEX idx_tasks_related_lead        ON tasks(related_lead_id);
CREATE INDEX idx_tasks_related_compliance  ON tasks(related_compliance_id);

-- ----------------------------------------------------------------------------
-- ACTIVITY LOG
-- entity_type/entity_id are a loose reference, deliberately WITHOUT an FK:
-- the log must survive deletion of the thing it describes ("Ooredoo lead
-- deleted" is exactly the entry you want to keep). Cleanup is by retention,
-- not cascade.
-- ----------------------------------------------------------------------------

CREATE TYPE activity_kind AS ENUM (
  'CREATED', 'UPDATED', 'DELETED', 'STATUS_CHANGED', 'CONVERTED', 'CASCADE_FIRED', 'ESCALATED'
);

CREATE TABLE activity_log (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  kind          activity_kind NOT NULL,
  entity_type   VARCHAR(50) NOT NULL,   -- 'speaker' | 'sponsorship' | 'lead' | 'procurement' | 'compliance' | 'expense' | ...
  entity_id     UUID,
  summary       VARCHAR(300) NOT NULL,  -- human-readable, pre-rendered for the feed
  detail        TEXT,
  -- Which module the event belongs to, so the feed can be role-scoped
  -- against the same nav.* capabilities the sidebar uses.
  module        VARCHAR(30) NOT NULL,   -- 'speakers' | 'finance' | 'leads' | 'procurement' | 'compliance' | ...
  actor_id      UUID REFERENCES users(id) ON DELETE SET NULL,
  actor_email   VARCHAR(200),           -- denormalized so the feed survives user deletion
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_activity_created ON activity_log(created_at DESC);
CREATE INDEX idx_activity_module  ON activity_log(module);
CREATE INDEX idx_activity_entity  ON activity_log(entity_type, entity_id);

ALTER TABLE activity_log ENABLE ROW LEVEL SECURITY;
