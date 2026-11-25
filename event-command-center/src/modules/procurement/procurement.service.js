const { withTransaction } = require('../../utils/transaction');
const ApiError = require('../../utils/ApiError');
const { spawnTask, spawnNotification, logActivity, emitCascade } = require('../../utils/cascade');

const STATUSES = ['QUOTE_REQUESTED', 'QUOTE_RECEIVED', 'NEGOTIATING', 'CONFIRMED', 'CANCELLED'];

const money = (amount, currency) =>
  amount !== null && amount !== undefined ? `${amount} ${String(currency || '').trim()}`.trim() : 'amount TBD';

// Procurement -> Finance cascade. A CONFIRMED quote is a real spending
// commitment that doesn't exist in the ledger yet, so the Treasurer is told
// to book it rather than discovering it later.
async function transitionStatus(itemId, newStatus, actor) {
  if (!STATUSES.includes(newStatus)) {
    throw new ApiError(400, `status must be one of: ${STATUSES.join(', ')}`);
  }

  const result = await withTransaction(async (client) => {
    const { rows: existingRows } = await client.query(
      `SELECT p.*, v.name AS vendor_name
       FROM procurement_items p
       LEFT JOIN vendors v ON v.id = p.vendor_id
       WHERE p.id = $1
       FOR UPDATE OF p`,
      [itemId]
    );
    const item = existingRows[0];
    if (!item) throw new ApiError(404, 'Procurement item not found');

    const previousStatus = item.status;

    const { rows: updatedRows } = await client.query(
      `UPDATE procurement_items SET status = $1::procurement_status, updated_at = now() WHERE id = $2 RETURNING *`,
      [newStatus, itemId]
    );

    const value = money(item.quoted_amount, item.currency);
    const vendorLabel = item.vendor_name ? ` with ${item.vendor_name}` : '';

    let generatedTask = null;
    const notifications = [];

    if (newStatus === 'CONFIRMED' && previousStatus !== 'CONFIRMED' && !item.linked_expense_id) {
      generatedTask = await spawnTask(client, {
        title: `Book "${item.title}" to the expense ledger`,
        description: `${item.title}${vendorLabel} was confirmed at ${value} by ${actor.email}. Book it to the ledger so the commitment shows against the budget.`,
        assignedRole: 'TREASURER',
        departmentId: item.department_id,
        priority: 'HIGH',
        relatedType: 'procurement',
        relatedId: itemId,
        actor,
      });

      notifications.push(await spawnNotification(client, {
        recipientRole: 'TREASURER',
        title: 'Procurement confirmed — expense to book',
        message: `${item.title}${vendorLabel} confirmed at ${value}. Book it to the ledger.`,
        relatedTaskId: generatedTask.id,
      }));
    }

    await logActivity(client, {
      kind: newStatus === 'CONFIRMED' ? 'CASCADE_FIRED' : 'STATUS_CHANGED',
      entityType: 'procurement',
      entityId: itemId,
      summary: newStatus === 'CONFIRMED'
        ? `${item.title} confirmed at ${value}${vendorLabel} — Treasurer notified to book it`
        : `${item.title} quote → ${newStatus.replace(/_/g, ' ')}`,
      detail: `${previousStatus} → ${newStatus} · ${value}`,
      module: 'procurement',
      actor,
    });

    return { procurementItem: updatedRows[0], generatedTask, generatedNotifications: notifications };
  });

  emitCascade(result.generatedNotifications, 'procurement-status');

  return result;
}

// Procurement -> Finance. Turns a CONFIRMED quote into a real `expenses`
// row, once only (linked_expense_id blocks a second conversion so the
// ledger can't double-count the same quote).
async function convertToExpense(itemId, actor) {
  const result = await withTransaction(async (client) => {
    const { rows: itemRows } = await client.query(
      `SELECT * FROM procurement_items WHERE id = $1 FOR UPDATE`,
      [itemId]
    );
    const item = itemRows[0];
    if (!item) throw new ApiError(404, 'Procurement item not found');
    if (item.linked_expense_id) throw new ApiError(409, 'Already converted to an expense');
    if (item.status !== 'CONFIRMED') throw new ApiError(400, 'Only CONFIRMED procurement items can be converted to an expense');
    if (item.quoted_amount === null) throw new ApiError(400, 'quotedAmount must be set before converting to an expense');

    const { rows: vendorRows } = await client.query(`SELECT name FROM vendors WHERE id = $1`, [item.vendor_id]);
    const vendorName = vendorRows[0]?.name || null;

    const { rows: expenseRows } = await client.query(
      `INSERT INTO expenses (title, department_id, vendor, amount, currency, created_by)
       VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
      [item.title, item.department_id, vendorName, item.quoted_amount, item.currency, actor.id]
    );
    const expense = expenseRows[0];

    const { rows: updatedRows } = await client.query(
      `UPDATE procurement_items SET linked_expense_id = $1, updated_at = now() WHERE id = $2 RETURNING *`,
      [expense.id, item.id]
    );

    // Any open "book this to the ledger" task this item spawned is now done
    // — closing it here keeps the Task Force queue honest instead of leaving
    // an already-satisfied item for someone to tick off manually.
    const { rows: closedTasks } = await client.query(
      `UPDATE tasks SET status = 'COMPLETED', completed_at = now(), updated_at = now()
       WHERE related_procurement_item_id = $1 AND source = 'SYSTEM' AND status <> 'COMPLETED'
       RETURNING id`,
      [item.id]
    );

    const value = money(item.quoted_amount, item.currency);
    await logActivity(client, {
      kind: 'CONVERTED',
      entityType: 'procurement',
      entityId: item.id,
      summary: `${item.title} booked to the ledger — ${value} committed against the budget`,
      detail: vendorName ? `Vendor: ${vendorName}` : null,
      module: 'procurement',
      actor,
    });

    return { procurementItem: updatedRows[0], expense, closedTaskCount: closedTasks.length };
  });

  return result;
}

module.exports = { transitionStatus, convertToExpense, STATUSES };
