const pool = require('../../config/db');
const asyncHandler = require('../../utils/asyncHandler');
const ApiError = require('../../utils/ApiError');
const env = require('../../config/env');

const SESSION_STATUSES = ['DRAFT', 'SCHEDULED', 'ONGOING', 'COMPLETED', 'CANCELLED'];
const SESSION_SPEAKER_ROLES = ['KEYNOTE', 'MODERATOR', 'PANELIST', 'PRESENTER', 'CO_PRESENTER'];

const BASE_SELECT = `
  SELECT s.*,
         t.name AS track_name,
         v.name AS venue_name,
         sp.full_name AS primary_speaker_name
  FROM sessions s
  LEFT JOIN tracks t ON t.id = s.track_id
  LEFT JOIN venues v ON v.id = s.venue_id
  LEFT JOIN speakers sp ON sp.id = s.primary_speaker_id
`;

async function checkVenueOverlap(venueId, startTime, endTime, excludeSessionId = null) {
  if (!venueId || !startTime || !endTime) return;

  const { rows } = await pool.query(
    `SELECT id, title, start_time, end_time
     FROM sessions
     WHERE venue_id = $1
       AND status NOT IN ('CANCELLED')
       AND ($2::uuid IS NULL OR id != $2)
       AND (start_time, end_time) OVERLAPS ($3::timestamptz, $4::timestamptz)
     LIMIT 1`,
    [venueId, excludeSessionId, startTime, endTime]
  );

  if (rows[0]) {
    throw new ApiError(409, `Venue double-booking conflict with session "${rows[0].title}"`, {
      conflictingSession: rows[0],
    });
  }
}

async function checkVenueCapacity(venueId, sessionCapacity) {
  if (!venueId || sessionCapacity === undefined || sessionCapacity === null) return;
  const { rows } = await pool.query(`SELECT capacity, name FROM venues WHERE id = $1`, [venueId]);
  if (rows[0] && rows[0].capacity !== null && sessionCapacity > rows[0].capacity) {
    throw new ApiError(
      400,
      `Session capacity (${sessionCapacity}) exceeds venue "${rows[0].name}" capacity (${rows[0].capacity})`
    );
  }
}

function validateEventWindow(sessionDay) {
  if (!sessionDay) return;

  const eventStart = new Date(env.eventStartDate);
  const eventEnd = new Date(eventStart);
  eventEnd.setDate(eventEnd.getDate() + (env.eventDayCount - 1)); // e.g. 3-day window: Day 1, 2, 3

  const target = new Date(sessionDay);

  // Normalize dates to YYYY-MM-DD for strict window comparison
  const targetStr = target.toISOString().slice(0, 10);
  const startStr = eventStart.toISOString().slice(0, 10);
  const endStr = eventEnd.toISOString().slice(0, 10);

  if (targetStr < startStr || targetStr > endStr) {
    throw new ApiError(
      400,
      `Session date (${targetStr}) must fall within the 3-day Summit window (${startStr} to ${endStr})`
    );
  }
}

const list = asyncHandler(async (req, res) => {
  const { day, trackId, status, venueId } = req.query;
  const conditions = [];
  const params = [];
  if (day) { params.push(day); conditions.push(`s.session_day = $${params.length}`); }
  if (trackId) { params.push(trackId); conditions.push(`s.track_id = $${params.length}`); }
  if (venueId) { params.push(venueId); conditions.push(`s.venue_id = $${params.length}`); }
  if (status) { params.push(status); conditions.push(`s.status = $${params.length}`); }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const { rows } = await pool.query(`${BASE_SELECT} ${where} ORDER BY s.start_time ASC`, params);
  res.json(rows);
});

const getById = asyncHandler(async (req, res) => {
  const { rows } = await pool.query(`${BASE_SELECT} WHERE s.id = $1`, [req.params.id]);
  if (!rows[0]) throw new ApiError(404, 'Session not found');

  const { rows: panel } = await pool.query(
    `SELECT sp.id, sp.full_name, ss.speaker_role
     FROM session_speakers ss
     JOIN speakers sp ON sp.id = ss.speaker_id
     WHERE ss.session_id = $1`,
    [req.params.id]
  );
  res.json({ ...rows[0], panel });
});

const create = asyncHandler(async (req, res) => {
  const { title, description, trackId, venueId, primarySpeakerId, sessionDay, startTime, endTime, capacity, isHybrid } = req.body;
  if (!title || !sessionDay || !startTime || !endTime) {
    throw new ApiError(400, 'title, sessionDay, startTime, and endTime are required');
  }

  // Validations
  validateEventWindow(sessionDay);
  await checkVenueCapacity(venueId, capacity);
  await checkVenueOverlap(venueId, startTime, endTime);

  const { rows } = await pool.query(
    `INSERT INTO sessions
       (title, description, track_id, venue_id, primary_speaker_id, session_day, start_time, end_time, capacity, is_hybrid, created_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
     RETURNING *`,
    [title, description || null, trackId || null, venueId || null, primarySpeakerId || null,
     sessionDay, startTime, endTime, capacity ?? null, isHybrid || false, req.user.id]
  );
  res.status(201).json(rows[0]);
});

