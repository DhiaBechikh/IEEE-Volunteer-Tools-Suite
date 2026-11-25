const pool = require('../../config/db');
const asyncHandler = require('../../utils/asyncHandler');
const ApiError = require('../../utils/ApiError');

const list = asyncHandler(async (req, res) => {
  const { rows } = await pool.query(`SELECT * FROM tracks ORDER BY name ASC`);
  res.json(rows);
});

const getById = asyncHandler(async (req, res) => {
  const { rows } = await pool.query(`SELECT * FROM tracks WHERE id = $1`, [req.params.id]);
  if (!rows[0]) throw new ApiError(404, 'Track not found');
  res.json(rows[0]);
});

const create = asyncHandler(async (req, res) => {
  const { name, description, colorCode } = req.body;
  if (!name) throw new ApiError(400, 'name is required');
  const { rows } = await pool.query(
    `INSERT INTO tracks (name, description, color_code, created_by) VALUES ($1, $2, $3, $4) RETURNING *`,
    [name, description || null, colorCode || null, req.user.id]
  );
  res.status(201).json(rows[0]);
});

const update = asyncHandler(async (req, res) => {
  const { name, description, colorCode } = req.body;
  const { rows } = await pool.query(
    `UPDATE tracks SET
       name = COALESCE($1, name),
       description = COALESCE($2, description),
       color_code = COALESCE($3, color_code),
       updated_at = now()
     WHERE id = $4 RETURNING *`,
    [name || null, description ?? null, colorCode || null, req.params.id]
  );
  if (!rows[0]) throw new ApiError(404, 'Track not found');
  res.json(rows[0]);
});

const remove = asyncHandler(async (req, res) => {
  const { rowCount } = await pool.query(`DELETE FROM tracks WHERE id = $1`, [req.params.id]);
  if (!rowCount) throw new ApiError(404, 'Track not found');
  res.status(204).send();
});

module.exports = { list, getById, create, update, remove };
