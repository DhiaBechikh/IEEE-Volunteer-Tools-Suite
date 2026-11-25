import { create } from 'zustand';

// Dashboard chrome state: slide-over drawer, toasts, sidebar collapse.
let toastSeq = 0;

export const useUiStore = create((set, get) => ({
  sidebarCollapsed: false,
  toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),

  // drawer: { kind: 'speaker-form' | 'session-form' | 'sponsorship-form' | 'task-form', entity: object | null }
  drawer: null,
  openDrawer: (kind, entity = null) => set({ drawer: { kind, entity } }),
  closeDrawer: () => set({ drawer: null }),

  toasts: [],
  pushToast: ({ title, message, kind = 'info' }) => {
    const id = ++toastSeq;
    set((s) => ({ toasts: [...s.toasts, { id, title, message, kind }] }));
    setTimeout(() => get().dismissToast(id), 5000);
    return id;
  },
  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
}));
