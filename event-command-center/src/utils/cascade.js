const { emitNotification } = require('../modules/notifications/notifications.realtime');

// Shared building blocks for cross-module cascades. Every module's
// status-transition service composes these three so a "something happened
// here, someone over there needs to act" flow looks identical everywhere:
// a task for the work, a notification for the person, an activity_log row
// for the shared timeline.
//
// All three take the caller's transaction `client` — never the pool — so a
// cascade's side effects commit or roll back with the state change that
// triggered them. Realtime emission is the one thing deliberately deferred
// until after commit (see emitCascade below).

// Valid `related_*` link column per entity type. A task may reference at
// most one domain entity (chk_task_single_link in migration 010), so this
// maps an entity kind to the single column that carries it.
const LINK_COLUMN = {
  session: 'related_session_id',
  speaker: 'related_speaker_id',
  sponsorship: 'related_sponsorship_id',
  procurement: 'related_procurement_item_id',
  lead: 'related_lead_id',
  compliance: 'related_compliance_id',
  registration: 'related_registration_id',
};

async function spawnTask(client, {
  title, description, assignedRole, departmentId,
  priority = 'MEDIUM', dueDate, relatedType, relatedId, actor,
}) {
  const column = relatedType ? LINK_COLUMN[relatedType] : null;
  if (relatedType && !column) throw new Error(`spawnTask: unknown relatedType "${relatedType}"`);

  const columns = ['title', 'description', 'assigned_role', 'department_id', 'priority', 'due_date', 'source', 'created_by'];
  const values = [title, description || null, assignedRole || null, departmentId || null, priority, dueDate || null, 'SYSTEM', actor?.id || null];
  if (column) {
    columns.push(column);
    values.push(relatedId);
  }

  const placeholders = values.map((_, i) => `$${i + 1}`).join(',');
  const { rows } = await client.query(
    `INSERT INTO tasks (${columns.join(',')}) VALUES (${placeholders}) RETURNING *`,
    values
  );
  return rows[0];
}

async function spawnNotification(client, { recipientRole, recipientUserId, title, message, relatedTaskId }) {
  const { rows } = await client.query(
    `INSERT INTO notifications (recipient_role, recipient_user_id, title, message, related_task_id)
     VALUES ($1,$2,$3,$4,$5) RETURNING *`,
    [recipientRole || null, recipientUserId || null, title, message, relatedTaskId || null]
  );
  return rows[0];
}

async function logActivity(client, { kind, entityType, entityId, summary, detail, module, actor }) {
  const { rows } = await client.query(
    `INSERT INTO activity_log (kind, entity_type, entity_id, summary, detail, module, actor_id, actor_email)
     VALUES ($1::activity_kind,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
    [kind, entityType, entityId || null, summary, detail || null, module, actor?.id || null, actor?.email || null]
  );
  return rows[0];
}

// Call AFTER the transaction commits. Fire-and-forget: a Realtime outage
// must never fail the cascade or the HTTP response that triggered it — the
// notifications row in Postgres stays the source of truth either way.
// Accepts one notification or an array (a cascade can notify two roles).
function emitCascade(notifications, label) {
  const list = (Array.isArray(notifications) ? notifications : [notifications]).filter(Boolean);
  list.forEach((n) => {
    emitNotification(n).catch((err) => {
      console.error(`Failed to emit ${label} realtime notification:`, err.message);
    });
  });
}

module.exports = { spawnTask, spawnNotification, logActivity, emitCascade, LINK_COLUMN };
