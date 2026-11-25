'use client';

import { motion, AnimatePresence } from 'framer-motion';
import { C, FONT, SPRING } from '@/lib/theme';

// Right-hand slide-over. Drives every create/edit form in the app.
// Usage: <Drawer open={!!drawer} title="Add speaker" onClose={...} footer={<buttons/>}>form</Drawer>
export default function Drawer({ open, title, onClose, footer, width = 420, children }) {
  return (
    <AnimatePresence>
      {open ? (
        <>
          <motion.div
            key="backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            onClick={onClose}
            style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', zIndex: 90 }}
          />
          <motion.div
            key="panel"
            initial={{ x: width + 40 }}
            animate={{ x: 0 }}
            exit={{ x: width + 40 }}
            transition={SPRING.drawer}
            style={{
              position: 'fixed', top: 0, right: 0, bottom: 0, width,
              zIndex: 91, display: 'flex', flexDirection: 'column',
              background: '#0A0A0B',
              borderLeft: `1px solid ${C.border}`,
              boxShadow: '-24px 0 60px rgba(0,0,0,0.5)',
            }}
          >
            <div
              style={{
                display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                padding: '16px 20px', borderBottom: `1px solid ${C.borderSoft}`, flexShrink: 0,
              }}
            >
              <span style={{ fontFamily: FONT, fontSize: 15, fontWeight: 600, letterSpacing: -0.2 }}>{title}</span>
              <motion.button
                onClick={onClose}
                whileHover={{ backgroundColor: C.hover, color: C.text }}
                style={{
                  background: 'none', border: 'none', color: C.sub, cursor: 'pointer',
                  width: 26, height: 26, borderRadius: 6, fontSize: 16, lineHeight: 1,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                }}
              >
                ×
              </motion.button>
            </div>
            <div style={{ flex: 1, overflowY: 'auto', padding: 20 }}>{children}</div>
            {footer ? (
              <div
                style={{
                  display: 'flex', justifyContent: 'flex-end', gap: 8,
                  padding: '14px 20px', borderTop: `1px solid ${C.borderSoft}`, flexShrink: 0,
                }}
              >
                {footer}
              </div>
            ) : null}
          </motion.div>
        </>
      ) : null}
    </AnimatePresence>
  );
}
