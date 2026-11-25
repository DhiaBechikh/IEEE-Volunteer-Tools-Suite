const pool = require('../../config/db');
const asyncHandler = require('../../utils/asyncHandler');
const ApiError = require('../../utils/ApiError');

const service = require('./compliance.service');

const CATEGORIES = ['UNIVERSITY_APPROVAL', 'INSURANCE', 'VENUE_CONTRACT', 'PERMIT', 'OTHER'];
const OPEN_STATUSES = ['PENDING', 'SUBMITTED', 'AT_RISK'];

const BASE_SELECT = `
  SELECT c.*, u.full_name AS owner_name, d.name AS department_name,
    -- Read-time risk signal, not a stored value: an open item due within 14
    -- days (or already past due) reads as "at risk" regardless of whatever
    -- status it was last set to, so a stale PENDING row still surfaces.
    (c.status = ANY($1::compliance_status[]) AND c.due_date <= CURRENT_DATE + INTERVAL '14 days') AS is_at_risk,
    (c.status = ANY($1::compliance_status[]) AND c.due_date < CURRENT_DATE) AS is_overdue
  FROM compliance_deadlines c
  LEFT JOIN users u ON u.id = c.owner_user_id
  LEFT JOIN departments d ON d.id = c.department_id
`;

const list = asyncHandler(async (req, res) => {
  const { status, category, departmentId } = req.query;
  const conditions = [];
  const params = [OPEN_STATUSES];
  if (status) { params.push(status); conditions.push(`c.status = $${params.length}`); }
  if (category) { params.push(category); conditions.push(`c.category = $${params.length}`); }
  if (departmentId) { params.push(departmentId); conditions.push(`c.department_id = $${params.length}`); }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const { rows } = await pool.query(`${BASE_SELECT} ${where} ORDER BY c.due_date ASC`, params);
  res.json(rows);
});

const getById = asyncHandler(async (req, res) => {
  const { rows } = await pool.query(`${BASE_SELECT} WHERE c.id = $2`, [OPEN_STATUSES, req.params.id]);
  if (!rows[0]) throw new ApiError(404, 'Compliance deadline not found');
  res.json(rows[0]);
});

const create = asyncHandler(async (req, res) => {
  const { title, category, dueDate, ownerUserId, departmentId, notes } = req.body;
  if (!title || !dueDate) throw new ApiError(400, 'title and dueDate are required');
  if (category && !CATEGORIES.includes(category)) {
    throw new ApiError(400, `category must be one of: ${CATEGORIES.join(', ')}`);
  }
  const { rows } = await pool.query(
    `INSERT INTO compliance_deadlines (title, category, due_date, owner_user_id, department_id, notes, created_by)
     VALUES ($1,$2::compliance_category,$3,$4,$5,$6,$7) RETURNING *`,
    [title, category || 'OTHER', dueDate, ownerUserId || null, departmentId || null, notes || null, req.user.id]
  );
  res.status(201).json(rows[0]);
});

const update = asyncHandler(async (req, res) => {
  const { title, category, dueDate, ownerUserId, departmentId, notes } = req.body;
  if (category && !CATEGORIES.includes(category)) {
    throw new ApiError(400, `category must be one of: ${CATEGORIES.join(', ')}`);
  }
  const { rows } = await pool.query(
    `UPDATE compliance_deadlines SET
       title = COALESCE($1, title),
       category = COALESCE($2::compliance_category, category),
       due_date = COALESCE($3, due_date),
       owner_user_id = COALESCE($4, owner_user_id),
       department_id = COALESCE($5, department_id),
       notes = COALESCE($6, notes),
       updated_at = now()
     WHERE id = $7 RETURNING *`,
    [title || null, category || null, dueDate || null, ownerUserId || null, departmentId || null, notes ?? null, req.params.id]
  );
  if (!rows[0]) throw new ApiError(404, 'Compliance deadline not found');
  res.json(rows[0]);
});

// Delegates to the service so AT_RISK/MISSED escalation (CRITICAL task +
// Program Manager and owner notifications) is atomic with the status change.
const updateStatus = asyncHandler(async (req, res) => {
  const result = await service.transitionStatus(req.params.id, req.body.status, req.user);
  res.json(result);
});

const remove = asyncHandler(async (req, res) => {
  const { rowCount } = await pool.query(`DELETE FROM compliance_deadlines WHERE id = $1`, [req.params.id]);
  if (!rowCount) throw new ApiError(404, 'Compliance deadline not found');
  res.status(204).send();
});

module.exports = { list, getById, create, update, updateStatus, remove };
