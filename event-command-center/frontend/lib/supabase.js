import { createClient } from '@supabase/supabase-js';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

// Browser-side client: Supabase Auth sessions + Realtime subscriptions.
// All table data flows through the Express API, never through this client.
export const supabase = url && anonKey ? createClient(url, anonKey) : null;
