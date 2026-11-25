// Canonical capability keys for the Access Matrix — must stay in sync with
// frontend/components/views/AccessMatrixView.jsx's CAPABILITIES list (the
// admin UI that grants/revokes these). Used to resolve the full capability
// set for /auth/me so the frontend can gate on live values instead of a
// static role table.
const CAPABILITY_KEYS = [
  'nav.overview', 'nav.speakers', 'nav.sessions', 'nav.venues', 'nav.finance',
  'nav.media', 'nav.tasks', 'nav.users',
  'nav.procurement', 'nav.leads', 'nav.compliance', 'nav.registrations',
  'speakers.write', 'speakers.delete',
  'sessions.write', 'sessions.delete',
  'venues.write', 'venues.delete',
  'finance.write', 'finance.delete',
  'media.write', 'media.delete',
  'tasks.create', 'tasks.manageAny',
  'users.write',
  'procurement.write', 'procurement.delete',
  'leads.write', 'leads.delete',
  'compliance.write', 'compliance.delete',
  'registrations.write', 'registrations.delete',
];

module.exports = { CAPABILITY_KEYS };
