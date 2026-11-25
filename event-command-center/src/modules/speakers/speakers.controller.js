const pool = require('../../config/db');
const asyncHandler = require('../../utils/asyncHandler');
const ApiError = require('../../utils/ApiError');
const speakersService = require('./speakers.service');

const SPEAKER_STATUSES = ['INVITED', 'CONFIRMED', 'DECLINED', 'CANCELLED', 'COMPLETED'];

const list = asyncHandler(async (req, res) => {
  const { status, search } = req.query;
  const conditions = [];
  const params = [];
  if (status) {
    params.push(status);
    conditions.push(`status = $${params.length}`);
  }
  if (search) {
    params.push(`%${search}%`);
    conditions.push(`(full_name ILIKE $${params.length} OR organization ILIKE $${params.length})`);
  }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const { rows } = await pool.query(`SELECT * FROM speakers ${where} ORDER BY full_name ASC`, params);
  res.json(rows);
});

const getById = asyncHandler(async (req, res) => {
  const { rows } = await pool.query(`SELECT * FROM speakers WHERE id = $1`, [req.params.id]);
  if (!rows[0]) throw new ApiError(404, 'Speaker not found');
  res.json(rows[0]);
});

const create = asyncHandler(async (req, res) => {
  const {
    fullName, email, phone, bio, organization, jobTitle,
    photoUrl, linkedinUrl, portfolioUrl, googleScholarUrl,
  } = req.body;
  if (!fullName) throw new ApiError(400, 'fullName is required');

  const { rows } = await pool.query(
    `INSERT INTO speakers
       (full_name, email, phone, bio, organization, job_title, photo_url, linkedin_url, portfolio_url, google_scholar_url, created_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
     RETURNING *`,
    [fullName, email || null, phone || null, bio || null, organization || null, jobTitle || null,
     photoUrl || null, linkedinUrl || null, portfolioUrl || null, googleScholarUrl || null, req.user.id]
  );
  res.status(201).json(rows[0]);
});

const update = asyncHandler(async (req, res) => {
  const {
    fullName, email, phone, bio, organization, jobTitle,
    photoUrl, linkedinUrl, portfolioUrl, googleScholarUrl,
  } = req.body;

  const { rows } = await pool.query(
    `UPDATE speakers SET
       full_name = COALESCE($1, full_name),
       email = COALESCE($2, email),
       phone = COALESCE($3, phone),
       bio = COALESCE($4, bio),
       organization = COALESCE($5, organization),
       job_title = COALESCE($6, job_title),
       photo_url = COALESCE($7, photo_url),
       linkedin_url = COALESCE($8, linkedin_url),
       portfolio_url = COALESCE($9, portfolio_url),
       google_scholar_url = COALESCE($10, google_scholar_url),
       updated_at = now()
     WHERE id = $11
     RETURNING *`,
    [fullName || null, email || null, phone || null, bio || null, organization || null, jobTitle || null,
     photoUrl || null, linkedinUrl || null, portfolioUrl || null, googleScholarUrl || null, req.params.id]
  );
  if (!rows[0]) throw new ApiError(404, 'Speaker not found');
  res.json(rows[0]);
});

const updateStatus = asyncHandler(async (req, res) => {
  const { status } = req.body;
  if (!SPEAKER_STATUSES.includes(status)) {
    throw new ApiError(400, `status must be one of: ${SPEAKER_STATUSES.join(', ')}`);
  }
  const result = await speakersService.transitionStatus(req.params.id, status, req.user);
  res.json(result);
});

const remove = asyncHandler(async (req, res) => {
  // sessions.primary_speaker_id -> ON DELETE SET NULL and session_speakers ->
  // ON DELETE CASCADE are enforced by the schema; no app-level cleanup needed.
  const { rowCount } = await pool.query(`DELETE FROM speakers WHERE id = $1`, [req.params.id]);
  if (!rowCount) throw new ApiError(404, 'Speaker not found');
  res.status(204).send();
});

module.exports = { list, getById, create, update, updateStatus, remove };
