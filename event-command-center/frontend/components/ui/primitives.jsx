'use client';

import { forwardRef } from 'react';
import { motion } from 'framer-motion';
import { C, FONT, STATUS_COLOR, SPRING } from '@/lib/theme';

// ---------------------------------------------------------------------------
// Buttons
// ---------------------------------------------------------------------------

const BTN_BASE = {
  display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 7,
  borderRadius: 8, fontFamily: FONT, fontWeight: 500, fontSize: 13,
  padding: '7px 14px', cursor: 'pointer', whiteSpace: 'nowrap',
  transition: 'background 0.15s ease, border-color 0.15s ease, color 0.15s ease',
};

const BTN_VARIANTS = {
  primary: { background: C.blue, border: '1px solid transparent', color: '#00202F', fontWeight: 600 },
  ghost: { background: 'transparent', border: `1px solid ${C.border}`, color: C.text },
  subtle: { background: 'transparent', border: '1px solid transparent', color: C.sub },
  danger: { background: 'transparent', border: `1px solid ${C.border}`, color: C.danger },
};

const BTN_HOVER = {
  primary: { filter: 'brightness(1.12)' },
  ghost: { backgroundColor: C.hover, borderColor: '#374151' },
  subtle: { backgroundColor: C.hover, color: C.text },
  danger: { backgroundColor: C.dangerDim, borderColor: 'rgba(248,113,113,0.4)' },
};

export function Button({ variant = 'ghost', small, disabled, style, children, ...rest }) {
  return (
    <motion.button
      whileHover={disabled ? {} : BTN_HOVER[variant]}
      whileTap={disabled ? {} : { scale: 0.97 }}
      transition={SPRING.ui}
      disabled={disabled}
      style={{
        ...BTN_BASE,
        ...BTN_VARIANTS[variant],
        ...(small ? { padding: '4px 10px', fontSize: 12 } : {}),
        ...(disabled ? { opacity: 0.45, cursor: 'default' } : {}),
        ...style,
      }}
      {...rest}
    >
      {children}
    </motion.button>
  );
}

// ---------------------------------------------------------------------------
// Form fields
// ---------------------------------------------------------------------------

const INPUT_STYLE = {
  width: '100%',
  background: '#0A0A0B',
  border: `1px solid ${C.border}`,
  borderRadius: 8,
  padding: '8px 11px',
  color: C.text,
  fontFamily: FONT,
  fontSize: 13,
  transition: 'border-color 0.15s ease, box-shadow 0.15s ease',
};

export function Field({ label, required, error, hint, children }) {
  return (
    <div style={{ marginBottom: 14 }}>
      <label style={{ display: 'block', fontFamily: FONT, fontSize: 12, fontWeight: 500, color: C.sub, marginBottom: 6 }}>
        {label}
        {required ? <span style={{ color: C.orange, marginLeft: 3 }}>*</span> : null}
      </label>
      {children}
      {hint && !error ? (
        <div style={{ fontFamily: FONT, fontSize: 11, color: C.faint, marginTop: 5 }}>{hint}</div>
      ) : null}
      {error ? (
        <div style={{ fontFamily: FONT, fontSize: 11.5, color: C.danger, marginTop: 5 }}>{error}</div>
      ) : null}
    </div>
  );
}

export const Input = forwardRef(function Input(props, ref) {
  return <input ref={ref} {...props} style={{ ...INPUT_STYLE, ...props.style }} />;
});

export function Textarea(props) {
  return <textarea rows={3} {...props} style={{ ...INPUT_STYLE, resize: 'vertical', ...props.style }} />;
}

export function Select({ children, small, ...props }) {
  return (
    <select
      {...props}
      style={{
        ...INPUT_STYLE,
        appearance: 'auto',
        background: '#0A0A0B',
        ...(small ? { padding: '5px 8px', fontSize: 12 } : null),
        ...props.style,
      }}
    >
      {children}
    </select>
  );
}

// ---------------------------------------------------------------------------
// Status pill — the ONLY place list rows get accent color.
// ---------------------------------------------------------------------------

export function StatusPill({ value, label }) {
  const color = STATUS_COLOR[value] || C.sub;
  return (
    <span
      style={{
        display: 'inline-flex', alignItems: 'center', gap: 6,
        fontFamily: FONT, fontSize: 11, fontWeight: 500, letterSpacing: 0.3,
        color, whiteSpace: 'nowrap',
      }}
    >
      <span style={{ width: 6, height: 6, borderRadius: '50%', background: color, flexShrink: 0 }} />
      {(label || value || '').replace(/_/g, ' ')}
    </span>
  );
}

// ---------------------------------------------------------------------------
// Layout helpers
// ---------------------------------------------------------------------------

// `embedded` is for views mounted as a tab inside a hub (Finance, Program,
// Logistics): the hub already shows the page title, so repeating it wastes
// vertical space. The actions still render — they carry each view's
// "+ New …" button, which has to survive the title being dropped.
export function PageHeader({ title, sub, actions, embedded = false }) {
  if (embedded) {
    if (!actions) return null;
    return <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginBottom: 12 }}>{actions}</div>;
  }
  return (
    <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', marginBottom: 24 }}>
      <div>
        <h1 style={{ margin: 0, fontFamily: FONT, fontSize: 20, fontWeight: 600, letterSpacing: -0.3 }}>{title}</h1>
        {sub ? <div style={{ fontFamily: FONT, fontSize: 13, color: C.sub, marginTop: 4 }}>{sub}</div> : null}
      </div>
      <div style={{ display: 'flex', gap: 8 }}>{actions}</div>
    </div>
  );
}

export function Card({ style, children }) {
  return (
    <div
      style={{
        background: 'rgba(255,255,255,0.015)',
        border: `1px solid ${C.borderSoft}`,
        borderRadius: 12,
        ...style,
      }}
    >
      {children}
    </div>
  );
}

export function EmptyState({ title, sub, action }) {
  return (
    <div style={{ padding: '48px 24px', textAlign: 'center' }}>
      <div style={{ fontFamily: FONT, fontSize: 14, fontWeight: 500, color: C.sub }}>{title}</div>
      {sub ? <div style={{ fontFamily: FONT, fontSize: 12.5, color: C.faint, marginTop: 6 }}>{sub}</div> : null}
      {action ? <div style={{ marginTop: 16, display: 'flex', justifyContent: 'center' }}>{action}</div> : null}
    </div>
  );
}

// Row shell for list items: hairline separator, hover tint.
export function Row({ onClick, style, children }) {
  return (
    <motion.div
      onClick={onClick}
      whileHover={{ backgroundColor: 'rgba(255,255,255,0.03)' }}
      style={{
        display: 'flex', alignItems: 'center', gap: 12,
        padding: '11px 16px',
        borderBottom: `1px solid ${C.borderSoft}`,
        cursor: onClick ? 'pointer' : 'default',
        fontFamily: FONT,
        ...style,
      }}
    >
      {children}
    </motion.div>
  );
}
