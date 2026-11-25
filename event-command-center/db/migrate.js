const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');
require('dotenv').config();

// Tracked migration runner. Previously this only ever applied schema.sql —
// which itself bakes in just migration 002 — so a fresh database was left
// missing role_permissions/user_permissions (003), procurement/leads/
// compliance (008), registrations (011), and everything after, with no
// tooling support for catching up. Now every file is tracked in
// schema_migrations and applied at most once, in order, each as its own
// transaction (required for 013, which adds an enum value that can't be
// referenced in the same transaction that created it — 014 depends on
// running as a genuinely separate step, which this now guarantees).
//
// IMPORTANT: this repo's actual production database already had schema.sql
// and migrations 002-015 applied by hand before this tracked runner existed.
// Running this against that database for the first time would try to
// re-apply all of it and fail (e.g. CREATE TYPE on a type that already
// exists). Run db/bootstrap-existing-db-tracking.sql ONCE against that
// database first (see its header comment) to seed schema_migrations with
// what's already applied — then this runner is safe to use from then on,
// for that database and any fresh one alike.
async function migrate() {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        filename    TEXT PRIMARY KEY,
        applied_at  TIMESTAMPTZ NOT NULL DEFAULT now()
      )
    `);

    const { rows } = await pool.query(`SELECT filename FROM schema_migrations`);
    const applied = new Set(rows.map((r) => r.filename));

    if (!applied.has('schema.sql')) {
      const schemaSql = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
      await pool.query(schemaSql);
      await pool.query(
        `INSERT INTO schema_migrations (filename) VALUES ($1), ($2) ON CONFLICT DO NOTHING`,
        ['schema.sql', '002_departments_finance_media.sql']
      );
      applied.add('schema.sql');
      applied.add('002_departments_finance_media.sql');
      console.log('Applied schema.sql (includes migration 002)');
    } else {
      console.log('schema.sql already applied — skipping.');
      // Ensure 002 is marked applied since schema.sql bakes it in
      if (!applied.has('002_departments_finance_media.sql')) {
        await pool.query(
          `INSERT INTO schema_migrations (filename) VALUES ($1) ON CONFLICT DO NOTHING`,
          ['002_departments_finance_media.sql']
        );
        applied.add('002_departments_finance_media.sql');
      }
    }

    const migrationsDir = path.join(__dirname, 'migrations');
    const files = fs.readdirSync(migrationsDir).filter((f) => f.endsWith('.sql')).sort();
    for (const file of files) {
      if (applied.has(file)) {
        console.log(`${file} already applied — skipping.`);
        continue;
      }
      const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
      await pool.query(sql);
      await pool.query(`INSERT INTO schema_migrations (filename) VALUES ($1)`, [file]);
      console.log(`Applied ${file}`);
    }

    console.log('All migrations applied successfully.');
  } finally {
    await pool.end();
  }
}

migrate().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});
