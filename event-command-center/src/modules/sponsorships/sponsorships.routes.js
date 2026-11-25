const router = require('express').Router();
const { authenticate, authorize, requireCapability } = require('../../middleware/auth');
const { validateUrlFields } = require('../../middleware/validateUrl');
const { NON_VOLUNTEER_ROLES } = require('../../utils/roleGroups');
const controller = require('./sponsorships.controller');

const URL_FIELDS = ['fundingPortalUrl', 'guidelinesUrl'];

router.use(authenticate);

// Financial Ledger: volunteers are strictly locked out, every other role may read.
router.get('/', authorize(...NON_VOLUNTEER_ROLES), controller.list);
router.get('/:id', authorize(...NON_VOLUNTEER_ROLES), controller.getById);
router.post('/', requireCapability('finance.write'), validateUrlFields(URL_FIELDS), controller.create);
router.patch('/:id', requireCapability('finance.write'), validateUrlFields(URL_FIELDS), controller.update);
router.patch('/:id/status', requireCapability('finance.write'), controller.updateStatus);
router.delete('/:id', requireCapability('finance.delete'), controller.remove);

module.exports = router;
