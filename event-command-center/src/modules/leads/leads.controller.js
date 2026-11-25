const pool = require('../../config/db');
const env = require('../../config/env');
const asyncHandler = require('../../utils/asyncHandler');
const ApiError = require('../../utils/ApiError');
const service = require('./leads.service');

const BASE_SELECT = `
  SELECT l.*, t.name AS target_tier_name, u.full_name AS owner_name
  FROM sponsor_leads l
  LEFT JOIN sponsorship_tiers t ON t.id = l.target_tier_id
  LEFT JOIN users u ON u.id = l.owner_user_id
`;

const FUNDING_SOURCES = ['IEEE_FUNDING', 'SPONSOR'];

const list = asyncHandler(async (req, res) => {
  const { stage, ownerUserId, fundingSource } = req.query;
  const conditions = [];
  const params = [];
  if (stage) { params.push(stage); conditions.push(`l.stage = $${params.length}`); }
  if (ownerUserId) { params.push(ownerUserId); conditions.push(`l.owner_user_id = $${params.length}`); }
  if (fundingSource) { params.push(fundingSource); conditions.push(`l.funding_source = $${params.length}`); }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const { rows } = await pool.query(`${BASE_SELECT} ${where} ORDER BY l.updated_at DESC`, params);
  res.json(rows);
});

const getById = asyncHandler(async (req, res) => {
  const { rows } = await pool.query(`${BASE_SELECT} WHERE l.id = $1`, [req.params.id]);
  if (!rows[0]) throw new ApiError(404, 'Sponsor lead not found');
  res.json(rows[0]);
});

const create = asyncHandler(async (req, res) => {
  const {
    organizationName, contactName, contactEmail, contactPhone,
    targetTierId, estimatedValue, currency, nextFollowUpAt, notes, fundingSource,
  } = req.body;
  if (!organizationName) throw new ApiError(400, 'organizationName is required');
  if (fundingSource && !FUNDING_SOURCES.includes(fundingSource)) {
    throw new ApiError(400, `fundingSource must be one of: ${FUNDING_SOURCES.join(', ')}`);
  }
  const { rows } = await pool.query(
    `INSERT INTO sponsor_leads
       (organization_name, contact_name, contact_email, contact_phone, target_tier_id,
        estimated_value, currency, next_follow_up_at, notes, funding_source, owner_user_id)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *`,
    [organizationName, contactName || null, contactEmail || null, contactPhone || null, targetTierId || null,
     estimatedValue ?? null, currency || env.defaultCurrency, nextFollowUpAt || null, notes || null, fundingSource || 'SPONSOR', req.user.id]
  );
  res.status(201).json(rows[0]);
});

const update = asyncHandler(async (req, res) => {
  const {
    organizationName, contactName, contactEmail, contactPhone,
    targetTierId, estimatedValue, currency, lastContactedAt, nextFollowUpAt, notes, ownerUserId, fundingSource,
  } = req.body;
  if (fundingSource && !FUNDING_SOURCES.includes(fundingSource)) {
    throw new ApiError(400, `fundingSource must be one of: ${FUNDING_SOURCES.join(', ')}`);
  }
  const { rows } = await pool.query(
    `UPDATE sponsor_leads SET
       organization_name = COALESCE($1, organization_name),
       contact_name = COALESCE($2, contact_name),
       contact_email = COALESCE($3, contact_email),
       contact_phone = COALESCE($4, contact_phone),
       target_tier_id = COALESCE($5, target_tier_id),
       estimated_value = COALESCE($6, estimated_value),
       currency = COALESCE($7, currency),
       last_contacted_at = COALESCE($8, last_contacted_at),
       next_follow_up_at = COALESCE($9, next_follow_up_at),
       notes = COALESCE($10, notes),
       owner_user_id = COALESCE($11, owner_user_id),
       funding_source = COALESCE($12, funding_source),
       updated_at = now()
     WHERE id = $13 RETURNING *`,
    [organizationName || null, contactName || null, contactEmail || null, contactPhone || null,
     targetTierId || null, estimatedValue ?? null, currency || null, lastContactedAt || null,
     nextFollowUpAt || null, notes ?? null, ownerUserId || null, fundingSource || null, req.params.id]
  );
  if (!rows[0]) throw new ApiError(404, 'Sponsor lead not found');
  res.json(rows[0]);
});

// Delegates to the service so the CRM -> Finance cascade (Treasurer gets a
// "book this income" task the moment a lead is SIGNED) is atomic with the
// stage change itself.
const updateStage = asyncHandler(async (req, res) => {
  const result = await service.transitionStage(req.params.id, req.body.stage, req.user);
  res.json(result);
});

// Bridges the prospecting funnel to the Financial Ledger. Delegates to the
// service, which also runs the sponsorship APPROVED cascade so a sponsor
// signed through the funnel gets the same MEDIA logo task as one approved
// directly in the ledger.
const convertToSponsor = asyncHandler(async (req, res) => {
  const result = await service.convertToSponsor(req.params.id, req.user);
  res.status(201).json(result);
});

const remove = asyncHandler(async (req, res) => {
  const { rowCount } = await pool.query(`DELETE FROM sponsor_leads WHERE id = $1`, [req.params.id]);
  if (!rowCount) throw new ApiError(404, 'Sponsor lead not found');
  res.status(204).send();
});

module.exports = { list, getById, create, update, updateStage, convertToSponsor, remove };
