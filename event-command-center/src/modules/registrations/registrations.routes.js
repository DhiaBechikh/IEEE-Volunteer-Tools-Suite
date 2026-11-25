const router = require('express').Router();
const { authenticate, authorize, requireCapability } = require('../../middleware/auth');
const controller = require('./registrations.controller');

router.use(authenticate);

// Registration is owned by the venue/logistics squad: they seat, feed and
// badge these people. Program Manager reads too (session sizing), and
// VOLUNTEER reads because volunteers staff the desks.
const canRead = authorize('SUPER_ADMIN', 'OPERATOR', 'PROGRAM_MANAGER', 'LOGISTICS', 'VOLUNTEER');
// Writes/deletes are gated by requireCapability alone. Delete in particular
// is seeded (migration 012) for LOGISTICS + OPERATOR only, deliberately
// excluding PROGRAM_MANAGER even though it can read/write — a static
// canWrite list here previously let PROGRAM_MANAGER through the role gate
// (the capability check still caught it, but the drift was a landmine for
// whoever "fixed" the seed to match the role list later).
const canWriteCap = requireCapability('registrations.write');
const canDeleteCap = requireCapability('registrations.delete');

// Teams before /:id so "teams" is never parsed as a registration id.
router.get('/teams', canRead, controller.listTeams);
router.post('/teams', canWriteCap, controller.createTeam);
router.patch('/teams/:id', canWriteCap, controller.updateTeam);
router.delete('/teams/:id', canDeleteCap, controller.removeTeam);

router.get('/capacity', canRead, controller.capacity);

router.get('/', canRead, controller.list);
router.get('/:id', canRead, controller.getById);
router.post('/', canWriteCap, controller.create);
router.patch('/:id', canWriteCap, controller.update);
router.patch('/:id/status', canWriteCap, controller.updateStatus);
router.delete('/:id', canDeleteCap, controller.remove);

module.exports = router;
