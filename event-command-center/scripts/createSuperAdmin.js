const bcrypt = require('bcrypt');
const { Pool } = require('pg');
require('dotenv').config();

// One-time bootstrap for the first SUPER_ADMIN account. Credentials come from
// the environment, never from source — this is the only account not created
// through the /api/users CRUD endpoint (everything after this is self-service).
async function main() {
  const email = process.env.ADMIN_EMAIL;
  const password = process.env.ADMIN_PASSWORD;
  const fullName = process.env.ADMIN_NAME;

  if (!email || !password || !fullName) {
    console.error('Set ADMIN_EMAIL, ADMIN_PASSWORD, and ADMIN_NAME before running this script.');
    process.exit(1);
  }

  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  try {
    const passwordHash = await bcrypt.hash(password, 12);
    const { rows } = await pool.query(
      `INSERT INTO users (full_name, email, password_hash, role)
       VALUES ($1, $2, $3, 'SUPER_ADMIN')
       ON CONFLICT (email) DO UPDATE SET password_hash = EXCLUDED.password_hash
       RETURNING id, email, role`,
      [fullName, email, passwordHash]
    );
    console.log('SUPER_ADMIN ready:', rows[0]);
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
