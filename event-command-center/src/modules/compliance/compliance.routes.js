const router = require('express').Router();
const { authenticate, authorize, requireCapability } = require('../../middleware/auth');
const controller = require('./compliance.controller');

router.use(authenticate);

// Risk & Compliance tracks external hard deadlines with legal/financial
// consequence if missed — the most sensitive of the three new modules, so
// it's Program Manager + SUPER_ADMIN only. Mirrors nav.compliance in
// migration 009.
const canRead = authorize('SUPER_ADMIN', 'OPERATOR', 'PROGRAM_MANAGER');
const canWriteCap = requireCapability('compliance.write');
const canDeleteCap = requireCapability('compliance.delete');

router.get('/', canRead, controller.list);
router.get('/:id', canRead, controller.getById);
router.post('/', canWriteCap, controller.create);
router.patch('/:id', canWriteCap, controller.update);
router.patch('/:id/status', canWriteCap, controller.updateStatus);
router.delete('/:id', canDeleteCap, controller.remove);

module.exports = router;
