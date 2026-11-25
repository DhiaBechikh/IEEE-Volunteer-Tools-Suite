const pool = require('../../config/db');
const asyncHandler = require('../../utils/asyncHandler');
const ApiError = require('../../utils/ApiError');
const env = require('../../config/env');

// Summit operating hours for the availability view. Not env-configurable —
// unlike EVENT_START_DATE this isn't a "no hardcoding real data" violation,
// it's a fixed operating assumption — but centralized here instead of as
// inline magic numbers, and expressed in local time (no 'Z' suffix) to match
// how session start_time/end_time are actually stored (see AUDIT.md #12).
const DAY_OPERATING_START_HHMM = '08:00:00';
const DAY_OPERATING_END_HHMM = '20:00:00';

const list = asyncHandler(async (req, res) => {
  const { isVirtual, minCapacity, q } = req.query;
  const conditions = [];
  const params = [];

  if (isVirtual !== undefined) {
    params.push(isVirtual === 'true');
    conditions.push(`v.is_virtual = $${params.length}`);
  }
  if (minCapacity) {
    params.push(parseInt(minCapacity, 10));
    conditions.push(`v.capacity >= $${params.length}`);
  }
  if (q) {
    params.push(`%${q}%`);
    conditions.push(`(v.name ILIKE $${params.length} OR v.location_details ILIKE $${params.length})`);
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const { rows } = await pool.query(
    `SELECT v.*, u.full_name AS created_by_name
     FROM venues v
     LEFT JOIN users u ON u.id = v.created_by
     ${where}
     ORDER BY v.name ASC`,
    params
  );
  res.json(rows);
});

const getById = asyncHandler(async (req, res) => {
  const { rows } = await pool.query(
    `SELECT v.*, u.full_name AS created_by_name FROM venues v LEFT JOIN users u ON u.id = v.created_by WHERE v.id = $1`,
    [req.params.id]
  );
  if (!rows[0]) throw new ApiError(404, 'Venue not found');
  res.json(rows[0]);
});

const getSessions = asyncHandler(async (req, res) => {
  const { rows } = await pool.query(
    `SELECT s.id, s.title, s.session_day, s.start_time, s.end_time, s.status, s.is_hybrid,
            t.name AS track_name, sp.full_name AS primary_speaker_name
     FROM sessions s
     LEFT JOIN tracks t ON t.id = s.track_id
     LEFT JOIN speakers sp ON sp.id = s.primary_speaker_id
     WHERE s.venue_id = $1
     ORDER BY s.start_time ASC`,
    [req.params.id]
  );
  res.json(rows);
});

const getAvailability = asyncHandler(async (req, res) => {
  const { day } = req.query; // YYYY-MM-DD
  const targetDay = day || env.eventStartDate;

  const { rows: booked } = await pool.query(
    `SELECT id, title, start_time, end_time, status
     FROM sessions
     WHERE venue_id = $1
       AND status NOT IN ('CANCELLED')
       AND session_day::date = $2::date
     ORDER BY start_time ASC`,
    [req.params.id, targetDay]
  );

  // Local time, matching how session start_time/end_time are stored — using
  // 'Z' (UTC) here previously made this silently wrong outside UTC+0.
  const eventStart = new Date(`${targetDay}T${DAY_OPERATING_START_HHMM}`);
  const eventEnd = new Date(`${targetDay}T${DAY_OPERATING_END_HHMM}`);

  const freeWindows = [];
  let currentStart = eventStart;

  for (const b of booked) {
    const bStart = new Date(b.start_time);
    const bEnd = new Date(b.end_time);

    if (bStart > currentStart) {
      freeWindows.push({ start: currentStart.toISOString(), end: bStart.toISOString() });
    }
    if (bEnd > currentStart) {
      currentStart = bEnd;
    }
  }

  if (currentStart < eventEnd) {
    freeWindows.push({ start: currentStart.toISOString(), end: eventEnd.toISOString() });
  }

  res.json({
    day: targetDay,
    booked,
    freeWindows,
  });
});

// Parses a capacity value from the request, rejecting anything that isn't a
// clean non-negative integer instead of letting NaN reach Postgres as a raw
// 500 (AUDIT.md #14).
function parseCapacity(capacity) {
  if (capacity === undefined || capacity === null || capacity === '') return null;
  const n = Number(capacity);
  if (!Number.isInteger(n) || n < 0) {
    throw new ApiError(400, 'capacity must be a non-negative integer');
  }
  return n;
}

const create = asyncHandler(async (req, res) => {
  const { name, isVirtual, capacity, locationDetails, streamUrl, supportsHybrid } = req.body;
  if (!name) throw new ApiError(400, 'name is required');

  const { rows } = await pool.query(
    `INSERT INTO venues (name, is_virtual, capacity, location_details, stream_url, supports_hybrid, created_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
    [
      name,
      Boolean(isVirtual),
      parseCapacity(capacity),
      locationDetails || null,
      streamUrl || null,
      Boolean(supportsHybrid),
      req.user ? req.user.id : null,
    ]
  );
  res.status(201).json(rows[0]);
});

const update = asyncHandler(async (req, res) => {
  const { name, isVirtual, capacity, locationDetails, streamUrl, supportsHybrid } = req.body;
  const { rows } = await pool.query(
    `UPDATE venues SET
       name = COALESCE($1, name),
       is_virtual = COALESCE($2, is_virtual),
       capacity = COALESCE($3, capacity),
       location_details = COALESCE($4, location_details),
       stream_url = COALESCE($5, stream_url),
       supports_hybrid = COALESCE($6, supports_hybrid),
       updated_at = now()
     WHERE id = $7 RETURNING *`,
    [
      name || null,
      isVirtual ?? null,
      parseCapacity(capacity),
      locationDetails ?? null,
      streamUrl || null,
      supportsHybrid ?? null,
      req.params.id,
    ]
  );
  if (!rows[0]) throw new ApiError(404, 'Venue not found');
  res.json(rows[0]);
});

const remove = asyncHandler(async (req, res) => {
  // Delete guard: check if active non-cancelled sessions are assigned to this venue
  const { rows: activeSessions } = await pool.query(
    `SELECT id, title FROM sessions WHERE venue_id = $1 AND status NOT IN ('CANCELLED') LIMIT 5`,
    [req.params.id]
  );

  if (activeSessions.length > 0) {
    throw new ApiError(
      409,
      `Cannot delete venue: ${activeSessions.length} active session(s) are assigned to it. Reassign or cancel them first.`,
      { sessions: activeSessions }
    );
  }

  const { rowCount } = await pool.query(`DELETE FROM venues WHERE id = $1`, [req.params.id]);
  if (!rowCount) throw new ApiError(404, 'Venue not found');
  res.status(204).send();
});

module.exports = { list, getById, getSessions, getAvailability, create, update, remove };
