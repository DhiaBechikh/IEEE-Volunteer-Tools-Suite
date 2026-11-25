const { withTransaction } = require('../../utils/transaction');
const ApiError = require('../../utils/ApiError');
const { spawnTask, spawnNotification, logActivity, emitCascade } = require('../../utils/cascade');
const { applyApprovalCascade } = require('../sponsorships/sponsorships.service');

const STAGES = ['RESEARCHING', 'CONTACTED', 'IN_CONVERSATION', 'VERBAL_COMMIT', 'SIGNED', 'COLD', 'DECLINED'];

// CRM -> Finance cascade. A lead reaching a committing stage is the earliest
// point the Treasurer can forecast income, so the funnel pushes to them
// rather than waiting to be polled.
async function transitionStage(leadId, newStage, actor) {
  if (!STAGES.includes(newStage)) {
    throw new ApiError(400, `stage must be one of: ${STAGES.join(', ')}`);
  }

  const result = await withTransaction(async (client) => {
    const { rows: existingRows } = await client.query(
      `SELECT * FROM sponsor_leads WHERE id = $1 FOR UPDATE`,
      [leadId]
    );
    const lead = existingRows[0];
    if (!lead) throw new ApiError(404, 'Sponsor lead not found');

    const previousStage = lead.stage;

    const { rows: updatedRows } = await client.query(
      `UPDATE sponsor_leads SET
         stage = $1::lead_stage,
         last_contacted_at = CASE WHEN $1::text IN ('CONTACTED', 'IN_CONVERSATION') THEN CURRENT_DATE ELSE last_contacted_at END,
         updated_at = now()
       WHERE id = $2 RETURNING *`,
      [newStage, leadId]
    );
    const updatedLead = updatedRows[0];

    const value = lead.estimated_value !== null
      ? `${lead.estimated_value} ${String(lead.currency || '').trim()}`.trim()
      : 'value TBD';

    let generatedTask = null;
    const notifications = [];

    if (newStage === 'SIGNED' && previousStage !== 'SIGNED') {
      // Signed but not yet a `sponsors` row — the Treasurer has to convert it
      // for the amount to enter the ledger at all, so that conversion is the
      // task, pointed back at this lead.
      generatedTask = await spawnTask(client, {
        title: `Book ${lead.organization_name} into the ledger`,
        description: `${lead.organization_name} was signed by ${actor.email} at ${value}. Convert the lead to a sponsor so the amount enters the funding pipeline.`,
        assignedRole: 'TREASURER',
        priority: 'HIGH',
        relatedType: 'lead',
        relatedId: leadId,
        actor,
      });

      notifications.push(await spawnNotification(client, {
        recipientRole: 'TREASURER',
        title: 'Sponsor signed — income to book',
        message: `${lead.organization_name} signed at ${value}. Convert the lead to add it to the funding pipeline.`,
        relatedTaskId: generatedTask.id,
      }));
    } else if (newStage === 'VERBAL_COMMIT' && previousStage !== 'VERBAL_COMMIT') {
      notifications.push(await spawnNotification(client, {
        recipientRole: 'PROGRAM_MANAGER',
        title: 'Sponsor verbally committed',
        message: `${lead.organization_name} verbally committed at ${value}. Push for signature.`,
      }));
    }

    await logActivity(client, {
      kind: newStage === 'SIGNED' ? 'CASCADE_FIRED' : 'STATUS_CHANGED',
      entityType: 'lead',
      entityId: leadId,
      summary: newStage === 'SIGNED'
        ? `${lead.organization_name} signed at ${value} — Treasurer notified to book it`
        : `${lead.organization_name} lead → ${newStage.replace(/_/g, ' ')}`,
      detail: `${previousStage} → ${newStage} · ${value}`,
      module: 'leads',
      actor,
    });

    return { lead: updatedLead, generatedTask, generatedNotifications: notifications };
  });

  emitCascade(result.generatedNotifications, 'lead-stage');

  return result;
}

