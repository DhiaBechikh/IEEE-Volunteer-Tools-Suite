const { withTransaction } = require('../../utils/transaction');
const ApiError = require('../../utils/ApiError');
const { spawnTask, spawnNotification, logActivity, emitCascade } = require('../../utils/cascade');

// Finance -> Media cascade: a sponsorship becoming APPROVED opens a MEDIA
// task (publish the sponsor's logo) and notifies the MEDIA role.
//
// Exported separately from transitionStatus because it has two callers that
// must behave identically: a normal status PATCH, and the Sponsor
// Prospecting CRM converting a SIGNED lead straight into an APPROVED
// sponsorship. It takes the caller's `client`, so it joins whichever
// transaction it's invoked from rather than opening its own.
// Returns the notification for the caller to emit after ITS commit.
async function applyApprovalCascade(client, { sponsorshipId, companyName, amount, currency, actor, origin }) {
  const task = await spawnTask(client, {
    title: `Publish ${companyName} logo on public site`,
    description: `Sponsorship for ${companyName} (${amount} ${currency || ''}`.trim()
      + `) was approved${origin ? ` via ${origin}` : ''} by ${actor.email}. Add their logo and listing to the public sponsors page.`,
    assignedRole: 'MEDIA',
    priority: 'HIGH',
    relatedType: 'sponsorship',
    relatedId: sponsorshipId,
    actor,
  });

  const notification = await spawnNotification(client, {
    recipientRole: 'MEDIA',
    title: 'New media task: sponsorship approved',
    message: `${companyName} was approved. Publish their logo on the public site.`,
    relatedTaskId: task.id,
  });

  await logActivity(client, {
    kind: 'CASCADE_FIRED',
    entityType: 'sponsorship',
    entityId: sponsorshipId,
    summary: `${companyName} sponsorship approved — media task opened`,
    detail: `${amount} ${currency || ''}`.trim() + ` · logo publication assigned to MEDIA`,
    module: 'finance',
    actor,
  });

  return { task, notification };
}

async function transitionStatus(sponsorshipId, newStatus, actor) {
  const result = await withTransaction(async (client) => {
    const { rows: existingRows } = await client.query(
      `SELECT sp.id, sp.status, sp.amount, sp.currency, s.company_name
       FROM sponsorships sp
       JOIN sponsors s ON s.id = sp.sponsor_id
       WHERE sp.id = $1
       FOR UPDATE OF sp`,
      [sponsorshipId]
    );
    const sponsorship = existingRows[0];
    if (!sponsorship) throw new ApiError(404, 'Sponsorship not found');

    const previousStatus = sponsorship.status;

    const { rows: updatedRows } = await client.query(
      `UPDATE sponsorships SET
         status = $1::sponsorship_status,
         decision_date = CASE WHEN $1::text IN ('APPROVED','REJECTED') THEN CURRENT_DATE ELSE decision_date END,
         updated_at = now()
       WHERE id = $2 RETURNING *`,
      [newStatus, sponsorshipId]
    );
    const updatedSponsorship = updatedRows[0];

    let generatedTask = null;
    let generatedNotification = null;

    if (newStatus === 'APPROVED' && previousStatus !== 'APPROVED') {
      const cascade = await applyApprovalCascade(client, {
        sponsorshipId,
        companyName: sponsorship.company_name,
        amount: sponsorship.amount,
        currency: sponsorship.currency,
        actor,
      });
      generatedTask = cascade.task;
      generatedNotification = cascade.notification;
    } else {
      // FULFILLED is the moment the money actually lands — the single event
      // that moves a sponsorship from `pipeline` into `secured` income (see
      // finance/summary.controller.js), so it's worth its own timeline entry.
      await logActivity(client, {
        kind: 'STATUS_CHANGED',
        entityType: 'sponsorship',
        entityId: sponsorshipId,
        summary: newStatus === 'FULFILLED'
          ? `${sponsorship.company_name} funds received — ${sponsorship.amount} ${String(sponsorship.currency || '').trim()} now secured income`
          : `${sponsorship.company_name} sponsorship → ${newStatus.replace(/_/g, ' ')}`,
        detail: `${previousStatus} → ${newStatus}`,
        module: 'finance',
        actor,
      });
    }

    return { sponsorship: updatedSponsorship, generatedTask, generatedNotification };
  });

  emitCascade(result.generatedNotification, 'sponsorship-approved');

  return result;
}

module.exports = { transitionStatus, applyApprovalCascade };
