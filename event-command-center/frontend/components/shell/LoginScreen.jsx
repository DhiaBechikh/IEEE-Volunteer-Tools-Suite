'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import { C, FONT, fadeUp, LogoPaths } from '@/lib/theme';
import { useAuthStore } from '@/stores/authStore';
import { Button, Field, Input } from '@/components/ui/primitives';

export default function LoginScreen() {
  const login = useAuthStore((s) => s.login);
  const signUp = useAuthStore((s) => s.signUp);
  const status = useAuthStore((s) => s.status);
  const error = useAuthStore((s) => s.error);

  const [mode, setMode] = useState('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const authenticating = status === 'authenticating';

  const submit = (e) => {
    e.preventDefault();
    if (authenticating) return;
    if (mode === 'signin') login(email, password);
    else signUp(email, password, fullName);
  };

  return (
    <div style={{ position: 'fixed', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: FONT }}>
      <motion.div {...fadeUp} style={{ width: 340 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 28 }}>
          <svg width={30} height={30} viewBox="0 0 34 34" fill="none"><LogoPaths /></svg>
          <div>
            <div style={{ fontSize: 15, fontWeight: 600, letterSpacing: -0.2 }}>EVENT OPS</div>
            <div style={{ fontSize: 11, color: C.faint, letterSpacing: 0.8 }}>COMMAND CENTER</div>
          </div>
        </div>

        <form onSubmit={submit}>
          {mode === 'signup' && (
            <Field label="Full name" required>
              <Input value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Ada Lovelace" />
            </Field>
          )}
          <Field label="Email" required>
            <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="admin@example.com" autoFocus />
          </Field>
          <Field label="Password" required>
            <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" />
          </Field>

          <Button type="submit" variant="primary" disabled={authenticating} style={{ width: '100%', marginTop: 4, padding: '9px 0' }}>
            {authenticating ? 'Authenticating…' : mode === 'signin' ? 'Sign in' : 'Create account'}
          </Button>
        </form>

        {error ? (
          <div style={{ marginTop: 12, fontSize: 12, color: C.danger, textAlign: 'center' }}>{error}</div>
        ) : null}

        <div style={{ marginTop: 18, textAlign: 'center', fontSize: 12, color: C.faint }}>
          {mode === 'signin' ? 'Need an account? ' : 'Have credentials? '}
          <span
            onClick={() => setMode(mode === 'signin' ? 'signup' : 'signin')}
            style={{ color: C.blue, cursor: 'pointer' }}
          >
            {mode === 'signin' ? 'Enlist as volunteer' : 'Sign in'}
          </span>
        </div>
      </motion.div>
    </div>
  );
}
