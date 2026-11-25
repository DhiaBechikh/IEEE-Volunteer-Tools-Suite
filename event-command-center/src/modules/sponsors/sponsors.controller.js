const pool = require('../../config/db');
const asyncHandler = require('../../utils/asyncHandler');
const ApiError = require('../../utils/ApiError');

const list = asyncHandler(async (req, res) => {
  const { rows } = await pool.query(`SELECT * FROM sponsors ORDER BY company_name ASC`);
  res.json(rows);
});

const getById = asyncHandler(async (req, res) => {
  const { rows } = await pool.query(`SELECT * FROM sponsors WHERE id = $1`, [req.params.id]);
  if (!rows[0]) throw new ApiError(404, 'Sponsor not found');
  res.json(rows[0]);
});

const create = asyncHandler(async (req, res) => {
  const { companyName, websiteUrl, logoUrl, contactName, contactEmail, contactPhone } = req.body;
  if (!companyName) throw new ApiError(400, 'companyName is required');
  const { rows } = await pool.query(
    `INSERT INTO sponsors (company_name, website_url, logo_url, contact_name, contact_email, contact_phone, created_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
    [companyName, websiteUrl || null, logoUrl || null, contactName || null, contactEmail || null, contactPhone || null, req.user.id]
  );
  res.status(201).json(rows[0]);
});

// MEDIA reaches this route only to fulfill the logo-publication cascade
// task (see sponsors.routes.js) — narrowed here to just logoUrl so that
// scope isn't just a comment, it's enforced: a MEDIA-role request can never
// touch a sponsor's name or contact details, regardless of what its body
// contains.
const update = asyncHandler(async (req, res) => {
  const { companyName, websiteUrl, logoUrl, contactName, contactEmail, contactPhone } = req.body;
  const mediaOnly = req.user.role === 'MEDIA';
  const { rows } = await pool.query(
    `UPDATE sponsors SET
       company_name = COALESCE($1, company_name),
       website_url = COALESCE($2, website_url),
       logo_url = COALESCE($3, logo_url),
       contact_name = COALESCE($4, contact_name),
       contact_email = COALESCE($5, contact_email),
       contact_phone = COALESCE($6, contact_phone),
       updated_at = now()
     WHERE id = $7 RETURNING *`,
    [mediaOnly ? null : companyName || null, mediaOnly ? null : websiteUrl || null, logoUrl || null,
     mediaOnly ? null : contactName || null, mediaOnly ? null : contactEmail || null, mediaOnly ? null : contactPhone || null,
     req.params.id]
  );
  if (!rows[0]) throw new ApiError(404, 'Sponsor not found');
  res.json(rows[0]);
});

const remove = asyncHandler(async (req, res) => {
  const { rowCount } = await pool.query(`DELETE FROM sponsors WHERE id = $1`, [req.params.id]);
  if (!rowCount) throw new ApiError(404, 'Sponsor not found');
  res.status(204).send();
});

module.exports = { list, getById, create, update, remove };
