'use client';

import { motion, AnimatePresence } from 'framer-motion';
import { C, FONT, SPRING } from '@/lib/theme';
import { useUiStore } from '@/stores/uiStore';

const KIND_COLOR = { error: C.danger, success: C.ok, realtime: C.blue, info: C.sub };

export default function Toasts() {
  const toasts = useUiStore((s) => s.toasts);
  const dismissToast = useUiStore((s) => s.dismissToast);

  return (
    <div
      style={{
        position: 'fixed', right: 20, bottom: 20, zIndex: 100,
        display: 'flex', flexDirection: 'column-reverse', gap: 8, pointerEvents: 'none',
      }}
    >
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.div
            key={t.id}
            layout
            initial={{ opacity: 0, y: 12, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, transition: { duration: 0.15 } }}
            transition={SPRING.ui}
            onClick={() => dismissToast(t.id)}
            style={{
              pointerEvents: 'auto', width: 320, cursor: 'pointer',
              background: 'rgba(10,10,11,0.92)',
              backdropFilter: 'blur(12px)', WebkitBackdropFilter: 'blur(12px)',
              border: `1px solid ${C.border}`,
              borderLeft: `2px solid ${KIND_COLOR[t.kind] || C.sub}`,
              borderRadius: 10, padding: '11px 14px',
              boxShadow: '0 12px 40px rgba(0,0,0,0.5)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
              {t.kind === 'realtime' ? (
                <span style={{ width: 6, height: 6, borderRadius: '50%', background: C.blue, animation: 'syncPulse 1.6s ease-in-out infinite' }} />
              ) : null}
              <span style={{ fontFamily: FONT, fontSize: 11, fontWeight: 600, letterSpacing: 0.6, color: KIND_COLOR[t.kind] || C.sub }}>
                {t.title}
              </span>
            </div>
            {t.message ? (
              <div style={{ fontFamily: FONT, fontSize: 12.5, color: C.text, marginTop: 4, lineHeight: 1.45 }}>
                {t.message}
              </div>
            ) : null}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
