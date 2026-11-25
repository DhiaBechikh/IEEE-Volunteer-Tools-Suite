const pool = require('../../config/db');
const asyncHandler = require('../../utils/asyncHandler');
const ApiError = require('../../utils/ApiError');

const MILESTONE_STATUSES = ['PLANNED', 'IN_PROGRESS', 'DONE', 'MISSED'];

function parseChannels(channels) {
  if (channels === undefined) return undefined;
  if (!Array.isArray(channels)) throw new ApiError(400, 'channels must be an array of strings');
  return channels.filter((c) => typeof c === 'string' && c.trim()).map((c) => c.trim());
}

const BASE_SELECT = `
  SELECT mm.*, se.title AS session_title
  FROM media_milestones mm
  LEFT JOIN sessions se ON se.id = mm.related_session_id
`;

const list = asyncHandler(async (req, res) => {
  const { status } = req.query;
  const params = [];
  let where = '';
  if (status) { params.push(status); where = `WHERE mm.status = $1`; }
  const { rows } = await pool.query(`${BASE_SELECT} ${where} ORDER BY mm.milestone_date ASC`, params);
  res.json(rows);
});

const create = asyncHandler(async (req, res) => {
  const { title, description, channels, linkUrl, milestoneDate, relatedSessionId } = req.body;
  if (!title || !milestoneDate) throw new ApiError(400, 'title and milestoneDate are required');
  const { rows } = await pool.query(
    `INSERT INTO media_milestones (title, description, channels, link_url, milestone_date, related_session_id, created_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
    [title, description || null, parseChannels(channels) || [], linkUrl || null, milestoneDate, relatedSessionId || null, req.user.id]
  );
  res.status(201).json(rows[0]);
});

const update = asyncHandler(async (req, res) => {
  const { title, description, channels, linkUrl, milestoneDate, relatedSessionId } = req.body;
  const { rows } = await pool.query(
    `UPDATE media_milestones SET
       title = COALESCE($1, title),
       description = COALESCE($2, description),
       channels = COALESCE($3, channels),
       link_url = COALESCE($4, link_url),
       milestone_date = COALESCE($5, milestone_date),
       related_session_id = COALESCE($6, related_session_id),
       updated_at = now()
     WHERE id = $7 RETURNING *`,
    [title || null, description ?? null, parseChannels(channels) ?? null, linkUrl ?? null, milestoneDate || null, relatedSessionId || null, req.params.id]
  );
  if (!rows[0]) throw new ApiError(404, 'Media milestone not found');
  res.json(rows[0]);
});

const updateStatus = asyncHandler(async (req, res) => {
  const { status } = req.body;
  if (!MILESTONE_STATUSES.includes(status)) {
    throw new ApiError(400, `status must be one of: ${MILESTONE_STATUSES.join(', ')}`);
  }
  const { rows } = await pool.query(
    `UPDATE media_milestones SET status = $1, updated_at = now() WHERE id = $2 RETURNING *`,
    [status, req.params.id]
  );
  if (!rows[0]) throw new ApiError(404, 'Media milestone not found');
  res.json(rows[0]);
});

const remove = asyncHandler(async (req, res) => {
  const { rowCount } = await pool.query(`DELETE FROM media_milestones WHERE id = $1`, [req.params.id]);
  if (!rowCount) throw new ApiError(404, 'Media milestone not found');
  res.status(204).send();
});

module.exports = { list, create, update, updateStatus, remove };
