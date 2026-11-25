// Shared role groupings referenced by more than one module's routes, so the
// "who can see the Financial Ledger" policy lives in exactly one place.
const ALL_ROLES = ['SUPER_ADMIN', 'OPERATOR', 'PROGRAM_MANAGER', 'TREASURER', 'LOGISTICS', 'MEDIA', 'VOLUNTEER'];

// Financial Ledger (sponsorships, sponsors, sponsorship tiers, expenses):
// volunteers are strictly locked out, everyone else may read; only
// TREASURER (+ SUPER_ADMIN, which authorize() always allows) may write.
const NON_VOLUNTEER_ROLES = ALL_ROLES.filter((r) => r !== 'VOLUNTEER');

module.exports = { ALL_ROLES, NON_VOLUNTEER_ROLES };
