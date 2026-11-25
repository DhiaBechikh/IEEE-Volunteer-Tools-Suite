const router = require('express').Router();
const { authenticate, requireCapability } = require('../../middleware/auth');
const { validateUrlFields } = require('../../middleware/validateUrl');
const assets = require('./mediaAssets.controller');
const milestones = require('./mediaMilestones.controller');

router.use(authenticate);

// Every role reads (volunteers explicitly "track the overall media/PR
// progress timeline" per spec); writes are gated by requireCapability alone
// so an Access Matrix grant of media.write to another role actually works.
const canWriteCap = requireCapability('media.write');
const canDeleteCap = requireCapability('media.delete');

router.get('/assets', assets.list);
router.get('/assets/:id', assets.getById);
router.post('/assets', canWriteCap, assets.create);
router.patch('/assets/:id', canWriteCap, assets.update);
router.patch('/assets/:id/status', canWriteCap, assets.updateStatus);
router.delete('/assets/:id', canDeleteCap, assets.remove);

router.get('/milestones', milestones.list);
router.post('/milestones', canWriteCap, validateUrlFields(['linkUrl']), milestones.create);
router.patch('/milestones/:id', canWriteCap, validateUrlFields(['linkUrl']), milestones.update);
router.patch('/milestones/:id/status', canWriteCap, milestones.updateStatus);
router.delete('/milestones/:id', canDeleteCap, milestones.remove);

module.exports = router;
