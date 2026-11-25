-- ============================================================================
-- MIGRATION 005: Venue Enhancements (created_by & supports_hybrid)
-- Adds creator tracking and hybrid venue capability support.
-- ============================================================================

ALTER TABLE venues ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE venues ADD COLUMN IF NOT EXISTS supports_hybrid BOOLEAN NOT NULL DEFAULT FALSE;

CREATE INDEX IF NOT EXISTS idx_venues_created_by ON venues(created_by);
