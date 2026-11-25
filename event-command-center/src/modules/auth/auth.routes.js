const router = require('express').Router();
const { authenticate } = require('../../middleware/auth');
const controller = require('./auth.controller');

router.post('/login', controller.login);
router.get('/me', authenticate, controller.me);

module.exports = router;
