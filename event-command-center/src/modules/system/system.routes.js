const router = require('express').Router();
const { requireCronSecret } = require('../../middleware/cronAuth');
const controller = require('./system.controller');

// Deliberately NOT behind `authenticate` — Vercel Cron calls this without a
// user session, only the CRON_SECRET bearer header (see cronAuth.js).
router.get('/keep-alive', requireCronSecret, controller.keepAlive);

module.exports = router;
