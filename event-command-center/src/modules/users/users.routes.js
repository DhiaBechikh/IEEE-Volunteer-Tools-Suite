const router = require('express').Router();
const { authenticate, authorize, requireCapability } = require('../../middleware/auth');
const controller = require('./users.controller');

// User/account management is SUPER_ADMIN-only across the board.
router.use(authenticate, authorize('SUPER_ADMIN'));

const canWriteCap = requireCapability('users.write');

router.get('/', controller.list);
router.get('/:id', controller.getById);
router.post('/', canWriteCap, controller.create);
router.patch('/:id', canWriteCap, controller.update);
router.patch('/:id/password', canWriteCap, controller.resetPassword);
router.delete('/:id', canWriteCap, controller.remove);

module.exports = router;
