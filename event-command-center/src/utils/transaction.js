const pool = require('../config/db');

// Runs `work` inside a single BEGIN/COMMIT block, rolling back on any error.
// Used by cascade services so a status update and the tasks/notifications it
// spawns either all land together or none do.
async function withTransaction(work) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

module.exports = { withTransaction };
