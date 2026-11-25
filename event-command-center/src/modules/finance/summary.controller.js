const pool = require('../../config/db');
const asyncHandler = require('../../utils/asyncHandler');

// Net balance / burn-down: income is `sponsorships`, cost is `expenses`.
// Grouped by currency rather than silently summed across currencies (no FX
// conversion here — a multi-currency summit should read three ledgers, not
// one wrong number).
const summary = asyncHandler(async (req, res) => {
  const [income, cost] = await Promise.all([
    pool.query(`
      SELECT currency,
        COALESCE(SUM(amount) FILTER (WHERE status = 'FULFILLED'), 0) AS secured,
        COALESCE(SUM(amount) FILTER (WHERE status IN ('APPLIED','UNDER_REVIEW','APPROVED')), 0) AS pipeline
      FROM sponsorships
      GROUP BY currency
    `),
    pool.query(`
      SELECT currency,
        COALESCE(SUM(amount) FILTER (WHERE status = 'PAID'), 0) AS paid,
        COALESCE(SUM(amount) FILTER (WHERE status IN ('PLANNED','APPROVED')), 0) AS committed
      FROM expenses
      GROUP BY currency
    `),
  ]);

  const byCurrency = {};
  const ensure = (cur) => (byCurrency[cur] ||= { currency: cur, secured: 0, pipeline: 0, paid: 0, committed: 0 });

  income.rows.forEach((r) => {
    const row = ensure(r.currency.trim());
    row.secured = Number(r.secured);
    row.pipeline = Number(r.pipeline);
  });
  cost.rows.forEach((r) => {
    const row = ensure(r.currency.trim());
    row.paid = Number(r.paid);
    row.committed = Number(r.committed);
  });

  const ledgers = Object.values(byCurrency).map((row) => ({
    ...row,
    netBalance: row.secured - row.paid,
    projectedNetBalance: row.secured + row.pipeline - (row.paid + row.committed),
  }));

  res.json({ ledgers });
});

module.exports = { summary };
