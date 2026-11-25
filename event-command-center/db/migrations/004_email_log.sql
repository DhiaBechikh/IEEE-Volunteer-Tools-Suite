-- ============================================================================
-- MIGRATION 004: Email Log Table
-- Tracks all outbound communications sent through the Email Command Center.
-- ============================================================================

CREATE TABLE IF NOT EXISTS email_log (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient     TEXT NOT NULL,
  subject       TEXT NOT NULL,
  template_type VARCHAR(50),
  sent_by       UUID REFERENCES users(id) ON DELETE SET NULL,
  sent_by_email TEXT,
  status        VARCHAR(20) NOT NULL DEFAULT 'SENT',
  sent_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_email_log_sent_at ON email_log(sent_at DESC);
