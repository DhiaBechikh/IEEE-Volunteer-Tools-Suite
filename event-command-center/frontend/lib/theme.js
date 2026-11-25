// Obsidian design system — Linear/Vercel-grade minimalism.
// Black canvas, paper-white text, razor-thin slate borders, and exactly two
// accents used functionally: Electric Blue for active/interactive, Signal
// Orange for urgency/pipeline value/conflict. Nothing else gets color.

export const C = {
  bg: '#050505',
  panel: 'rgba(0,0,0,0.4)',          // glass panels: backdrop-blur over black
  raised: '#0A0A0B',                 // solid raised surfaces (drawers, menus)
  hover: 'rgba(255,255,255,0.04)',
  active: 'rgba(0,171,252,0.08)',
  border: '#1F2937',                 // muted slate
  borderSoft: 'rgba(31,41,55,0.6)',
  text: '#FFFFFF',
  sub: '#9CA3AF',
  faint: '#6B7280',
  blue: '#00ABFC',
  blueDim: 'rgba(0,171,252,0.14)',
  orange: '#FF6900',
  orangeDim: 'rgba(255,105,0,0.14)',
  danger: '#F87171',
  dangerDim: 'rgba(248,113,113,0.12)',
  ok: '#34D399',
};

export const FONT = "'Inter', 'Poppins', -apple-system, 'Segoe UI', sans-serif";

export const glass = {
  background: C.panel,
  backdropFilter: 'blur(12px)',
  WebkitBackdropFilter: 'blur(12px)',
};

// Springs — one voice for the whole app.
export const SPRING = {
  drawer: { type: 'spring', stiffness: 480, damping: 44 },
  ui: { type: 'spring', stiffness: 550, damping: 38 },
  soft: { duration: 0.18, ease: [0.22, 1, 0.36, 1] },
};

export const fadeUp = {
  initial: { opacity: 0, y: 6 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.25, ease: [0.22, 1, 0.36, 1] },
};

// Status → functional color. Blue = in motion, white/sub = neutral,
// orange = needs attention or carries money, green = landed.
export const STATUS_COLOR = {
  // speakers
  INVITED: C.sub,
  CONFIRMED: C.blue,
  DECLINED: C.faint,
  CANCELLED: C.faint,
  COMPLETED: C.ok,
  // sponsorships
  PROSPECT: C.sub,
  APPLIED: C.blue,
  UNDER_REVIEW: C.orange,
  APPROVED: C.blue,
  FULFILLED: C.ok,
  REJECTED: C.faint,
  WITHDRAWN: C.faint,
  // tasks
  PENDING: C.sub,
  IN_PROGRESS: C.blue,
  BLOCKED: C.orange,
  // priorities
  CRITICAL: C.orange,
  HIGH: C.orange,
  MEDIUM: C.blue,
  LOW: C.sub,
  // sessions
  DRAFT: C.sub,
  SCHEDULED: C.blue,
  ONGOING: C.blue,
  // procurement pipeline
  QUOTE_REQUESTED: C.sub,
  QUOTE_RECEIVED: C.blue,
  NEGOTIATING: C.orange,
  // sponsor prospecting CRM
  RESEARCHING: C.sub,
  CONTACTED: C.blue,
  IN_CONVERSATION: C.blue,
  VERBAL_COMMIT: C.orange,
  SIGNED: C.ok,
  COLD: C.faint,
  // risk & compliance tracker
  SUBMITTED: C.blue,
  AT_RISK: C.orange,
  MISSED: C.danger,
};

export const initialsOf = (name) =>
  (name || '')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase() || '??';

export function LogoPaths() {
  return (
    <>
      <path d="M2 26 L14 8 L20 8 L11 26 Z" fill="#00ABFC" />
      <path d="M13 26 L23 12 L29 12 L20 26 Z" fill="#FF6900" />
    </>
  );
}
