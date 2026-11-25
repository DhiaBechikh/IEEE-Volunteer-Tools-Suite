const router = require('express').Router();
const { authenticate, authorize, requireCapability } = require('../../middleware/auth');
const vendors = require('./vendors.controller');
const items = require('./procurement.controller');

router.use(authenticate);

// Procurement is owned by Logistics (vendor ops) and overseen by the
// Program Manager and Treasurer (budget impact); Media/Volunteer don't read
// vendor negotiations. Mirrors the nav.procurement grants in migration 009.
const canRead = authorize('SUPER_ADMIN', 'OPERATOR', 'PROGRAM_MANAGER', 'LOGISTICS', 'TREASURER');
const canWriteCap = requireCapability('procurement.write');
const canDeleteCap = requireCapability('procurement.delete');

router.get('/vendors', canRead, vendors.list);
router.get('/vendors/:id', canRead, vendors.getById);
router.post('/vendors', canWriteCap, vendors.create);
router.patch('/vendors/:id', canWriteCap, vendors.update);
router.delete('/vendors/:id', canDeleteCap, vendors.remove);

router.get('/', canRead, items.list);
router.get('/:id', canRead, items.getById);
router.post('/', canWriteCap, items.create);
router.patch('/:id', canWriteCap, items.update);
router.patch('/:id/status', canWriteCap, items.updateStatus);
router.post('/:id/convert-to-expense', canWriteCap, items.convertToExpense);
router.delete('/:id', canDeleteCap, items.remove);

module.exports = router;
