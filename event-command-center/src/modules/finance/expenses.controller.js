const pool = require('../../config/db');
const env = require('../../config/env');
const asyncHandler = require('../../utils/asyncHandler');
const ApiError = require('../../utils/ApiError');

const EXPENSE_STATUSES = ['PLANNED', 'APPROVED', 'PAID', 'CANCELLED'];

const BASE_SELECT = `
  SELECT e.*, c.name AS category_name, d.name AS department_name
  FROM expenses e
  LEFT JOIN expense_categories c ON c.id = e.category_id
  LEFT JOIN departments d ON d.id = e.department_id
`;

const list = asyncHandler(async (req, res) => {
  const { status, categoryId, departmentId } = req.query;
  const conditions = [];
  const params = [];
  if (status) { params.push(status); conditions.push(`e.status = $${params.length}`); }
  if (categoryId) { params.push(categoryId); conditions.push(`e.category_id = $${params.length}`); }
  if (departmentId) { params.push(departmentId); conditions.push(`e.department_id = $${params.length}`); }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const { rows } = await pool.query(`${BASE_SELECT} ${where} ORDER BY e.created_at DESC`, params);
  res.json(rows);
});

const getById = asyncHandler(async (req, res) => {
  const { rows } = await pool.query(`${BASE_SELECT} WHERE e.id = $1`, [req.params.id]);
  if (!rows[0]) throw new ApiError(404, 'Expense not found');
  res.json(rows[0]);
});

const create = asyncHandler(async (req, res) => {
  const { title, description, categoryId, departmentId, vendor, amount, currency, dueDate } = req.body;
  if (!title || amount === undefined) throw new ApiError(400, 'title and amount are required');
  const { rows } = await pool.query(
    `INSERT INTO expenses (title, description, category_id, department_id, vendor, amount, currency, due_date, created_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
     RETURNING *`,
    [title, description || null, categoryId || null, departmentId || null, vendor || null,
     amount, currency || env.defaultCurrency, dueDate || null, req.user.id]
  );
  res.status(201).json(rows[0]);
});

const update = asyncHandler(async (req, res) => {
  const { title, description, categoryId, departmentId, vendor, amount, currency, dueDate } = req.body;
  const { rows } = await pool.query(
    `UPDATE expenses SET
       title = COALESCE($1, title),
       description = COALESCE($2, description),
       category_id = COALESCE($3, category_id),
       department_id = COALESCE($4, department_id),
       vendor = COALESCE($5, vendor),
       amount = COALESCE($6, amount),
       currency = COALESCE($7, currency),
       due_date = COALESCE($8, due_date),
       updated_at = now()
     WHERE id = $9 RETURNING *`,
    [title || null, description ?? null, categoryId || null, departmentId || null, vendor || null,
     amount ?? null, currency || null, dueDate || null, req.params.id]
  );
  if (!rows[0]) throw new ApiError(404, 'Expense not found');
  res.json(rows[0]);
});

const updateStatus = asyncHandler(async (req, res) => {
  const { status } = req.body;
  if (!EXPENSE_STATUSES.includes(status)) {
    throw new ApiError(400, `status must be one of: ${EXPENSE_STATUSES.join(', ')}`);
  }
  const { rows } = await pool.query(
    `UPDATE expenses SET
       status = $1::expense_status,
       paid_date = CASE WHEN $1::text = 'PAID' THEN CURRENT_DATE ELSE paid_date END,
       updated_at = now()
     WHERE id = $2 RETURNING *`,
    [status, req.params.id]
  );
  if (!rows[0]) throw new ApiError(404, 'Expense not found');
  res.json(rows[0]);
});

const remove = asyncHandler(async (req, res) => {
  const { rowCount } = await pool.query(`DELETE FROM expenses WHERE id = $1`, [req.params.id]);
  if (!rowCount) throw new ApiError(404, 'Expense not found');
  res.status(204).send();
});

module.exports = { list, getById, create, update, updateStatus, remove };
