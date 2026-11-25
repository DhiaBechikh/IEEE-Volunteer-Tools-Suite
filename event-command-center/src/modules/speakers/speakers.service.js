const { withTransaction } = require('../../utils/transaction');
const ApiError = require('../../utils/ApiError');
const { spawnTask, spawnNotification, logActivity, emitCascade } = require('../../utils/cascade');

// Program -> Logistics cascade: confirming a speaker automatically opens a
// LOGISTICS task (travel + accommodation) and notifies the LOGISTICS role.
// Runs in one transaction so the status change and its side effects are atomic.
async function transitionStatus(speakerId, newStatus, actor) {
  const result = await withTransaction(async (client) => {
    const { rows: existingRows } = await client.query(
      `SELECT id, full_name, status FROM speakers WHERE id = $1 FOR UPDATE`,
      [speakerId]
    );
    const speaker = existingRows[0];
    if (!speaker) throw new ApiError(404, 'Speaker not found');

    const previousStatus = speaker.status;

    const { rows: updatedRows } = await client.query(
      `UPDATE speakers SET status = $1, updated_at = now() WHERE id = $2 RETURNING *`,
      [newStatus, speakerId]
    );
    const updatedSpeaker = updatedRows[0];

    let generatedTask = null;
    let generatedNotification = null;

    if (newStatus === 'CONFIRMED' && previousStatus !== 'CONFIRMED') {
      generatedTask = await spawnTask(client, {
        title: `Arrange travel & accommodation for ${speaker.full_name}`,
        description: `${speaker.full_name} was confirmed by ${actor.email}. Coordinate travel booking, accommodation, and on-site logistics.`,
        assignedRole: 'LOGISTICS',
        priority: 'HIGH',
        relatedType: 'speaker',
        relatedId: speakerId,
        actor,
      });

      generatedNotification = await spawnNotification(client, {
        recipientRole: 'LOGISTICS',
        title: 'New logistics task: speaker confirmed',
        message: `${speaker.full_name} is confirmed. Travel & accommodation arrangements are needed.`,
        relatedTaskId: generatedTask.id,
      });
    }

    await logActivity(client, {
      kind: generatedTask ? 'CASCADE_FIRED' : 'STATUS_CHANGED',
      entityType: 'speaker',
      entityId: speakerId,
      summary: generatedTask
        ? `${speaker.full_name} confirmed — logistics task opened for travel & accommodation`
        : `${speaker.full_name} → ${newStatus.replace(/_/g, ' ').toLowerCase()}`,
      detail: `${previousStatus} → ${newStatus}`,
      module: 'speakers',
      actor,
    });

    return { speaker: updatedSpeaker, generatedTask, generatedNotification };
  });

  emitCascade(result.generatedNotification, 'speaker-confirmed');

  return result;
}

module.exports = { transitionStatus };
