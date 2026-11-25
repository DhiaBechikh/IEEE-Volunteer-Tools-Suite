const { Pool, types } = require('pg');
const env = require('./env');

// pg's default DATE (OID 1082) parser builds a local-midnight JS Date, which
// then shifts by the server's UTC offset on JSON serialization (e.g.
// 2026-08-19 becomes 2026-08-18T23:00:00Z at UTC+1). DATE columns here are
// pure calendar dates with no timezone meaning, so keep them as the raw
// 'YYYY-MM-DD' string pg already receives from Postgres.
types.setTypeParser(1082, (val) => val);

// Supabase's pooler (both transaction and session mode) requires SSL and
// works best with a small pool per serverless instance. Plain local Postgres
// (dev without Supabase) gets neither, so this stays a no-op there.
const isSupabase = /supabase\.(co|com)/.test(env.databaseUrl);

const pool = new Pool({
  connectionString: env.databaseUrl,
  ssl: isSupabase ? { rejectUnauthorized: false } : false,
  max: env.dbPoolMax || (isSupabase ? 5 : 10),
});

pool.on('error', (err) => {
  console.error('Unexpected error on idle PostgreSQL client', err);
  process.exit(1);
});

module.exports = pool;
