const router = require('express').Router();
const { authenticate, requireCapability } = require('../../middleware/auth');
const controller = require('./sessions.controller');

router.use(authenticate);

router.get('/', controller.list);
router.get('/:id', controller.getById);
router.post('/', requireCapability('sessions.write'), controller.create);
router.patch('/:id', requireCapability('sessions.write'), controller.update);
router.patch('/:id/status', requireCapability('sessions.write'), controller.updateStatus);
router.delete('/:id', requireCapability('sessions.delete'), controller.remove);

router.post('/:id/speakers', requireCapability('sessions.write'), controller.addPanelSpeaker);
router.delete('/:id/speakers/:speakerId', requireCapability('sessions.write'), controller.removePanelSpeaker);

module.exports = router;
