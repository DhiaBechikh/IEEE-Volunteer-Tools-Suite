const pool = require('../../config/db');
const env = require('../../config/env');
const asyncHandler = require('../../utils/asyncHandler');
const ApiError = require('../../utils/ApiError');
const sponsorshipsService = require('./sponsorships.service');

const SPONSORSHIP_STATUSES = ['PROSPECT', 'APPLIED', 'UNDER_REVIEW', 'APPROVED', 'REJECTED', 'WITHDRAWN', 'FULFILLED'];

const BASE_SELECT = `
  SELECT sp.*, s.company_name, s.logo_url, s.website_url, t.name AS tier_name
  FROM sponsorships sp
  JOIN sponsors s ON s.id = sp.sponsor_id
  LEFT JOIN sponsorship_tiers t ON t.id = sp.tier_id
`;

const list = asyncHandler(async (req, res) => {
  const { status, sponsorId, fundingSource } = req.query;
  const conditions = [];
  const params = [];
  if (status) { params.push(status); conditions.push(`sp.status = $${params.length}`); }
  if (sponsorId) { params.push(sponsorId); conditions.push(`sp.sponsor_id = $${params.length}`); }
  if (fundingSource) { params.push(fundingSource); conditions.push(`sp.funding_source = $${params.length}`); }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const { rows } = await pool.query(`${BASE_SELECT} ${where} ORDER BY sp.created_at DESC`, params);
  res.json(rows);
});

const getById = asyncHandler(async (req, res) => {
  const { rows } = await pool.query(`${BASE_SELECT} WHERE sp.id = $1`, [req.params.id]);
  if (!rows[0]) throw new ApiError(404, 'Sponsorship not found');
  res.json(rows[0]);
});

const FUNDING_SOURCES = ['IEEE_FUNDING', 'SPONSOR'];

const create = asyncHandler(async (req, res) => {
  const { sponsorId, tierId, amount, currency, fundingPortalUrl, guidelinesUrl, applicationDate, notes, fundingSource } = req.body;
  if (!sponsorId || amount === undefined) throw new ApiError(400, 'sponsorId and amount are required');
  if (fundingSource && !FUNDING_SOURCES.includes(fundingSource)) {
    throw new ApiError(400, `fundingSource must be one of: ${FUNDING_SOURCES.join(', ')}`);
  }

  const { rows } = await pool.query(
    `INSERT INTO sponsorships
       (sponsor_id, tier_id, amount, currency, funding_portal_url, guidelines_url, application_date, notes, funding_source, created_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
     RETURNING *`,
    [sponsorId, tierId || null, amount, currency || env.defaultCurrency, fundingPortalUrl || null,
     guidelinesUrl || null, applicationDate || null, notes || null, fundingSource || 'SPONSOR', req.user.id]
  );
  res.status(201).json(rows[0]);
});

const update = asyncHandler(async (req, res) => {
  const { tierId, amount, currency, fundingPortalUrl, guidelinesUrl, applicationDate, notes } = req.body;
  const { rows } = await pool.query(
    `UPDATE sponsorships SET
       tier_id = COALESCE($1, tier_id),
       amount = COALESCE($2, amount),
       currency = COALESCE($3, currency),
       funding_portal_url = COALESCE($4, funding_portal_url),
       guidelines_url = COALESCE($5, guidelines_url),
       application_date = COALESCE($6, application_date),
       notes = COALESCE($7, notes),
       updated_at = now()
     WHERE id = $8
     RETURNING *`,
    [tierId || null, amount ?? null, currency || null, fundingPortalUrl || null,
     guidelinesUrl || null, applicationDate || null, notes ?? null, req.params.id]
  );
  if (!rows[0]) throw new ApiError(404, 'Sponsorship not found');
  res.json(rows[0]);
});

const updateStatus = asyncHandler(async (req, res) => {
  const { status } = req.body;
  if (!SPONSORSHIP_STATUSES.includes(status)) {
    throw new ApiError(400, `status must be one of: ${SPONSORSHIP_STATUSES.join(', ')}`);
  }
  const result = await sponsorshipsService.transitionStatus(req.params.id, status, req.user);
  res.json(result);
});

const remove = asyncHandler(async (req, res) => {
  const { rowCount } = await pool.query(`DELETE FROM sponsorships WHERE id = $1`, [req.params.id]);
  if (!rowCount) throw new ApiError(404, 'Sponsorship not found');
  res.status(204).send();
});

module.exports = { list, getById, create, update, updateStatus, remove };
