const pool = require('../../config/db');
const asyncHandler = require('../../utils/asyncHandler');
const { resolveAllCapabilities } = require('../../utils/capabilities');

// Which nav.* capability gates each module's events. The feed is a
// cross-module view, so it has to be filtered per-viewer: a VOLUNTEER must
// not read finance or compliance events just because they appear in a shared
// timeline.
const MODULE_CAPABILITY = {
  speakers: 'nav.speakers',
  sessions: 'nav.sessions',
  venues: 'nav.venues',
  finance: 'nav.finance',
  media: 'nav.media',
  tasks: 'nav.tasks',
  procurement: 'nav.procurement',
  leads: 'nav.leads',
  compliance: 'nav.compliance',
  registrations: 'nav.registrations',
};

const list = asyncHandler(async (req, res) => {
  const limit = Math.min(Number(req.query.limit) || 40, 200);

  // Filter in SQL rather than post-hoc, so a viewer's page of N events is N
  // events they can actually see instead of N fetched and mostly discarded.
  // resolveAllCapabilities does this in two queries for every key at once.
  const capabilities = await resolveAllCapabilities(req.user);
  const visible = Object.entries(MODULE_CAPABILITY)
    .filter(([, capability]) => capabilities[capability])
    .map(([module]) => module);

  if (visible.length === 0) return res.json([]);

  const { rows } = await pool.query(
    `SELECT * FROM activity_log
     WHERE module = ANY($1::text[])
     ORDER BY created_at DESC
     LIMIT $2`,
    [visible, limit]
  );
  res.json(rows);
});

module.exports = { list };
