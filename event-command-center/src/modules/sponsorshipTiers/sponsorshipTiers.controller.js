const pool = require('../../config/db');
const asyncHandler = require('../../utils/asyncHandler');
const ApiError = require('../../utils/ApiError');

const list = asyncHandler(async (req, res) => {
  const { rows } = await pool.query(`SELECT * FROM sponsorship_tiers ORDER BY min_amount ASC`);
  res.json(rows);
});

const getById = asyncHandler(async (req, res) => {
  const { rows } = await pool.query(`SELECT * FROM sponsorship_tiers WHERE id = $1`, [req.params.id]);
  if (!rows[0]) throw new ApiError(404, 'Sponsorship tier not found');
  res.json(rows[0]);
});

const create = asyncHandler(async (req, res) => {
  const { name, minAmount, maxAmount, benefitsDescription } = req.body;
  if (!name || minAmount === undefined) throw new ApiError(400, 'name and minAmount are required');
  const { rows } = await pool.query(
    `INSERT INTO sponsorship_tiers (name, min_amount, max_amount, benefits_description)
     VALUES ($1,$2,$3,$4) RETURNING *`,
    [name, minAmount, maxAmount ?? null, benefitsDescription || null]
  );
  res.status(201).json(rows[0]);
});

const update = asyncHandler(async (req, res) => {
  const { name, minAmount, maxAmount, benefitsDescription } = req.body;
  const { rows } = await pool.query(
    `UPDATE sponsorship_tiers SET
       name = COALESCE($1, name),
       min_amount = COALESCE($2, min_amount),
       max_amount = COALESCE($3, max_amount),
       benefits_description = COALESCE($4, benefits_description)
     WHERE id = $5 RETURNING *`,
    [name || null, minAmount ?? null, maxAmount ?? null, benefitsDescription ?? null, req.params.id]
  );
  if (!rows[0]) throw new ApiError(404, 'Sponsorship tier not found');
  res.json(rows[0]);
});

const remove = asyncHandler(async (req, res) => {
  const { rowCount } = await pool.query(`DELETE FROM sponsorship_tiers WHERE id = $1`, [req.params.id]);
  if (!rowCount) throw new ApiError(404, 'Sponsorship tier not found');
  res.status(204).send();
});

module.exports = { list, getById, create, update, remove };
