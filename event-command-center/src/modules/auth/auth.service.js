const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const pool = require('../../config/db');
const env = require('../../config/env');
const ApiError = require('../../utils/ApiError');
const { resolveAllCapabilities } = require('../../utils/capabilities');

async function login(email, password) {
  const { rows } = await pool.query(
    `SELECT id, full_name, email, password_hash, role, is_active FROM users WHERE email = $1`,
    [email]
  );
  const user = rows[0];
  if (!user || !user.is_active || !user.password_hash) {
    // No password_hash means this account was provisioned via Supabase Auth
    // (see the auth-sync trigger in db/schema.sql) — it has no local
    // password to check and must sign in through Supabase instead.
    throw new ApiError(401, 'Invalid credentials');
  }

  const match = await bcrypt.compare(password, user.password_hash);
  if (!match) {
    throw new ApiError(401, 'Invalid credentials');
  }

  const token = jwt.sign({ sub: user.id, role: user.role, email: user.email }, env.jwtSecret, {
    expiresIn: env.jwtExpiresIn,
  });

  const capabilities = await resolveAllCapabilities({ id: user.id, role: user.role });

  return {
    token,
    user: { id: user.id, fullName: user.full_name, email: user.email, role: user.role },
    capabilities,
  };
}

module.exports = { login };
