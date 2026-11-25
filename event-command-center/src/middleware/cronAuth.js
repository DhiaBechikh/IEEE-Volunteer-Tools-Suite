const ApiError = require('../utils/ApiError');

// Vercel Cron sends `Authorization: Bearer $CRON_SECRET` automatically when
// a CRON_SECRET project env var is set, so cron-only routes can verify the
// call actually came from Vercel's scheduler and not a public crawler.
// If CRON_SECRET isn't configured (e.g. local dev), the check is skipped so
// the endpoint stays reachable for manual testing.
function requireCronSecret(req, res, next) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return next();

  const header = req.headers.authorization || '';
  if (header !== `Bearer ${secret}`) {
    return next(new ApiError(401, 'Invalid or missing cron secret'));
  }
  next();
}

module.exports = { requireCronSecret };
