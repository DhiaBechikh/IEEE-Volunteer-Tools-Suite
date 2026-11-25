const router = require('express').Router();
const { authenticate, authorize, requireCapability } = require('../../middleware/auth');
const controller = require('./leads.controller');

router.use(authenticate);

// Sponsor prospecting is the funnel that feeds the Treasurer's sponsorships
// — owned by Treasurer, overseen by the Program Manager. Mirrors the
// nav.leads grants in migration 009.
const canRead = authorize('SUPER_ADMIN', 'OPERATOR', 'PROGRAM_MANAGER', 'TREASURER');
const canWriteCap = requireCapability('leads.write');
const canDeleteCap = requireCapability('leads.delete');

router.get('/', canRead, controller.list);
router.get('/:id', canRead, controller.getById);
router.post('/', canWriteCap, controller.create);
router.patch('/:id', canWriteCap, controller.update);
router.patch('/:id/stage', canWriteCap, controller.updateStage);
router.post('/:id/convert-to-sponsor', canWriteCap, controller.convertToSponsor);
router.delete('/:id', canDeleteCap, controller.remove);

module.exports = router;
