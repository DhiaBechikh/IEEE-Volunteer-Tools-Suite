const pool = require('../../config/db');
const env = require('../../config/env');
const asyncHandler = require('../../utils/asyncHandler');
const ApiError = require('../../utils/ApiError');
const service = require('./procurement.service');

const BASE_SELECT = `
  SELECT p.*, v.name AS vendor_name, d.name AS department_name
  FROM procurement_items p
  LEFT JOIN vendors v ON v.id = p.vendor_id
  LEFT JOIN departments d ON d.id = p.department_id
`;

const list = asyncHandler(async (req, res) => {
  const { status, vendorId, departmentId } = req.query;
  const conditions = [];
  const params = [];
  if (status) { params.push(status); conditions.push(`p.status = $${params.length}`); }
  if (vendorId) { params.push(vendorId); conditions.push(`p.vendor_id = $${params.length}`); }
  if (departmentId) { params.push(departmentId); conditions.push(`p.department_id = $${params.length}`); }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const { rows } = await pool.query(`${BASE_SELECT} ${where} ORDER BY p.created_at DESC`, params);
  res.json(rows);
});

const getById = asyncHandler(async (req, res) => {
  const { rows } = await pool.query(`${BASE_SELECT} WHERE p.id = $1`, [req.params.id]);
  if (!rows[0]) throw new ApiError(404, 'Procurement item not found');
  res.json(rows[0]);
});

const create = asyncHandler(async (req, res) => {
  const { title, category, vendorId, departmentId, quotedAmount, currency, quoteExpiresAt, notes } = req.body;
  if (!title) throw new ApiError(400, 'title is required');
  const { rows } = await pool.query(
    `INSERT INTO procurement_items (title, category, vendor_id, department_id, quoted_amount, currency, quote_expires_at, notes, created_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
    [title, category || null, vendorId || null, departmentId || null, quotedAmount ?? null,
     currency || env.defaultCurrency, quoteExpiresAt || null, notes || null, req.user.id]
  );
  res.status(201).json(rows[0]);
});

const update = asyncHandler(async (req, res) => {
  const { title, category, vendorId, departmentId, quotedAmount, currency, quoteExpiresAt, notes } = req.body;
  const { rows } = await pool.query(
    `UPDATE procurement_items SET
       title = COALESCE($1, title),
       category = COALESCE($2, category),
       vendor_id = COALESCE($3, vendor_id),
       department_id = COALESCE($4, department_id),
       quoted_amount = COALESCE($5, quoted_amount),
       currency = COALESCE($6, currency),
       quote_expires_at = COALESCE($7, quote_expires_at),
       notes = COALESCE($8, notes),
       updated_at = now()
     WHERE id = $9 RETURNING *`,
    [title || null, category || null, vendorId || null, departmentId || null, quotedAmount ?? null,
     currency || null, quoteExpiresAt || null, notes ?? null, req.params.id]
  );
  if (!rows[0]) throw new ApiError(404, 'Procurement item not found');
  res.json(rows[0]);
});

// Delegates to the service so the Procurement -> Finance cascade (Treasurer
// gets a "book this to the ledger" task on CONFIRMED) is atomic with the
// status change.
const updateStatus = asyncHandler(async (req, res) => {
  const result = await service.transitionStatus(req.params.id, req.body.status, req.user);
  res.json(result);
});

// Bridges the procurement pipeline to the Financial Ledger: a CONFIRMED
// vendor quote becomes an actual expenses row, one time only (idempotent —
// linked_expense_id blocks a second conversion), so the ledger doesn't
// double-count a quote that's already been booked.
const convertToExpense = asyncHandler(async (req, res) => {
  const result = await service.convertToExpense(req.params.id, req.user);
  res.status(201).json(result);
});

const remove = asyncHandler(async (req, res) => {
  const { rowCount } = await pool.query(`DELETE FROM procurement_items WHERE id = $1`, [req.params.id]);
  if (!rowCount) throw new ApiError(404, 'Procurement item not found');
  res.status(204).send();
});

module.exports = { list, getById, create, update, updateStatus, convertToExpense, remove };
