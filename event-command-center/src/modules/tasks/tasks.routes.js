const router = require('express').Router();
const { authenticate } = require('../../middleware/auth');
const controller = require('./tasks.controller');

// No role gate here: every role touches tasks (their own, or their role's
// queue). Fine-grained scoping happens inside the controller.
router.use(authenticate);

router.get('/', controller.list);
router.get('/:id', controller.getById);
router.post('/', controller.create);
router.patch('/:id', controller.update);
router.patch('/:id/status', controller.updateStatus);
router.delete('/:id', controller.remove);

module.exports = router;
