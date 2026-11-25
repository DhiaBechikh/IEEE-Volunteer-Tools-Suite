const router = require('express').Router();

router.use('/auth', require('../modules/auth/auth.routes'));
router.use('/users', require('../modules/users/users.routes'));
router.use('/tracks', require('../modules/tracks/tracks.routes'));
router.use('/venues', require('../modules/venues/venues.routes'));
router.use('/speakers', require('../modules/speakers/speakers.routes'));
router.use('/sessions', require('../modules/sessions/sessions.routes'));
router.use('/sponsors', require('../modules/sponsors/sponsors.routes'));
router.use('/sponsorship-tiers', require('../modules/sponsorshipTiers/sponsorshipTiers.routes'));
router.use('/sponsorships', require('../modules/sponsorships/sponsorships.routes'));
router.use('/tasks', require('../modules/tasks/tasks.routes'));
router.use('/notifications', require('../modules/notifications/notifications.routes'));
router.use('/system', require('../modules/system/system.routes'));
router.use('/departments', require('../modules/departments/departments.routes'));
router.use('/finance', require('../modules/finance/finance.routes'));
router.use('/media', require('../modules/media/media.routes'));
router.use('/access', require('../modules/access/access.routes'));
router.use('/procurement', require('../modules/procurement/procurement.routes'));
router.use('/leads', require('../modules/leads/leads.routes'));
router.use('/compliance', require('../modules/compliance/compliance.routes'));
router.use('/registrations', require('../modules/registrations/registrations.routes'));
router.use('/activity', require('../modules/activity/activity.routes'));

module.exports = router;
