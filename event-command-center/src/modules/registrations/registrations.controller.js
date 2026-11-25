const pool = require('../../config/db');
const asyncHandler = require('../../utils/asyncHandler');
const ApiError = require('../../utils/ApiError');
const service = require('./registrations.service');

const TYPES = ['SYMPOSIUM', 'HACKATHON', 'BOTH'];
const TEAM_STATUSES = ['FORMING', 'COMPLETE', 'WITHDRAWN'];

const BASE_SELECT = `
  SELECT r.*, t.name AS team_name
  FROM registrations r
  LEFT JOIN hackathon_teams t ON t.id = r.team_id
`;

// ---------------------------------------------------------------------------
// Registrations (participants)
// ---------------------------------------------------------------------------

const list = asyncHandler(async (req, res) => {
  const { status, type, teamId } = req.query;
  const conditions = [];
  const params = [];
  if (status) { params.push(status); conditions.push(`r.status = $${params.length}`); }
  if (type) { params.push(type); conditions.push(`r.registration_type = $${params.length}`); }
  if (teamId) { params.push(teamId); conditions.push(`r.team_id = $${params.length}`); }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const { rows } = await pool.query(`${BASE_SELECT} ${where} ORDER BY r.registered_at DESC`, params);
  res.json(rows);
});

const getById = asyncHandler(async (req, res) => {
  const { rows } = await pool.query(`${BASE_SELECT} WHERE r.id = $1`, [req.params.id]);
  if (!rows[0]) throw new ApiError(404, 'Registration not found');
  res.json(rows[0]);
});

// Headcount vs. seated capacity. Only CONFIRMED and PENDING count toward the
// figure the Logistics team has to plan catering and seating for —
// WAITLISTED and CANCELLED explicitly do not.
const capacity = asyncHandler(async (req, res) => {
  res.json(await service.getCapacity());
});

const create = asyncHandler(async (req, res) => {
  const {
    fullName, email, phone, affiliation, registrationType,
    teamId, dietaryNotes, tshirtSize, notes,
  } = req.body;
  if (!fullName) throw new ApiError(400, 'fullName is required');
  if (!email) throw new ApiError(400, 'email is required');
  if (registrationType && !TYPES.includes(registrationType)) {
    throw new ApiError(400, `registrationType must be one of: ${TYPES.join(', ')}`);
  }
  const type = registrationType || 'SYMPOSIUM';
  if (teamId && type === 'SYMPOSIUM') {
    throw new ApiError(400, 'A team can only be assigned to a HACKATHON or BOTH registration');
  }

  try {
    // Service-owned so the insert and its capacity-overflow escalation share
    // one transaction.
    const result = await service.createRegistration(
      { fullName, email, phone, affiliation, registrationType: type, teamId, dietaryNotes, tshirtSize, notes },
      req.user
    );
    res.status(201).json(result);
  } catch (err) {
    // email is UNIQUE (23505 = unique_violation) — surface the duplicate as a
    // clear 409 rather than a raw constraint error, since re-registering with
    // an existing address is a common user mistake.
    if (err.code === '23505') throw new ApiError(409, `${email} is already registered`);
    throw err;
  }
});

const update = asyncHandler(async (req, res) => {
  const {
    fullName, email, phone, affiliation, registrationType,
    teamId, dietaryNotes, tshirtSize, notes,
  } = req.body;
  if (registrationType && !TYPES.includes(registrationType)) {
    throw new ApiError(400, `registrationType must be one of: ${TYPES.join(', ')}`);
  }
  // team_id needs real "explicitly clear to unassign" support (the
  // frontend's "— Unassigned —" option sends teamId: null on purpose) —
  // COALESCE can't tell "omitted from this PATCH" apart from "explicitly
  // set to null" once both collapse to a SQL NULL parameter, so it's only
  // written when the caller actually included the key, and set outright
  // (not COALESCEd) when they did.
  const setTeamId = Object.prototype.hasOwnProperty.call(req.body, 'teamId');
  const { rows } = await pool.query(
    `UPDATE registrations SET
       full_name = COALESCE($1, full_name),
       email = COALESCE($2, email),
       phone = COALESCE($3, phone),
       affiliation = COALESCE($4, affiliation),
       registration_type = COALESCE($5::registration_type, registration_type),
       team_id = CASE WHEN $6 THEN $7 ELSE team_id END,
       dietary_notes = COALESCE($8, dietary_notes),
       tshirt_size = COALESCE($9, tshirt_size),
       notes = COALESCE($10, notes)
     WHERE id = $11 RETURNING *`,
    [fullName || null, email || null, phone ?? null, affiliation ?? null,
      registrationType || null, setTeamId, teamId || null, dietaryNotes ?? null,
      tshirtSize ?? null, notes ?? null, req.params.id]
  );
  if (!rows[0]) throw new ApiError(404, 'Registration not found');
  res.json(rows[0]);
});

