const router = require('express').Router();
const { authenticate, authorize, requireCapability } = require('../../middleware/auth');
const { NON_VOLUNTEER_ROLES } = require('../../utils/roleGroups');
const controller = require('./sponsorshipTiers.controller');

router.use(authenticate);

// Financial Ledger: volunteers are strictly locked out, every other role may read.
router.get('/', authorize(...NON_VOLUNTEER_ROLES), controller.list);
router.get('/:id', authorize(...NON_VOLUNTEER_ROLES), controller.getById);
router.post('/', requireCapability('finance.write'), controller.create);
router.patch('/:id', requireCapability('finance.write'), controller.update);
router.delete('/:id', requireCapability('finance.delete'), controller.remove);

module.exports = router;
