const bcrypt = require('bcrypt');
const pool = require('../../config/db');
const asyncHandler = require('../../utils/asyncHandler');
const ApiError = require('../../utils/ApiError');

const ROLES = ['SUPER_ADMIN', 'OPERATOR', 'PROGRAM_MANAGER', 'TREASURER', 'LOGISTICS', 'MEDIA', 'VOLUNTEER'];

const BASE_SELECT = `
  SELECT u.id, u.full_name, u.email, u.role, u.phone, u.is_active, u.department_id, d.name AS department_name, u.created_at
  FROM users u
  LEFT JOIN departments d ON d.id = u.department_id
`;

const list = asyncHandler(async (req, res) => {
  const { role, departmentId } = req.query;
  const conditions = [];
  const params = [];
  if (role) { params.push(role); conditions.push(`u.role = $${params.length}`); }
  if (departmentId) { params.push(departmentId); conditions.push(`u.department_id = $${params.length}`); }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const { rows } = await pool.query(`${BASE_SELECT} ${where} ORDER BY u.created_at DESC`, params);
  res.json(rows);
});

const getById = asyncHandler(async (req, res) => {
  const { rows } = await pool.query(`${BASE_SELECT} WHERE u.id = $1`, [req.params.id]);
  if (!rows[0]) throw new ApiError(404, 'User not found');
  res.json(rows[0]);
});

const create = asyncHandler(async (req, res) => {
  const { fullName, email, password, role, phone, departmentId } = req.body;
  if (!fullName || !email || !password || !role) {
    throw new ApiError(400, 'fullName, email, password, and role are required');
  }
  if (!ROLES.includes(role)) throw new ApiError(400, `role must be one of: ${ROLES.join(', ')}`);

  const passwordHash = await bcrypt.hash(password, 12);
  const { rows } = await pool.query(
    `INSERT INTO users (full_name, email, password_hash, role, phone, department_id)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING id, full_name, email, role, phone, is_active, department_id, created_at`,
    [fullName, email, passwordHash, role, phone || null, departmentId || null]
  );
  res.status(201).json(rows[0]);
});

const update = asyncHandler(async (req, res) => {
  const { fullName, role, phone, isActive, departmentId } = req.body;
  if (role && !ROLES.includes(role)) throw new ApiError(400, `role must be one of: ${ROLES.join(', ')}`);

  const { rows } = await pool.query(
    `UPDATE users SET
       full_name = COALESCE($1, full_name),
       role = COALESCE($2, role),
       phone = COALESCE($3, phone),
       is_active = COALESCE($4, is_active),
       department_id = COALESCE($5, department_id),
       updated_at = now()
     WHERE id = $6
     RETURNING id, full_name, email, role, phone, is_active, department_id, created_at`,
    [fullName || null, role || null, phone || null, isActive ?? null, departmentId || null, req.params.id]
  );
  if (!rows[0]) throw new ApiError(404, 'User not found');
  res.json(rows[0]);
});

const resetPassword = asyncHandler(async (req, res) => {
  const { password } = req.body;
  if (!password) throw new ApiError(400, 'password is required');
  const passwordHash = await bcrypt.hash(password, 12);
  const { rowCount } = await pool.query(
    `UPDATE users SET password_hash = $1, updated_at = now() WHERE id = $2`,
    [passwordHash, req.params.id]
  );
  if (!rowCount) throw new ApiError(404, 'User not found');
  res.status(204).send();
});

const remove = asyncHandler(async (req, res) => {
  const { rowCount } = await pool.query(`DELETE FROM users WHERE id = $1`, [req.params.id]);
  if (!rowCount) throw new ApiError(404, 'User not found');
  res.status(204).send();
});

module.exports = { list, getById, create, update, resetPassword, remove };
