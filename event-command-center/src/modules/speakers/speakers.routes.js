const router = require('express').Router();
const { authenticate, requireCapability } = require('../../middleware/auth');
const { validateUrlFields } = require('../../middleware/validateUrl');
const controller = require('./speakers.controller');

const URL_FIELDS = ['linkedinUrl', 'portfolioUrl', 'googleScholarUrl', 'photoUrl'];

router.use(authenticate);

router.get('/', controller.list);
router.get('/:id', controller.getById);
router.post('/', requireCapability('speakers.write'), validateUrlFields(URL_FIELDS), controller.create);
router.patch('/:id', requireCapability('speakers.write'), validateUrlFields(URL_FIELDS), controller.update);
router.patch('/:id/status', requireCapability('speakers.write'), controller.updateStatus);
router.delete('/:id', requireCapability('speakers.delete'), controller.remove);

module.exports = router;