const update = asyncHandler(async (req, res) => {
  const { title, description, trackId, venueId, primarySpeakerId, sessionDay, startTime, endTime, capacity, isHybrid } = req.body;

  const { rows: existing } = await pool.query(`SELECT * FROM sessions WHERE id = $1`, [req.params.id]);
  if (!existing[0]) throw new ApiError(404, 'Session not found');

  const targetDay = sessionDay || existing[0].session_day;
  const targetStart = startTime || existing[0].start_time;
  const targetEnd = endTime || existing[0].end_time;
  const targetVenue = venueId !== undefined ? venueId : existing[0].venue_id;
  const targetCap = capacity !== undefined ? capacity : existing[0].capacity;

  // Only re-validate the event window if the day is actually changing —
  // otherwise a session created before a config change (or via the seed
  // script) becomes permanently uneditable just for resubmitting its own
  // unchanged date (see AUDIT.md #2).
  const existingDayStr = String(existing[0].session_day).slice(0, 10);
  if (sessionDay && sessionDay.slice(0, 10) !== existingDayStr) validateEventWindow(sessionDay);
  if (targetVenue && targetCap !== undefined && targetCap !== null) await checkVenueCapacity(targetVenue, targetCap);
  if (targetVenue && targetStart && targetEnd) {
    await checkVenueOverlap(targetVenue, targetStart, targetEnd, req.params.id);
  }

  const { rows } = await pool.query(
    `UPDATE sessions SET
       title = COALESCE($1, title),
       description = COALESCE($2, description),
       track_id = COALESCE($3, track_id),
       venue_id = COALESCE($4, venue_id),
       primary_speaker_id = COALESCE($5, primary_speaker_id),
       session_day = COALESCE($6, session_day),
       start_time = COALESCE($7, start_time),
       end_time = COALESCE($8, end_time),
       capacity = COALESCE($9, capacity),
       is_hybrid = COALESCE($10, is_hybrid),
       updated_at = now()
     WHERE id = $11
     RETURNING *`,
    [title || null, description ?? null, trackId || null, venueId || null, primarySpeakerId || null,
     sessionDay || null, startTime || null, endTime || null, capacity ?? null, isHybrid ?? null, req.params.id]
  );
  res.json(rows[0]);
});

const updateStatus = asyncHandler(async (req, res) => {
  const { status } = req.body;
  if (!SESSION_STATUSES.includes(status)) {
    throw new ApiError(400, `status must be one of: ${SESSION_STATUSES.join(', ')}`);
  }
  const { rows } = await pool.query(
    `UPDATE sessions SET status = $1, updated_at = now() WHERE id = $2 RETURNING *`,
    [status, req.params.id]
  );
  if (!rows[0]) throw new ApiError(404, 'Session not found');
  res.json(rows[0]);
});

const remove = asyncHandler(async (req, res) => {
  const { rowCount } = await pool.query(`DELETE FROM sessions WHERE id = $1`, [req.params.id]);
  if (!rowCount) throw new ApiError(404, 'Session not found');
  res.status(204).send();
});

const addPanelSpeaker = asyncHandler(async (req, res) => {
  const { speakerId, speakerRole } = req.body;
  if (!speakerId) throw new ApiError(400, 'speakerId is required');
  const role = speakerRole || 'PANELIST';
  if (!SESSION_SPEAKER_ROLES.includes(role)) {
    throw new ApiError(400, `speakerRole must be one of: ${SESSION_SPEAKER_ROLES.join(', ')}`);
  }
  const { rows } = await pool.query(
    `INSERT INTO session_speakers (session_id, speaker_id, speaker_role)
     VALUES ($1, $2, $3)
     ON CONFLICT (session_id, speaker_id) DO UPDATE SET speaker_role = EXCLUDED.speaker_role
     RETURNING *`,
    [req.params.id, speakerId, role]
  );
  res.status(201).json(rows[0]);
});

const removePanelSpeaker = asyncHandler(async (req, res) => {
  const { rowCount } = await pool.query(
    `DELETE FROM session_speakers WHERE session_id = $1 AND speaker_id = $2`,
    [req.params.id, req.params.speakerId]
  );
  if (!rowCount) throw new ApiError(404, 'Speaker is not on this session panel');
  res.status(204).send();
});

module.exports = { list, getById, create, update, updateStatus, remove, addPanelSpeaker, removePanelSpeaker };
