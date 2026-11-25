const router = require('express').Router();
const { authenticate, authorize, requireCapability } = require('../../middleware/auth');
const { NON_VOLUNTEER_ROLES } = require('../../utils/roleGroups');
const categories = require('./expenseCategories.controller');
const expenses = require('./expenses.controller');
const { summary } = require('./summary.controller');

router.use(authenticate);

// Financial Ledger: volunteers are strictly locked out, every other role may
// read. Writes are gated by requireCapability alone (not also a static role
// list) so that granting finance.write to a role via the Access Matrix
// actually takes effect instead of being silently blocked by a hardcoded
// allow-list that doesn't know about the grant.
const canRead = authorize(...NON_VOLUNTEER_ROLES);
const canWriteCap = requireCapability('finance.write');
const canDeleteCap = requireCapability('finance.delete');

router.get('/summary', canRead, summary);

router.get('/expense-categories', canRead, categories.list);
router.post('/expense-categories', canWriteCap, categories.create);
router.delete('/expense-categories/:id', canDeleteCap, categories.remove);

router.get('/expenses', canRead, expenses.list);
router.get('/expenses/:id', canRead, expenses.getById);
router.post('/expenses', canWriteCap, expenses.create);
router.patch('/expenses/:id', canWriteCap, expenses.update);
router.patch('/expenses/:id/status', canWriteCap, expenses.updateStatus);
router.delete('/expenses/:id', canDeleteCap, expenses.remove);

module.exports = router;