// Delegates to the service: confirming a participant can tip the event over
// venue capacity, which the Logistics team needs told about.
const updateStatus = asyncHandler(async (req, res) => {
  const result = await service.transitionStatus(req.params.id, req.body.status, req.user);
  res.json(result);
});

const remove = asyncHandler(async (req, res) => {
  const { rowCount } = await pool.query(`DELETE FROM registrations WHERE id = $1`, [req.params.id]);
  if (!rowCount) throw new ApiError(404, 'Registration not found');
  res.status(204).send();
});

// ---------------------------------------------------------------------------
// Hackathon teams
// ---------------------------------------------------------------------------

const TEAM_SELECT = `
  SELECT t.*, tr.name AS track_name,
    (SELECT COUNT(*) FROM registrations r WHERE r.team_id = t.id AND r.status <> 'CANCELLED')::int AS member_count
  FROM hackathon_teams t
  LEFT JOIN tracks tr ON tr.id = t.track_id
`;

const listTeams = asyncHandler(async (req, res) => {
  const { rows } = await pool.query(`${TEAM_SELECT} ORDER BY t.name ASC`);
  res.json(rows);
});

const createTeam = asyncHandler(async (req, res) => {
  const { name, projectIdea, trackId, maxMembers, notes } = req.body;
  if (!name) throw new ApiError(400, 'name is required');
  if (maxMembers !== undefined && (!Number.isInteger(maxMembers) || maxMembers < 1)) {
    throw new ApiError(400, 'maxMembers must be a positive integer');
  }
  const { rows } = await pool.query(
    `INSERT INTO hackathon_teams (name, project_idea, track_id, max_members, notes, created_by)
     VALUES ($1,$2,$3,COALESCE($4,4),$5,$6) RETURNING *`,
    [name, projectIdea || null, trackId || null, maxMembers ?? null, notes || null, req.user.id]
  );
  res.status(201).json(rows[0]);
});

const updateTeam = asyncHandler(async (req, res) => {
  const { name, projectIdea, trackId, status, maxMembers, notes } = req.body;
  if (status && !TEAM_STATUSES.includes(status)) {
    throw new ApiError(400, `status must be one of: ${TEAM_STATUSES.join(', ')}`);
  }
  // Same "explicitly clear vs. omitted" distinction as registrations.update
  // above — the frontend's "— None —" track option sends trackId: null on
  // purpose, which plain COALESCE would silently ignore.
  const setTrackId = Object.prototype.hasOwnProperty.call(req.body, 'trackId');
  const { rows } = await pool.query(
    `UPDATE hackathon_teams SET
       name = COALESCE($1, name),
       project_idea = COALESCE($2, project_idea),
       track_id = CASE WHEN $3 THEN $4 ELSE track_id END,
       status = COALESCE($5::team_status, status),
       max_members = COALESCE($6, max_members),
       notes = COALESCE($7, notes)
     WHERE id = $8 RETURNING *`,
    [name || null, projectIdea ?? null, setTrackId, trackId || null, status || null,
      maxMembers ?? null, notes ?? null, req.params.id]
  );
  if (!rows[0]) throw new ApiError(404, 'Hackathon team not found');
  res.json(rows[0]);
});

const removeTeam = asyncHandler(async (req, res) => {
  // registrations.team_id is ON DELETE SET NULL, so members survive as
  // unaffiliated participants rather than vanishing with the team.
  const { rowCount } = await pool.query(`DELETE FROM hackathon_teams WHERE id = $1`, [req.params.id]);
  if (!rowCount) throw new ApiError(404, 'Hackathon team not found');
  res.status(204).send();
});

module.exports = {
  list, getById, capacity, create, update, updateStatus, remove,
  listTeams, createTeam, updateTeam, removeTeam,
};
