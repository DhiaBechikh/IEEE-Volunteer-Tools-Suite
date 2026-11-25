const pool = require('../../config/db');
const asyncHandler = require('../../utils/asyncHandler');
const ApiError = require('../../utils/ApiError');

const list = asyncHandler(async (req, res) => {
  const { rows } = await pool.query(`SELECT * FROM expense_categories ORDER BY name ASC`);
  res.json(rows);
});

const create = asyncHandler(async (req, res) => {
  const { name } = req.body;
  if (!name) throw new ApiError(400, 'name is required');
  const { rows } = await pool.query(
    `INSERT INTO expense_categories (name) VALUES ($1) RETURNING *`,
    [name]
  );
  res.status(201).json(rows[0]);
});

const remove = asyncHandler(async (req, res) => {
  const { rowCount } = await pool.query(`DELETE FROM expense_categories WHERE id = $1`, [req.params.id]);
  if (!rowCount) throw new ApiError(404, 'Expense category not found');
  res.status(204).send();
});

module.exports = { list, create, remove };
