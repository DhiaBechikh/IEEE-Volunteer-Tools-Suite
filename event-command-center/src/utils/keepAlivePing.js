const pool = require('../config/db');

// Supabase pauses a free-tier project after 7 days with no database
// activity. Rather than run a separate in-process timer (unreliable on
// serverless, where the process itself may not stay warm), this piggybacks
// on real traffic: administrative roles hitting the API opportunistically
// re-arm the inactivity clock with a throttled, fire-and-forget `SELECT 1`.
// The dedicated GET /api/system/keep-alive + Vercel Cron (vercel.json) is
// the primary mechanism; this is a cheap secondary safety net.
const ADMIN_ROLES = new Set(['SUPER_ADMIN', 'PROGRAM_MANAGER', 'TREASURER']);
const MIN_INTERVAL_MS = 6 * 60 * 60 * 1000; // at most once per 6h

let lastPingAt = 0;

function maybeTriggerKeepAlive(role) {
  if (!ADMIN_ROLES.has(role)) return;

  const now = Date.now();
  if (now - lastPingAt < MIN_INTERVAL_MS) return;
  lastPingAt = now;

  // Never awaited by the caller — must not add latency to the request, and
  // a failure here must never surface as a request error.
  pool.query('SELECT 1').catch((err) => {
    console.error('Keep-alive ping failed:', err.message);
  });
}

module.exports = { maybeTriggerKeepAlive };
