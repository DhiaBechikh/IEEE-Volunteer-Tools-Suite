const pool = require('../../config/db');
const asyncHandler = require('../../utils/asyncHandler');
const ApiError = require('../../utils/ApiError');

const list = asyncHandler(async (req, res) => {
  const { status } = req.query;
  const params = [req.user.id, req.user.role];
  const conditions = ['(recipient_user_id = $1 OR recipient_role = $2)'];
  if (status) {
    params.push(status);
    conditions.push(`status = $${params.length}`);
  }
  const { rows } = await pool.query(
    `SELECT * FROM notifications WHERE ${conditions.join(' AND ')} ORDER BY created_at DESC`,
    params
  );
  res.json(rows);
});

const markRead = asyncHandler(async (req, res) => {
  const { rows } = await pool.query(
    `UPDATE notifications SET status = 'READ'
     WHERE id = $1 AND (recipient_user_id = $2 OR recipient_role = $3)
     RETURNING *`,
    [req.params.id, req.user.id, req.user.role]
  );
  if (!rows[0]) throw new ApiError(404, 'Notification not found');
  res.json(rows[0]);
});

// Marks ALL unread notifications visible to the requesting user as read in
// a single query. Returns the count of rows affected.
const markAllRead = asyncHandler(async (req, res) => {
  const { rowCount } = await pool.query(
    `UPDATE notifications SET status = 'READ'
     WHERE (recipient_user_id = $1 OR recipient_role = $2) AND status = 'UNREAD'`,
    [req.user.id, req.user.role]
  );
  res.json({ marked: rowCount });
});

module.exports = { list, markRead, markAllRead };
