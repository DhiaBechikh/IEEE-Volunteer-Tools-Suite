const pool = require('../../config/db');
const asyncHandler = require('../../utils/asyncHandler');
const ApiError = require('../../utils/ApiError');

const BASE_SELECT = `
  SELECT d.*, u.full_name AS supervisor_name, u.email AS supervisor_email
  FROM departments d
  LEFT JOIN users u ON u.id = d.supervisor_user_id
`;

const list = asyncHandler(async (req, res) => {
  const { rows } = await pool.query(`${BASE_SELECT} ORDER BY d.name ASC`);
  res.json(rows);
});

const getById = asyncHandler(async (req, res) => {
  const { rows } = await pool.query(`${BASE_SELECT} WHERE d.id = $1`, [req.params.id]);
  if (!rows[0]) throw new ApiError(404, 'Department not found');
  res.json(rows[0]);
});

const create = asyncHandler(async (req, res) => {
  const { name, description, supervisorUserId } = req.body;
  if (!name) throw new ApiError(400, 'name is required');
  const { rows } = await pool.query(
    `INSERT INTO departments (name, description, supervisor_user_id) VALUES ($1, $2, $3) RETURNING *`,
    [name, description || null, supervisorUserId || null]
  );
  res.status(201).json(rows[0]);
});

const update = asyncHandler(async (req, res) => {
  const { name, description, supervisorUserId } = req.body;
  const { rows } = await pool.query(
    `UPDATE departments SET
       name = COALESCE($1, name),
       description = COALESCE($2, description),
       supervisor_user_id = COALESCE($3, supervisor_user_id),
       updated_at = now()
     WHERE id = $4 RETURNING *`,
    [name || null, description ?? null, supervisorUserId || null, req.params.id]
  );
  if (!rows[0]) throw new ApiError(404, 'Department not found');
  res.json(rows[0]);
});

const remove = asyncHandler(async (req, res) => {
  const { rowCount } = await pool.query(`DELETE FROM departments WHERE id = $1`, [req.params.id]);
  if (!rowCount) throw new ApiError(404, 'Department not found');
  res.status(204).send();
});

module.exports = { list, getById, create, update, remove };
