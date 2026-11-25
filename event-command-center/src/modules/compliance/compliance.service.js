const { withTransaction } = require('../../utils/transaction');
const ApiError = require('../../utils/ApiError');
const { spawnTask, spawnNotification, logActivity, emitCascade } = require('../../utils/cascade');

const STATUSES = ['PENDING', 'SUBMITTED', 'APPROVED', 'AT_RISK', 'MISSED'];

// Compliance -> Program Management escalation. These are external deadlines
// with legal/financial consequence, so AT_RISK and MISSED don't just change
// a colour — they open a CRITICAL task and page both the Program Manager and
// the named owner. MISSED is past remedy, so its task is about damage
// control rather than submission.
async function transitionStatus(deadlineId, newStatus, actor) {
  if (!STATUSES.includes(newStatus)) {
    throw new ApiError(400, `status must be one of: ${STATUSES.join(', ')}`);
  }

  const result = await withTransaction(async (client) => {
    const { rows: existingRows } = await client.query(
      `SELECT c.*, u.full_name AS owner_name
       FROM compliance_deadlines c
       LEFT JOIN users u ON u.id = c.owner_user_id
       WHERE c.id = $1
       FOR UPDATE OF c`,
      [deadlineId]
    );
    const deadline = existingRows[0];
    if (!deadline) throw new ApiError(404, 'Compliance deadline not found');

    const previousStatus = deadline.status;

    const { rows: updatedRows } = await client.query(
      `UPDATE compliance_deadlines SET status = $1::compliance_status, updated_at = now() WHERE id = $2 RETURNING *`,
      [newStatus, deadlineId]
    );

    const categoryLabel = String(deadline.category || '').replace(/_/g, ' ').toLowerCase();
    let generatedTask = null;
    const notifications = [];

    const escalating = (newStatus === 'AT_RISK' || newStatus === 'MISSED') && previousStatus !== newStatus;

    if (escalating) {
      const missed = newStatus === 'MISSED';
      generatedTask = await spawnTask(client, {
        title: missed
          ? `MISSED deadline: ${deadline.title} — assess exposure`
          : `At risk: ${deadline.title} — due ${deadline.due_date}`,
        description: missed
          ? `The ${categoryLabel} deadline "${deadline.title}" (due ${deadline.due_date}) was marked MISSED by ${actor.email}. Assess the legal/financial exposure and agree a remediation path.`
          : `The ${categoryLabel} deadline "${deadline.title}" is due ${deadline.due_date} and was flagged AT RISK by ${actor.email}. Escalate and clear it before the date.`,
        assignedRole: 'PROGRAM_MANAGER',
        departmentId: deadline.department_id,
        priority: 'CRITICAL',
        dueDate: deadline.due_date,
        relatedType: 'compliance',
        relatedId: deadlineId,
        actor,
      });

      notifications.push(await spawnNotification(client, {
        recipientRole: 'PROGRAM_MANAGER',
        title: missed ? 'Compliance deadline MISSED' : 'Compliance deadline at risk',
        message: `${deadline.title} (${categoryLabel}) — due ${deadline.due_date}.`,
        relatedTaskId: generatedTask.id,
      }));

      // The named owner is told directly as well — a role broadcast alone can
      // sit unread when everyone assumes someone else has it. Skipped when
      // the owner is the one who just flagged it (they already know).
      if (deadline.owner_user_id && deadline.owner_user_id !== actor.id) {
        notifications.push(await spawnNotification(client, {
          recipientUserId: deadline.owner_user_id,
          title: missed ? 'Your compliance deadline was MISSED' : 'Your compliance deadline is at risk',
          message: `${deadline.title} — due ${deadline.due_date}. You are the owner of record.`,
          relatedTaskId: generatedTask.id,
        }));
      }
    }

    // Clearing an escalation closes the CRITICAL task it opened, so the
    // Task Force queue doesn't keep showing a resolved compliance fire.
    let closedTaskCount = 0;
    if (newStatus === 'APPROVED' || newStatus === 'SUBMITTED') {
      const { rows: closed } = await client.query(
        `UPDATE tasks SET status = 'COMPLETED', completed_at = now(), updated_at = now()
         WHERE related_compliance_id = $1 AND source = 'SYSTEM' AND status <> 'COMPLETED'
         RETURNING id`,
        [deadlineId]
      );
      closedTaskCount = closed.length;
    }

    await logActivity(client, {
      kind: escalating ? 'ESCALATED' : 'STATUS_CHANGED',
      entityType: 'compliance',
      entityId: deadlineId,
      summary: escalating
        ? `${newStatus === 'MISSED' ? 'MISSED' : 'AT RISK'}: ${deadline.title} (due ${deadline.due_date}) — escalated to Program Manager`
        : `${deadline.title} → ${newStatus.replace(/_/g, ' ')}`,
      detail: `${previousStatus} → ${newStatus} · ${categoryLabel} · due ${deadline.due_date}`,
      module: 'compliance',
      actor,
    });

    return { deadline: updatedRows[0], generatedTask, generatedNotifications: notifications, closedTaskCount };
  });

  emitCascade(result.generatedNotifications, 'compliance-escalation');

  return result;
}

module.exports = { transitionStatus, STATUSES };
