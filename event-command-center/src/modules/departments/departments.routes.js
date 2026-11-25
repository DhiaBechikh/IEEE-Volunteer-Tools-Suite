const router = require('express').Router();
const { authenticate, authorize } = require('../../middleware/auth');
const controller = require('./departments.controller');

router.use(authenticate);

// Read is open to every role — departments back filters/dropdowns across
// Tasks, Users, and Finance regardless of who's looking.
router.get('/', controller.list);
router.get('/:id', controller.getById);

// Org-structure changes (creating a department, reassigning its supervisor)
// are SUPER_ADMIN-only — a department supervisor manages tasks *within*
// their department (enforced in tasks.controller.js), not the org chart itself.
router.post('/', authorize('SUPER_ADMIN'), controller.create);
router.patch('/:id', authorize('SUPER_ADMIN'), controller.update);
router.delete('/:id', authorize('SUPER_ADMIN'), controller.remove);

module.exports = router;