// CRM -> Finance -> Media chain. Converting a SIGNED lead creates the real
// `sponsors` row and (when a tier/value was tracked) an APPROVED
// `sponsorships` row — then runs the SAME approval cascade a manual
// APPROVED transition would, so the sponsor's logo task is never skipped
// just because the approval arrived through the funnel instead of the
// ledger. converted_sponsor_id makes this idempotent.
async function convertToSponsor(leadId, actor) {
  const result = await withTransaction(async (client) => {
    const { rows: leadRows } = await client.query(
      `SELECT * FROM sponsor_leads WHERE id = $1 FOR UPDATE`,
      [leadId]
    );
    const lead = leadRows[0];
    if (!lead) throw new ApiError(404, 'Sponsor lead not found');
    if (lead.converted_sponsor_id) throw new ApiError(409, 'Already converted to a sponsor');
    if (lead.stage !== 'SIGNED') throw new ApiError(400, 'Only SIGNED leads can be converted to a sponsor');

    const { rows: sponsorRows } = await client.query(
      `INSERT INTO sponsors (company_name, contact_name, contact_email, contact_phone, created_by)
       VALUES ($1,$2,$3,$4,$5) RETURNING *`,
      [lead.organization_name, lead.contact_name, lead.contact_email, lead.contact_phone, actor.id]
    );
    const sponsor = sponsorRows[0];

    let sponsorship = null;
    let generatedTask = null;
    const notifications = [];

    // tier_id is nullable on sponsorships — only the estimated value is
    // actually required to book a ledger entry. Requiring a target tier too
    // meant leads with no tier (the common case for IEEE Funding, which
    // doesn't use the Platinum/Gold/Silver tier concept at all) never
    // produced a sponsorship on conversion — they'd land a manual "set the
    // amount" task instead and silently never appear in the Signed tab.
    if (lead.estimated_value !== null) {
      const { rows: sponsorshipRows } = await client.query(
        `INSERT INTO sponsorships (sponsor_id, tier_id, amount, currency, status, decision_date, funding_source, created_by)
         VALUES ($1,$2,$3,$4,'APPROVED',CURRENT_DATE,$5,$6) RETURNING *`,
        [sponsor.id, lead.target_tier_id, lead.estimated_value, lead.currency, lead.funding_source, actor.id]
      );
      sponsorship = sponsorshipRows[0];

      const cascade = await applyApprovalCascade(client, {
        sponsorshipId: sponsorship.id,
        companyName: sponsor.company_name,
        amount: sponsorship.amount,
        currency: sponsorship.currency,
        actor,
        origin: 'the sponsor prospecting funnel',
      });
      generatedTask = cascade.task;
      notifications.push(cascade.notification);
    } else {
      // No tier/value tracked on the lead, so there's nothing to put in the
      // ledger yet — the sponsor record exists but the Treasurer has to
      // attach the actual sponsorship amount by hand.
      generatedTask = await spawnTask(client, {
        title: `Set sponsorship amount for ${sponsor.company_name}`,
        description: `${sponsor.company_name} was converted from a signed lead by ${actor.email}, but the lead had no target tier or estimated value — add the sponsorship amount so it enters the funding pipeline.`,
        assignedRole: 'TREASURER',
        priority: 'HIGH',
        actor,
      });
      notifications.push(await spawnNotification(client, {
        recipientRole: 'TREASURER',
        title: 'Sponsor created without an amount',
        message: `${sponsor.company_name} is signed but has no sponsorship amount yet.`,
        relatedTaskId: generatedTask.id,
      }));
    }

    const { rows: updatedRows } = await client.query(
      `UPDATE sponsor_leads SET converted_sponsor_id = $1, updated_at = now() WHERE id = $2 RETURNING *`,
      [sponsor.id, lead.id]
    );

    await logActivity(client, {
      kind: 'CONVERTED',
      entityType: 'lead',
      entityId: lead.id,
      summary: sponsorship
        ? `${sponsor.company_name} converted to sponsor — ${sponsorship.amount} ${String(sponsorship.currency || '').trim()} added to the funding pipeline`
        : `${sponsor.company_name} converted to sponsor — amount still needed`,
      detail: `Lead → sponsor${sponsorship ? ' + APPROVED sponsorship' : ''}`,
      module: 'leads',
      actor,
    });

    return { lead: updatedRows[0], sponsor, sponsorship, generatedTask, generatedNotifications: notifications };
  });

  emitCascade(result.generatedNotifications, 'lead-converted');

  return result;
}

module.exports = { transitionStage, convertToSponsor, STAGES };
