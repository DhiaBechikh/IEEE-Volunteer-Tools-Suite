'use client';

import { motion } from 'framer-motion';
import { C, FONT, SPRING } from '@/lib/theme';

// Status tab bar with a sliding active-pill indicator (motion.div layoutId).
// tabs: [{ id, label, count? }]
export default function Tabs({ tabs, value, onChange }) {
  return (
    <div style={{ display: 'flex', gap: 2, borderBottom: `1px solid ${C.borderSoft}`, marginBottom: 16 }}>
      {tabs.map((t) => {
        const active = t.id === value;
        return (
          <button
            key={t.id}
            onClick={() => onChange(t.id)}
            style={{
              position: 'relative',
              background: 'none', border: 'none', cursor: 'pointer',
              padding: '9px 14px 11px',
              fontFamily: FONT, fontSize: 13, fontWeight: 500,
              color: active ? C.text : C.sub,
              display: 'flex', alignItems: 'center', gap: 6,
            }}
          >
            {t.label}
            {t.count !== undefined ? (
              <span
                style={{
                  fontSize: 11, fontWeight: 600, color: active ? C.blue : C.faint,
                  background: active ? C.blueDim : 'rgba(255,255,255,0.04)',
                  borderRadius: 10, padding: '1px 6px',
                }}
              >
                {t.count}
              </span>
            ) : null}
            {active ? (
              <motion.div
                layoutId="tabsIndicator"
                transition={SPRING.ui}
                style={{ position: 'absolute', left: 0, right: 0, bottom: -1, height: 2, background: C.blue, borderRadius: 2 }}
              />
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
