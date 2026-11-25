const router = require('express').Router();
const { authenticate, requireCapability } = require('../../middleware/auth');
const { validateUrlFields } = require('../../middleware/validateUrl');
const controller = require('./venues.controller');

const URL_FIELDS = ['streamUrl'];

router.use(authenticate);

router.get('/', controller.list);
router.get('/:id', controller.getById);
router.get('/:id/sessions', controller.getSessions);
router.get('/:id/availability', controller.getAvailability);

router.post('/', requireCapability('venues.write'), validateUrlFields(URL_FIELDS), controller.create);
router.patch('/:id', requireCapability('venues.write'), validateUrlFields(URL_FIELDS), controller.update);
router.delete('/:id', requireCapability('venues.delete'), controller.remove);

module.exports = router;
