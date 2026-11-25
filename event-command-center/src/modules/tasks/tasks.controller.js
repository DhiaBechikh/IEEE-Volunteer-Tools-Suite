const pool = require('../../config/db');
const asyncHandler = require('../../utils/asyncHandler');
const ApiError = require('../../utils/ApiError');
const { resolveCapability } = require('../../utils/capabilities');

const TASK_STATUSES = ['PENDING', 'IN_PROGRESS', 'BLOCKED', 'COMPLETED', 'CANCELLED'];
const TASK_PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];

// A task links to at most one domain entity (chk_task_single_link). Resolving
// which one, plus a human label for it, in the list query means the UI can
// render "↳ Acme Corp" and deep-link to the right module without a
// follow-up request per row.
const BASE_SELECT = `
  SELECT t.*, d.name AS department_name,
    CASE
      WHEN t.related_session_id          IS NOT NULL THEN 'session'
      WHEN t.related_speaker_id          IS NOT NULL THEN 'speaker'
      WHEN t.related_sponsorship_id      IS NOT NULL THEN 'sponsorship'
      WHEN t.related_procurement_item_id IS NOT NULL THEN 'procurement'
      WHEN t.related_lead_id             IS NOT NULL THEN 'lead'
      WHEN t.related_compliance_id       IS NOT NULL THEN 'compliance'
      WHEN t.related_registration_id     IS NOT NULL THEN 'registration'
    END AS related_type,
    COALESCE(
      ses.title, spk.full_name, spo.company_name,
      pit.title, led.organization_name, cmp.title, reg.full_name
    ) AS related_label
  FROM tasks t
  LEFT JOIN departments d           ON d.id = t.department_id
  LEFT JOIN sessions ses            ON ses.id = t.related_session_id
  LEFT JOIN speakers spk            ON spk.id = t.related_speaker_id
  LEFT JOIN sponsorships sh         ON sh.id = t.related_sponsorship_id
  LEFT JOIN sponsors spo            ON spo.id = sh.sponsor_id
  LEFT JOIN procurement_items pit   ON pit.id = t.related_procurement_item_id
  LEFT JOIN sponsor_leads led       ON led.id = t.related_lead_id
  LEFT JOIN compliance_deadlines cmp ON cmp.id = t.related_compliance_id
  LEFT JOIN registrations reg       ON reg.id = t.related_registration_id
`;

// A department supervisor may manage any task filed under their department,
// independent of RBAC role or task assignment — this is data-driven
// authorization (departments.supervisor_user_id), not a static role check.
async function isDepartmentSupervisor(userId, departmentId) {
  if (!departmentId) return false;
  const { rows } = await pool.query(
    `SELECT 1 FROM departments WHERE id = $1 AND supervisor_user_id = $2`,
    [departmentId, userId]
  );
  return rows.length > 0;
}

// depends_on_task_ids is a plain UUID[] with no FK constraint (see migration
// 008 — dependency sets are small and always read as a whole with the
// task), so existence has to be checked here or the Gantt view would render
// dangling connector lines to tasks that don't exist.
async function assertDependenciesExist(ids, selfId) {
  if (!ids || !ids.length) return;
  if (selfId && ids.includes(selfId)) throw new ApiError(400, 'A task cannot depend on itself');
  const { rows } = await pool.query(`SELECT id FROM tasks WHERE id = ANY($1::uuid[])`, [ids]);
  if (rows.length !== new Set(ids).size) {
    throw new ApiError(400, 'One or more dependsOnTaskIds do not reference an existing task');
  }
}

