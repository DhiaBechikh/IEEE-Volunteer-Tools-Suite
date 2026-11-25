const router = require('express').Router();
const { authenticate, authorize } = require('../../middleware/auth');
const controller = require('./tracks.controller');

router.use(authenticate);

router.get('/', controller.list);
router.get('/:id', controller.getById);
router.post('/', authorize('OPERATOR', 'PROGRAM_MANAGER'), controller.create);
router.patch('/:id', authorize('OPERATOR', 'PROGRAM_MANAGER'), controller.update);
router.delete('/:id', authorize('OPERATOR', 'PROGRAM_MANAGER'), controller.remove);

module.exports = router;
