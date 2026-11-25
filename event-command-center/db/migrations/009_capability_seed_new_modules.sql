-- Default Access Matrix grants for the three new pre-event orchestration
-- modules (procurement, sponsor leads, compliance). Unlisted role/capability
-- pairs resolve to false for non-SUPER_ADMIN via resolveCapability's default
-- (see src/utils/capabilities.js) — SUPER_ADMIN itself is implicit-true and
-- never needs a row here.

INSERT INTO role_permissions (role, capability, granted) VALUES
  -- Procurement Pipeline: owned by Logistics (vendor ops), overseen by PM.
  ('PROGRAM_MANAGER', 'nav.procurement',      true),
  ('LOGISTICS',       'nav.procurement',      true),
  ('TREASURER',       'nav.procurement',      true),
  ('PROGRAM_MANAGER', 'procurement.write',    true),
  ('LOGISTICS',       'procurement.write',    true),
  ('PROGRAM_MANAGER', 'procurement.delete',   true),
  ('LOGISTICS',       'procurement.delete',   true),

  -- Sponsor Prospecting CRM: the funnel that feeds Treasurer's sponsorships.
  ('PROGRAM_MANAGER', 'nav.leads',            true),
  ('TREASURER',       'nav.leads',            true),
  ('PROGRAM_MANAGER', 'leads.write',          true),
  ('TREASURER',       'leads.write',          true),
  ('TREASURER',       'leads.delete',         true),

  -- Risk & Compliance Tracker: legal/financial exposure — PM + admin only.
  ('PROGRAM_MANAGER', 'nav.compliance',       true),
  ('PROGRAM_MANAGER', 'compliance.write',     true),
  ('PROGRAM_MANAGER', 'compliance.delete',    true)
ON CONFLICT (role, capability) DO NOTHING;
