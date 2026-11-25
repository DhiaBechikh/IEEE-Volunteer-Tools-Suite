const pool = require('../../config/db');
const asyncHandler = require('../../utils/asyncHandler');
const ApiError = require('../../utils/ApiError');

const ASSET_TYPES = ['LOGO', 'RULEBOOK', 'BANNER', 'VIDEO', 'SOCIAL_POST', 'PRESS_KIT', 'OTHER'];
const ASSET_STATUSES = ['NOT_STARTED', 'IN_PROGRESS', 'READY', 'PUBLISHED'];

const BASE_SELECT = `
  SELECT ma.*, u.full_name AS owner_name,
         s.company_name AS sponsor_name, se.title AS session_title
  FROM media_assets ma
  LEFT JOIN users u ON u.id = ma.owner_user_id
  LEFT JOIN sponsorships sp ON sp.id = ma.related_sponsorship_id
  LEFT JOIN sponsors s ON s.id = sp.sponsor_id
  LEFT JOIN sessions se ON se.id = ma.related_session_id
`;

const list = asyncHandler(async (req, res) => {
  const { status, assetType } = req.query;
  const conditions = [];
  const params = [];
  if (status) { params.push(status); conditions.push(`ma.status = $${params.length}`); }
  if (assetType) { params.push(assetType); conditions.push(`ma.asset_type = $${params.length}`); }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const { rows } = await pool.query(`${BASE_SELECT} ${where} ORDER BY ma.due_date ASC NULLS LAST, ma.created_at DESC`, params);
  res.json(rows);
});

const getById = asyncHandler(async (req, res) => {
  const { rows } = await pool.query(`${BASE_SELECT} WHERE ma.id = $1`, [req.params.id]);
  if (!rows[0]) throw new ApiError(404, 'Media asset not found');
  res.json(rows[0]);
});

const create = asyncHandler(async (req, res) => {
  const { name, assetType, ownerUserId, relatedSponsorshipId, relatedSessionId, assetUrl, dueDate, notes } = req.body;
  if (!name) throw new ApiError(400, 'name is required');
  if (assetType && !ASSET_TYPES.includes(assetType)) {
    throw new ApiError(400, `assetType must be one of: ${ASSET_TYPES.join(', ')}`);
  }
  const { rows } = await pool.query(
    `INSERT INTO media_assets (name, asset_type, owner_user_id, related_sponsorship_id, related_session_id, asset_url, due_date, notes, created_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
     RETURNING *`,
    [name, assetType || 'OTHER', ownerUserId || null, relatedSponsorshipId || null,
     relatedSessionId || null, assetUrl || null, dueDate || null, notes || null, req.user.id]
  );
  res.status(201).json(rows[0]);
});

const update = asyncHandler(async (req, res) => {
  const { name, assetType, ownerUserId, relatedSponsorshipId, relatedSessionId, assetUrl, dueDate, notes } = req.body;
  if (assetType && !ASSET_TYPES.includes(assetType)) {
    throw new ApiError(400, `assetType must be one of: ${ASSET_TYPES.join(', ')}`);
  }
  const { rows } = await pool.query(
    `UPDATE media_assets SET
       name = COALESCE($1, name),
       asset_type = COALESCE($2, asset_type),
       owner_user_id = COALESCE($3, owner_user_id),
       related_sponsorship_id = COALESCE($4, related_sponsorship_id),
       related_session_id = COALESCE($5, related_session_id),
       asset_url = COALESCE($6, asset_url),
       due_date = COALESCE($7, due_date),
       notes = COALESCE($8, notes),
       updated_at = now()
     WHERE id = $9 RETURNING *`,
    [name || null, assetType || null, ownerUserId || null, relatedSponsorshipId || null,
     relatedSessionId || null, assetUrl || null, dueDate || null, notes ?? null, req.params.id]
  );
  if (!rows[0]) throw new ApiError(404, 'Media asset not found');
  res.json(rows[0]);
});

const updateStatus = asyncHandler(async (req, res) => {
  const { status } = req.body;
  if (!ASSET_STATUSES.includes(status)) {
    throw new ApiError(400, `status must be one of: ${ASSET_STATUSES.join(', ')}`);
  }
  const { rows } = await pool.query(
    `UPDATE media_assets SET status = $1, updated_at = now() WHERE id = $2 RETURNING *`,
    [status, req.params.id]
  );
  if (!rows[0]) throw new ApiError(404, 'Media asset not found');
  res.json(rows[0]);
});

const remove = asyncHandler(async (req, res) => {
  const { rowCount } = await pool.query(`DELETE FROM media_assets WHERE id = $1`, [req.params.id]);
  if (!rowCount) throw new ApiError(404, 'Media asset not found');
  res.status(204).send();
});

module.exports = { list, getById, create, update, updateStatus, remove };
