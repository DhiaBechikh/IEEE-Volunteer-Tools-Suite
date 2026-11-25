const router = require('express').Router();
const { authenticate, authorize } = require('../../middleware/auth');
const controller = require('./access.controller');

// Access Matrix management is SUPER_ADMIN (webmaster) only.
router.use(authenticate, authorize('SUPER_ADMIN'));

router.get('/', controller.getMatrix);
router.patch('/role', controller.updateRoleCapability);
router.patch('/user', controller.updateUserCapability);

module.exports = router;
