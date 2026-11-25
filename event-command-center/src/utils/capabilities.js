const pool = require('../config/db');
const { CAPABILITY_KEYS } = require('../config/capabilities');

// Resolution order: a per-user override always wins, then the user's role
// default, then a bare fallback. SUPER_ADMIN defaults to granted for any
// capability with no explicit row (so newly-added capabilities don't
// silently lock admins out) — every other role defaults to denied. The one
// exception is nav.users for SUPER_ADMIN, which is hard-locked true: it's
// the only way into this very matrix, so a mistaken revoke here can never
// lock every admin out of Users & Access Admin (mirrors the UI's disabled
// toggle for that cell).
async function resolveCapability(user, capability) {
  if (user.role === 'SUPER_ADMIN' && capability === 'nav.users') return true;

  const { rows: userRows } = await pool.query(
    `SELECT granted FROM user_permissions WHERE user_id = $1 AND capability = $2`,
    [user.id, capability]
  );
  if (userRows[0]) return userRows[0].granted;

  const { rows: roleRows } = await pool.query(
    `SELECT granted FROM role_permissions WHERE role = $1 AND capability = $2`,
    [user.role, capability]
  );
  if (roleRows[0]) return roleRows[0].granted;

  return user.role === 'SUPER_ADMIN';
}

// Batch variant for /auth/me — resolves every known capability in two
// queries instead of one round-trip per key.
async function resolveAllCapabilities(user) {
  const result = {};
  for (const key of CAPABILITY_KEYS) result[key] = user.role === 'SUPER_ADMIN';
  result['nav.users'] = result['nav.users'] || user.role === 'SUPER_ADMIN';

  const { rows: roleRows } = await pool.query(
    `SELECT capability, granted FROM role_permissions WHERE role = $1`,
    [user.role]
  );
  for (const row of roleRows) result[row.capability] = row.granted;

  const { rows: userRows } = await pool.query(
    `SELECT capability, granted FROM user_permissions WHERE user_id = $1`,
    [user.id]
  );
  for (const row of userRows) result[row.capability] = row.granted;

  if (user.role === 'SUPER_ADMIN') result['nav.users'] = true;

  return result;
}

module.exports = { resolveCapability, resolveAllCapabilities };
