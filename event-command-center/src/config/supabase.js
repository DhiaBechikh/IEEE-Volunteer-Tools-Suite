const { createClient } = require('@supabase/supabase-js');
const env = require('./env');

// Anon-key client: used ONLY to verify user-issued access tokens via
// auth.getUser(token) in src/middleware/auth.js. Never used to query tables —
// all data access stays on the `pg` pool (src/config/db.js).
const authClient =
  env.supabaseUrl && env.supabaseAnonKey
    ? createClient(env.supabaseUrl, env.supabaseAnonKey, { auth: { persistSession: false } })
    : null;

// Service-role client: elevated privileges, used ONLY by the Realtime
// broadcast helper (src/modules/notifications/notifications.realtime.js).
// Never expose this client or its key on a response path.
const serviceClient =
  env.supabaseUrl && env.supabaseServiceRoleKey
    ? createClient(env.supabaseUrl, env.supabaseServiceRoleKey, { auth: { persistSession: false } })
    : null;

module.exports = { authClient, serviceClient };
