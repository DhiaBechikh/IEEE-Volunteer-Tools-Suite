-- ============================================================================
-- MIGRATION 015: Funding source split — IEEE Funding vs Sponsorships
-- Distinguishes IEEE grant/funding pipeline from vendor/sponsor deals across
-- both the CRM funnel (sponsor_leads) and the ledger (sponsorships), so the
-- Finance hub can show them as two separate top-level tabs instead of one
-- mixed list.
-- ============================================================================
CREATE TYPE funding_source AS ENUM ('IEEE_FUNDING', 'SPONSOR');

ALTER TABLE sponsorships ADD COLUMN funding_source funding_source NOT NULL DEFAULT 'SPONSOR';
ALTER TABLE sponsor_leads ADD COLUMN funding_source funding_source NOT NULL DEFAULT 'SPONSOR';

CREATE INDEX idx_sponsorships_funding_source ON sponsorships(funding_source);
CREATE INDEX idx_leads_funding_source ON sponsor_leads(funding_source);
