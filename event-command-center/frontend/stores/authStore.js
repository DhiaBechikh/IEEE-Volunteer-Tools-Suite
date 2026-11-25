import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { supabase } from '@/lib/supabase';

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api';

// Dual-mode sign-in matching the backend's dual-mode `authenticate()`:
//  1. POST /api/auth/login (local JWT) — the path seeded/local accounts use.
//  2. Fallback: supabase.auth.signInWithPassword — Supabase Auth accounts
//     (mirrored into public.users by the DB trigger as VOLUNTEER).
// Either way the backend's GET /auth/me is what resolves the RBAC role —
// the frontend never trusts a token claim it didn't get from our API.
export const useAuthStore = create(
  persist(
    (set, get) => ({
      token: null,
      user: null, // { id, email, role, fullName? }
      capabilities: null, // live-resolved Access Matrix result, keyed by capability
      mode: null, // 'local' | 'supabase'
      status: 'idle', // idle | authenticating | authenticated | error
      error: null,

      login: async (email, password) => {
        set({ status: 'authenticating', error: null });

        // 1) Local JWT
        try {
          const res = await fetch(`${API}/auth/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, password }),
          });
          if (res.ok) {
            const data = await res.json();
            set({ token: data.token, user: data.user, capabilities: data.capabilities || null, mode: 'local', status: 'authenticated' });
            return true;
          }
        } catch { /* network error — fall through to Supabase */ }

        // 2) Supabase Auth
        if (supabase) {
          const { data, error } = await supabase.auth.signInWithPassword({ email, password });
          if (!error && data?.session) {
            const token = data.session.access_token;
            try {
              const meRes = await fetch(`${API}/auth/me`, { headers: { Authorization: `Bearer ${token}` } });
              if (meRes.ok) {
                const me = await meRes.json();
                set({ token, user: me.user, capabilities: me.capabilities || null, mode: 'supabase', status: 'authenticated' });
                return true;
              }
              const body = await meRes.json().catch(() => ({}));
              set({ status: 'error', error: body.error || 'Account not provisioned for the command center' });
              return false;
            } catch {
              set({ status: 'error', error: 'API unreachable' });
              return false;
            }
          }
        }

        set({ status: 'error', error: 'Invalid credentials' });
        return false;
      },

      signUp: async (email, password, fullName) => {
        if (!supabase) {
          set({ status: 'error', error: 'Supabase not configured' });
          return false;
        }
        set({ status: 'authenticating', error: null });
        const { error } = await supabase.auth.signUp({
          email, password,
          options: { data: { full_name: fullName } },
        });
        if (error) {
          set({ status: 'error', error: error.message });
          return false;
        }
        // The DB trigger mirrors the signup into public.users as VOLUNTEER;
        // sign straight in (email confirmation may gate this on some projects).
        return get().login(email, password);
      },

      logout: async () => {
        if (get().mode === 'supabase' && supabase) {
          try { await supabase.auth.signOut(); } catch { /* ignore */ }
        }
        set({ token: null, user: null, capabilities: null, mode: null, status: 'idle', error: null });
      },

      // Keep the token fresh when Supabase rotates it.
      _setSupabaseToken: (token) => {
        if (get().mode === 'supabase' && token) set({ token });
      },

      // The capabilities map is otherwise only ever fetched at login and
      // persisted to localStorage — an Access Matrix grant/revoke made while
      // a user is already signed in would never reach them until they log
      // out and back in. Called periodically from Shell.jsx. Silent no-op on
      // failure — a stale-but-present capabilities map beats replacing it
      // with null on a flaky request.
      refreshCapabilities: async () => {
        const { token } = get();
        if (!token) return;
        try {
          const res = await fetch(`${API}/auth/me`, { headers: { Authorization: `Bearer ${token}` } });
          if (!res.ok) return;
          const me = await res.json();
          set({ user: me.user, capabilities: me.capabilities || null });
        } catch { /* offline/network blip — keep the last-known capabilities */ }
      },
    }),
    {
      name: 'event-ops-auth',
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({ token: s.token, user: s.user, capabilities: s.capabilities, mode: s.mode, status: s.status }),
    }
  )
);

if (typeof window !== 'undefined' && supabase) {
  supabase.auth.onAuthStateChange((_event, session) => {
    useAuthStore.getState()._setSupabaseToken(session?.access_token || null);
  });
}
