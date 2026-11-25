const jwt = require('jsonwebtoken');
const ApiError = require('../utils/ApiError');
const env = require('../config/env');
const pool = require('../config/db');
const { authClient } = require('../config/supabase');
const { maybeTriggerKeepAlive } = require('../utils/keepAlivePing');
const { resolveCapability } = require('../utils/capabilities');

// Tries our own JWT first (fast, no network/DB round-trip — this is the path
// tokens from POST /api/auth/login take).
function verifyLocalToken(token) {
  try {
    return jwt.verify(token, env.jwtSecret); // { sub, role, email }
  } catch {
    return null;
  }
}

// Falls back to a Supabase Auth access token. authClient is null when
// SUPABASE_URL/SUPABASE_ANON_KEY aren't configured, so this is a no-op in
// local-only setups.
async function verifySupabaseToken(token) {
  if (!authClient) return null;
  const { data, error } = await authClient.auth.getUser(token);
  if (error || !data?.user) return null;
  return data.user; // { id, email, ... }
}

// The Supabase token only proves *identity*. The role that authorize() below
// enforces always comes from our own public.users row (kept in sync by the
// auth-sync trigger in db/schema.sql), never from token/user_metadata claims
// — so RBAC can't be widened by anything a client controls.
async function loadLocalUser(id) {
  const { rows } = await pool.query(`SELECT id, email, role, is_active FROM users WHERE id = $1`, [id]);
  return rows[0] || null;
}

// Verifies the bearer token — either a locally-issued JWT or a Supabase Auth
// access token — and attaches { id, role, email } to req.user. Either way,
// req.user ends up sourced from our own users table.
async function authenticate(req, res, next) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) {
    return next(new ApiError(401, 'Missing or malformed Authorization header'));
  }

  try {
    const localPayload = verifyLocalToken(token);
    if (localPayload) {
      req.user = { id: localPayload.sub, role: localPayload.role, email: localPayload.email };
      maybeTriggerKeepAlive(req.user.role);
      return next();
    }

    const supabaseUser = await verifySupabaseToken(token);
    if (!supabaseUser) {
      return next(new ApiError(401, 'Invalid or expired token'));
    }

    const localUser = await loadLocalUser(supabaseUser.id);
    if (!localUser || !localUser.is_active) {
      return next(new ApiError(403, 'Account is not provisioned or has been deactivated'));
    }

    req.user = { id: localUser.id, role: localUser.role, email: localUser.email };
    maybeTriggerKeepAlive(req.user.role);
    next();
  } catch (err) {
    next(err);
  }
}

// SUPER_ADMIN always passes; every other role must be explicitly listed.
// Unchanged from before — RBAC enforcement is identical regardless of which
// token type authenticate() accepted above.
function authorize(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) return next(new ApiError(401, 'Authentication required'));
    if (req.user.role === 'SUPER_ADMIN') return next();
    if (!allowedRoles.includes(req.user.role)) {
      return next(new ApiError(403, `Role '${req.user.role}' is not permitted to perform this action`));
    }
    next();
  };
}

// Real (non-decorative) enforcement of the Access Matrix: checks
// user_permissions → role_permissions → default, live from the DB, on every
// request — unlike authorize() above, which only ever checks the static
// role list passed in at route-registration time and ignores the matrix
// entirely.
function requireCapability(capability) {
  return async (req, res, next) => {
    try {
      if (!req.user) return next(new ApiError(401, 'Authentication required'));
      const granted = await resolveCapability(req.user, capability);
      if (!granted) {
        return next(new ApiError(403, `Missing capability: ${capability}`));
      }
      next();
    } catch (err) {
      next(err);
    }
  };
}

module.exports = { authenticate, authorize, requireCapability };
