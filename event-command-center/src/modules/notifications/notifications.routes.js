const router = require('express').Router();
const { authenticate } = require('../../middleware/auth');
const controller = require('./notifications.controller');

router.use(authenticate);

router.get('/', controller.list);
router.patch('/:id/read', controller.markRead);
router.patch('/read-all', controller.markAllRead);

module.exports = router;
