const pool = require('../../config/db');
const asyncHandler = require('../../utils/asyncHandler');
const ApiError = require('../../utils/ApiError');
const { CAPABILITY_KEYS } = require('../../config/capabilities');

const ROLES = ['SUPER_ADMIN', 'OPERATOR', 'PROGRAM_MANAGER', 'TREASURER', 'LOGISTICS', 'MEDIA', 'VOLUNTEER'];

const getMatrix = asyncHandler(async (req, res) => {
  const { rows: roleRows } = await pool.query(
    `SELECT role, capability, granted FROM role_permissions ORDER BY capability, role`
  );
  const { rows: userRows } = await pool.query(
    `SELECT u.user_id, u.capability, u.granted, usr.full_name, usr.email
     FROM user_permissions u
     JOIN users usr ON usr.id = u.user_id
     ORDER BY usr.full_name, u.capability`
  );
  res.json({
    rolePermissions: roleRows,
    userPermissions: userRows,
  });
});

const updateRoleCapability = asyncHandler(async (req, res) => {
  const { role, capability, granted } = req.body;
  if (!role || !capability || granted === undefined) {
    throw new ApiError(400, 'role, capability, and granted (boolean) are required');
  }
  if (!ROLES.includes(role)) {
    throw new ApiError(400, `Invalid role: ${role}`);
  }
  if (!CAPABILITY_KEYS.includes(capability)) {
    throw new ApiError(400, `Invalid capability: ${capability}`);
  }

  const { rows } = await pool.query(
    `INSERT INTO role_permissions (role, capability, granted)
     VALUES ($1, $2, $3)
     ON CONFLICT (role, capability)
     DO UPDATE SET granted = EXCLUDED.granted, updated_at = now()
     RETURNING *`,
    [role, capability, Boolean(granted)]
  );
  res.json(rows[0]);
});

const updateUserCapability = asyncHandler(async (req, res) => {
  const { userId, capability, granted } = req.body;
  if (!userId || !capability || granted === undefined) {
    throw new ApiError(400, 'userId, capability, and granted (boolean) are required');
  }
  if (!CAPABILITY_KEYS.includes(capability)) {
    throw new ApiError(400, `Invalid capability: ${capability}`);
  }

  const { rows } = await pool.query(
    `INSERT INTO user_permissions (user_id, capability, granted)
     VALUES ($1, $2, $3)
     ON CONFLICT (user_id, capability)
     DO UPDATE SET granted = EXCLUDED.granted, updated_at = now()
     RETURNING *`,
    [userId, capability, Boolean(granted)]
  );
  res.json(rows[0]);
});

module.exports = { getMatrix, updateRoleCapability, updateUserCapability };
