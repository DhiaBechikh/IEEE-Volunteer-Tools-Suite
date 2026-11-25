const router = require('express').Router();
const { authenticate } = require('../../middleware/auth');
const controller = require('./activity.controller');

router.use(authenticate);

// Read-only cross-module timeline. No authorize() gate: every authenticated
// role may read the feed, but the controller filters rows down to the
// modules that role can actually see (nav.* capabilities), so the gate is
// per-row rather than per-route.
router.get('/', controller.list);

module.exports = router;
