const pool = require('../../config/db');
const { withTransaction } = require('../../utils/transaction');
const ApiError = require('../../utils/ApiError');
const { spawnTask, spawnNotification, logActivity, emitCascade } = require('../../utils/cascade');

const STATUSES = ['PENDING', 'CONFIRMED', 'WAITLISTED', 'CANCELLED'];

// Headcount that Logistics actually has to seat and feed. WAITLISTED and
// CANCELLED are excluded by design: a waitlist exists precisely because those
// people are not yet counted.
const COMMITTED_STATUSES = ['PENDING', 'CONFIRMED'];

// Physical seating ceiling. Virtual venues are excluded — a stream has no
// seat limit, so counting it would inflate the ceiling and hide a real
// overflow.
async function getCapacity(client = pool) {
  const [seats, head] = await Promise.all([
    client.query(
      `SELECT COALESCE(SUM(capacity), 0)::int AS seated_capacity
       FROM venues
       WHERE is_virtual = false AND capacity IS NOT NULL`
    ),
    client.query(
      `SELECT
         COUNT(*) FILTER (WHERE status = ANY($1::registration_status[]))::int AS committed,
         COUNT(*) FILTER (WHERE status = 'CONFIRMED')::int   AS confirmed,
         COUNT(*) FILTER (WHERE status = 'PENDING')::int     AS pending,
         COUNT(*) FILTER (WHERE status = 'WAITLISTED')::int  AS waitlisted,
         COUNT(*) FILTER (WHERE status = 'CANCELLED')::int   AS cancelled,
         COUNT(*) FILTER (WHERE registration_type IN ('HACKATHON','BOTH') AND status <> 'CANCELLED')::int AS hackathon
       FROM registrations`,
      [COMMITTED_STATUSES]
    ),
  ]);

  const seatedCapacity = seats.rows[0].seated_capacity;
  const c = head.rows[0];
  return {
    seatedCapacity,
    committed: c.committed,
    confirmed: c.confirmed,
    pending: c.pending,
    waitlisted: c.waitlisted,
    cancelled: c.cancelled,
    hackathon: c.hackathon,
    remaining: seatedCapacity > 0 ? seatedCapacity - c.committed : null,
    // null rather than 0 when no seated venue exists yet: "0% full" would
    // read as plenty of room when the truth is "we have nowhere to put them".
    utilization: seatedCapacity > 0 ? Math.round((c.committed / seatedCapacity) * 100) : null,
  };
}

// Registration -> Logistics cascade, shared by both paths that can grow the
// committed headcount: a brand-new registration and a status change into a
// committed state. PENDING counts toward the planning headcount, so a flood
// of un-triaged sign-ups has to raise the alarm too — not just the moment
// someone is confirmed.
//
// Emits at most one open task per overflow rather than one per registration,
// otherwise every sign-up past the line spawns another identical task.
async function checkCapacityOverflow(client, { registrationId, actor }) {
  const cap = await getCapacity(client);
  if (cap.seatedCapacity <= 0 || cap.committed <= cap.seatedCapacity) return { task: null, notification: null };

  const { rows: existingTask } = await client.query(
    `SELECT id FROM tasks
     WHERE source = 'SYSTEM' AND status <> 'COMPLETED'
       AND title LIKE 'Registration over capacity%'
     LIMIT 1`
  );
  if (existingTask[0]) return { task: null, notification: null };

  const over = cap.committed - cap.seatedCapacity;
  const task = await spawnTask(client, {
    title: `Registration over capacity by ${over}`,
    description: `Committed registrations (${cap.committed}) now exceed seated venue capacity (${cap.seatedCapacity}). Add a room, move sessions to a larger venue, or start waitlisting.`,
    assignedRole: 'LOGISTICS',
    priority: 'CRITICAL',
    relatedType: 'registration',
    relatedId: registrationId,
    actor,
  });

  const notification = await spawnNotification(client, {
    recipientRole: 'LOGISTICS',
    title: 'Registrations exceed venue capacity',
    message: `${cap.committed} committed vs ${cap.seatedCapacity} seats — over by ${over}.`,
    relatedTaskId: task.id,
  });

  return { task, notification };
}

// Insert + capacity check in one transaction, so a sign-up that tips the
// event over capacity can never commit without its escalation.
async function createRegistration(fields, actor) {
  const result = await withTransaction(async (client) => {
    const { rows } = await client.query(
      `INSERT INTO registrations
         (full_name, email, phone, affiliation, registration_type, team_id, dietary_notes, tshirt_size, notes, created_by)
       VALUES ($1,$2,$3,$4,$5::registration_type,$6,$7,$8,$9,$10) RETURNING *`,
      [fields.fullName, fields.email, fields.phone || null, fields.affiliation || null,
        fields.registrationType, fields.teamId || null, fields.dietaryNotes || null,
        fields.tshirtSize || null, fields.notes || null, actor.id]
    );
    const registration = rows[0];

    const { task, notification } = await checkCapacityOverflow(client, {
      registrationId: registration.id,
      actor,
    });

    await logActivity(client, {
      kind: task ? 'ESCALATED' : 'CREATED',
      entityType: 'registration',
      entityId: registration.id,
      summary: task
        ? `Registrations exceeded venue capacity — Logistics escalated`
        : `${registration.full_name} registered (${registration.registration_type.toLowerCase()})`,
      detail: fields.affiliation || null,
      module: 'registrations',
      actor,
    });

    return { registration, generatedTask: task, generatedNotifications: [notification].filter(Boolean) };
  });

  emitCascade(result.generatedNotifications, 'registration-capacity');
  return result;
}

async function transitionStatus(registrationId, newStatus, actor) {
  if (!STATUSES.includes(newStatus)) {
    throw new ApiError(400, `status must be one of: ${STATUSES.join(', ')}`);
  }

  const result = await withTransaction(async (client) => {
    const { rows: existingRows } = await client.query(
      `SELECT * FROM registrations WHERE id = $1 FOR UPDATE`,
      [registrationId]
    );
    const registration = existingRows[0];
    if (!registration) throw new ApiError(404, 'Registration not found');

    const previousStatus = registration.status;

    const { rows: updatedRows } = await client.query(
      `UPDATE registrations SET status = $1::registration_status WHERE id = $2 RETURNING *`,
      [newStatus, registrationId]
    );

    let generatedTask = null;
    const notifications = [];

    // Only worth checking when the change could have grown the committed
    // headcount; cancelling or waitlisting can only shrink it.
    const nowCommitted = COMMITTED_STATUSES.includes(newStatus);
    const wasCommitted = COMMITTED_STATUSES.includes(previousStatus);

    if (nowCommitted && !wasCommitted) {
      const { task, notification } = await checkCapacityOverflow(client, { registrationId, actor });
      generatedTask = task;
      if (notification) notifications.push(notification);
    }

    await logActivity(client, {
      kind: generatedTask ? 'ESCALATED' : 'STATUS_CHANGED',
      entityType: 'registration',
      entityId: registrationId,
      summary: generatedTask
        ? `Registrations exceeded venue capacity — Logistics escalated`
        : `${registration.full_name} registration → ${newStatus.toLowerCase()}`,
      detail: `${previousStatus} → ${newStatus}`,
      module: 'registrations',
      actor,
    });

    return { registration: updatedRows[0], generatedTask, generatedNotifications: notifications };
  });

  emitCascade(result.generatedNotifications, 'registration-capacity');

  return result;
}

module.exports = { createRegistration, transitionStatus, getCapacity, STATUSES };
