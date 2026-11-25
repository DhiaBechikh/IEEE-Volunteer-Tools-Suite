const pool = require('../../config/db');
const asyncHandler = require('../../utils/asyncHandler');

// The anti-sleep ping: a trivial query that resets Supabase's inactivity
// clock without touching or locking any real table.
const keepAlive = asyncHandler(async (req, res) => {
  const startedAt = Date.now();
  await pool.query('SELECT 1');
  res.json({ status: 'ok', pinged: true, latencyMs: Date.now() - startedAt, timestamp: new Date().toISOString() });
});

module.exports = { keepAlive };
