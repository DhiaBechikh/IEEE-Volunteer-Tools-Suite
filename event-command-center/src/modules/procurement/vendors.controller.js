const pool = require('../../config/db');
const asyncHandler = require('../../utils/asyncHandler');
const ApiError = require('../../utils/ApiError');

const list = asyncHandler(async (req, res) => {
  const { rows } = await pool.query(`SELECT * FROM vendors ORDER BY name ASC`);
  res.json(rows);
});

const getById = asyncHandler(async (req, res) => {
  const { rows } = await pool.query(`SELECT * FROM vendors WHERE id = $1`, [req.params.id]);
  if (!rows[0]) throw new ApiError(404, 'Vendor not found');
  res.json(rows[0]);
});

const create = asyncHandler(async (req, res) => {
  const { name, category, contactName, contactEmail, contactPhone, notes } = req.body;
  if (!name) throw new ApiError(400, 'name is required');
  const { rows } = await pool.query(
    `INSERT INTO vendors (name, category, contact_name, contact_email, contact_phone, notes)
     VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
    [name, category || null, contactName || null, contactEmail || null, contactPhone || null, notes || null]
  );
  res.status(201).json(rows[0]);
});

const update = asyncHandler(async (req, res) => {
  const { name, category, contactName, contactEmail, contactPhone, notes } = req.body;
  const { rows } = await pool.query(
    `UPDATE vendors SET
       name = COALESCE($1, name),
       category = COALESCE($2, category),
       contact_name = COALESCE($3, contact_name),
       contact_email = COALESCE($4, contact_email),
       contact_phone = COALESCE($5, contact_phone),
       notes = COALESCE($6, notes)
     WHERE id = $7 RETURNING *`,
    [name || null, category || null, contactName || null, contactEmail || null, contactPhone || null, notes ?? null, req.params.id]
  );
  if (!rows[0]) throw new ApiError(404, 'Vendor not found');
  res.json(rows[0]);
});

const remove = asyncHandler(async (req, res) => {
  const { rowCount } = await pool.query(`DELETE FROM vendors WHERE id = $1`, [req.params.id]);
  if (!rowCount) throw new ApiError(404, 'Vendor not found');
  res.status(204).send();
});

module.exports = { list, getById, create, update, remove };