const list = asyncHandler(async (req, res) => {
  const { status, assignedRole, departmentId, assignedToMe, mineOnly } = req.query;
  const conditions = [];
  const params = [];

  if (status) { params.push(status); conditions.push(`t.status = $${params.length}`); }
  if (assignedRole) { params.push(assignedRole); conditions.push(`t.assigned_role = $${params.length}`); }
  if (departmentId) { params.push(departmentId); conditions.push(`t.department_id = $${params.length}`); }

  // Anyone with tasks.manageAny (SUPER_ADMIN and OPERATOR by default, or any
  // role granted it via the Access Matrix) sees the unscoped list — everyone
  // else always gets the default scope below, not an escape hatch to every
  // other department's tasks.
  const canSeeEverything = await resolveCapability(req.user, 'tasks.manageAny');

  if (assignedToMe === 'true') {
    params.push(req.user.id);
    conditions.push(`t.assigned_to = $${params.length}`);
  } else if (!canSeeEverything) {
    // Default scope: tasks assigned to me, broadcast to my role, or filed
    // under a department I supervise.
    params.push(req.user.id, req.user.role);
    conditions.push(
      `(t.assigned_to = $${params.length - 1} OR t.assigned_role = $${params.length} OR ` +
      `t.department_id IN (SELECT id FROM departments WHERE supervisor_user_id = $${params.length - 1}))`
    );
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const { rows } = await pool.query(
    `${BASE_SELECT}
     ${where}
     ORDER BY
       CASE t.priority WHEN 'CRITICAL' THEN 0 WHEN 'HIGH' THEN 1 WHEN 'MEDIUM' THEN 2 ELSE 3 END,
       t.created_at DESC`,
    params
  );
  res.json(rows);
});

const getById = asyncHandler(async (req, res) => {
  const { rows } = await pool.query(`${BASE_SELECT} WHERE t.id = $1`, [req.params.id]);
  if (!rows[0]) throw new ApiError(404, 'Task not found');
  res.json(rows[0]);
});

const create = asyncHandler(async (req, res) => {
  const { title, description, assignedRole, assignedTo, departmentId, relatedSessionId, relatedSpeakerId, relatedSponsorshipId, priority, dueDate, dependsOnTaskIds } = req.body;
  if (!title) throw new ApiError(400, 'title is required');
  if (priority && !TASK_PRIORITIES.includes(priority)) {
    throw new ApiError(400, `priority must be one of: ${TASK_PRIORITIES.join(', ')}`);
  }

  const linkCount = [relatedSessionId, relatedSpeakerId, relatedSponsorshipId].filter(Boolean).length;
  if (linkCount > 1) throw new ApiError(400, 'A task may link to at most one of session, speaker, or sponsorship');

  if (req.user.role === 'VOLUNTEER' && assignedTo && assignedTo !== req.user.id) {
    throw new ApiError(403, 'Volunteers may only create tasks assigned to themselves');
  }

  await assertDependenciesExist(dependsOnTaskIds, null);

  const { rows } = await pool.query(
    `INSERT INTO tasks
       (title, description, assigned_role, assigned_to, department_id, related_session_id, related_speaker_id, related_sponsorship_id, priority, due_date, source, created_by, depends_on_task_ids)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'MANUAL',$11,$12)
     RETURNING *`,
    [title, description || null, assignedRole || null, assignedTo || null, departmentId || null,
     relatedSessionId || null, relatedSpeakerId || null, relatedSponsorshipId || null,
     priority || 'MEDIUM', dueDate || null, req.user.id, dependsOnTaskIds || []]
  );
  res.status(201).json(rows[0]);
});

const update = asyncHandler(async (req, res) => {
  const { title, description, assignedRole, assignedTo, departmentId, priority, dueDate, dependsOnTaskIds } = req.body;
  if (priority && !TASK_PRIORITIES.includes(priority)) {
    throw new ApiError(400, `priority must be one of: ${TASK_PRIORITIES.join(', ')}`);
  }

  const { rows: existingRows } = await pool.query(`SELECT * FROM tasks WHERE id = $1`, [req.params.id]);
  const task = existingRows[0];
  if (!task) throw new ApiError(404, 'Task not found');

  const isPrivileged = await resolveCapability(req.user, 'tasks.manageAny');
  const isSupervisor = await isDepartmentSupervisor(req.user.id, task.department_id);
  const isCreator = task.created_by === req.user.id;
  if (!isPrivileged && !isSupervisor && !isCreator) {
    throw new ApiError(403, 'Only the creator, the department supervisor, or a SUPER_ADMIN/OPERATOR may edit this task');
  }

  await assertDependenciesExist(dependsOnTaskIds, task.id);

  const { rows } = await pool.query(
    `UPDATE tasks SET
       title = COALESCE($1, title),
       description = COALESCE($2, description),
       assigned_role = COALESCE($3, assigned_role),
       assigned_to = COALESCE($4, assigned_to),
       department_id = COALESCE($5, department_id),
       priority = COALESCE($6, priority),
       due_date = COALESCE($7, due_date),
       depends_on_task_ids = COALESCE($8, depends_on_task_ids),
       updated_at = now()
     WHERE id = $9
     RETURNING *`,
    [title || null, description ?? null, assignedRole || null, assignedTo || null, departmentId || null,
     priority || null, dueDate || null, dependsOnTaskIds || null, req.params.id]
  );
  res.json(rows[0]);
});

const updateStatus = asyncHandler(async (req, res) => {
  const { status } = req.body;
  if (!TASK_STATUSES.includes(status)) {
    throw new ApiError(400, `status must be one of: ${TASK_STATUSES.join(', ')}`);
  }

  const { rows: existingRows } = await pool.query(`SELECT * FROM tasks WHERE id = $1`, [req.params.id]);
  const task = existingRows[0];
  if (!task) throw new ApiError(404, 'Task not found');

  const isOwner = task.assigned_to === req.user.id;
  const isCreator = task.created_by === req.user.id;
  // Role-broadcast match: valid for all roles except VOLUNTEER, which requires
  // personal assignment or creator-match. Kept in lockstep with rbac.js canUpdateTaskStatus.
  const isRoleMatch = task.assigned_role === req.user.role && req.user.role !== 'VOLUNTEER';
  const isPrivileged = await resolveCapability(req.user, 'tasks.manageAny');
  const isSupervisor = await isDepartmentSupervisor(req.user.id, task.department_id);
  if (!isOwner && !isCreator && !isRoleMatch && !isPrivileged && !isSupervisor) {
    throw new ApiError(403, 'Only the assignee, the creator, the department supervisor, or a SUPER_ADMIN/OPERATOR may update this task status');
  }

  const { rows } = await pool.query(
    `UPDATE tasks SET status = $1, completed_at = CASE WHEN $2 = 'COMPLETED' THEN now() ELSE completed_at END, updated_at = now()
     WHERE id = $3 RETURNING *`,
    [status, status, req.params.id]
  );
  res.json(rows[0]);
});

const remove = asyncHandler(async (req, res) => {
  const { rows: existingRows } = await pool.query(`SELECT * FROM tasks WHERE id = $1`, [req.params.id]);
  const task = existingRows[0];
  if (!task) throw new ApiError(404, 'Task not found');

  const isPrivileged = await resolveCapability(req.user, 'tasks.manageAny');
  const isCreator = task.created_by === req.user.id;
  const isSupervisor = await isDepartmentSupervisor(req.user.id, task.department_id);
  if (!isPrivileged && !isCreator && !isSupervisor) {
    throw new ApiError(403, 'Only the creator, the department supervisor, or a SUPER_ADMIN/OPERATOR may delete this task');
  }

  // depends_on_task_ids has no FK (see migration 008), so a deleted task's id
  // has to be scrubbed out of every other task's dependency array by hand or
  // the Gantt view is left drawing a connector to nothing.
  await pool.query(`UPDATE tasks SET depends_on_task_ids = array_remove(depends_on_task_ids, $1) WHERE $1 = ANY(depends_on_task_ids)`, [req.params.id]);
  await pool.query(`DELETE FROM tasks WHERE id = $1`, [req.params.id]);
  res.status(204).send();
});

module.exports = { list, getById, create, update, updateStatus, remove };
