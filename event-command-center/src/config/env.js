require('dotenv').config();

function required(name) {
  const value = process.env[name];
  if (value === undefined || value === '') {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

module.exports = {
  port: parseInt(process.env.PORT || '4000', 10),
  nodeEnv: process.env.NODE_ENV || 'development',
  databaseUrl: required('DATABASE_URL'),
  jwtSecret: required('JWT_SECRET'),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '12h',
  urlValidationTimeoutMs: parseInt(process.env.URL_VALIDATION_TIMEOUT_MS || '5000', 10),

  // All Supabase/email/cron settings below are optional: the app still boots
  // and runs on local JWT auth + no email transport if they're unset. Each
  // feature that depends on one degrades gracefully (see supabase.js,
  // comms.service.js) instead of failing at startup.
  dbPoolMax: parseInt(process.env.DB_POOL_MAX || '', 10) || undefined,
  supabaseUrl: process.env.SUPABASE_URL || null,
  supabaseAnonKey: process.env.SUPABASE_ANON_KEY || null,
  supabaseServiceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY || null,

  resendApiKey: process.env.RESEND_API_KEY || null,
  emailFrom: process.env.EMAIL_FROM || 'Event Command Center <no-reply@events.local>',

  cronSecret: process.env.CRON_SECRET || null,
  defaultCurrency: (process.env.DEFAULT_CURRENCY || 'USD').trim().toUpperCase(),

  // Single source of truth for the "strictly 3 days" scheduling rule
  // (sessions.controller.js validateEventWindow, venues.controller.js
  // getAvailability). No hardcoded fallback here on purpose — if this is
  // unset, session/venue date validation should fail loudly, not silently
  // clamp real data to an invented window (see AUDIT.md #1/#2/#11).
  eventStartDate: required('EVENT_START_DATE'),
  eventDayCount: parseInt(process.env.EVENT_DAY_COUNT || '3', 10),
};
