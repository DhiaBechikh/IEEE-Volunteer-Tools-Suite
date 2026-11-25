'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import { C, FONT, SPRING } from '@/lib/theme';
import { DEFAULT_CURRENCY } from '@/lib/mappers';
import { can, canNav } from '@/lib/rbac';
import { useAuthStore } from '@/stores/authStore';
import {
  useSpeakers, useSessions, useTasks, useMediaAssets, useSponsorships, useExpenses,
  useProcurementItems, useSponsorLeads, useComplianceDeadlines, useRegistrations,
  useCreateExpense, useCreateTask, useCreateSponsorLead,
} from '@/lib/queries';

// "new expense 450 catering deposit" -> { kind: 'expense', title: 'catering deposit', amount: 450 }
// "new task follow up with venue" -> { kind: 'task', title: 'follow up with venue' }
// Forgiving on purpose: any amount-shaped token is pulled out, everything
// else becomes the title. A command that doesn't parse just falls through
// to a normal (empty) search rather than erroring.
function parseCommand(raw) {
  const m = /^new\s+(expense|task|lead)\s+(.+)$/i.exec(raw.trim());
  if (!m) return null;
  const kind = m[1].toLowerCase();
  const rest = m[2].trim();
  if (!rest) return null;

  if (kind === 'expense') {
    const amountMatch = rest.match(/(?:^|\s)(\d+(?:\.\d+)?)(?:\s|$)/);
    const amount = amountMatch ? Number(amountMatch[1]) : null;
    const title = (amount !== null ? rest.replace(amountMatch[0], ' ') : rest).trim();
    if (!title) return null;
    return { kind: 'expense', title, amount };
  }
  return { kind, title: rest };
}

// Global Cmd+K / Ctrl+K search across every module the current role can see.
// Selecting a result navigates to that module with `?q=<term>`, which each
// view reads to pre-fill its own search box — the palette doesn't need to
// know each view's internals, it just hands off a query string.
export default function CommandPalette() {
  const role = useAuthStore((s) => s.user?.role);
  const capabilities = useAuthStore((s) => s.capabilities);
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);

  useEffect(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen((v) => !v);
      } else if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    // Lets the topbar's "Search" button open the same palette as Cmd+K.
    const onOpenEvent = () => setOpen(true);
    window.addEventListener('keydown', onKey);
    window.addEventListener('app:command-palette:open', onOpenEvent);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('app:command-palette:open', onOpenEvent);
    };
  }, []);

  useEffect(() => {
    if (!open) {
      setQuery('');
      setSelectedIndex(0);
    }
  }, [open]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  const speakers = useSpeakers();
  const sessions = useSessions();
  const tasks = useTasks();
  const media = useMediaAssets();
  const sponsorships = useSponsorships();
  const expenses = useExpenses();
  const procurementItems = useProcurementItems();
  const sponsorLeads = useSponsorLeads();
  const complianceDeadlines = useComplianceDeadlines();
  const registrations = useRegistrations();

  const createExpense = useCreateExpense();
  const createTask = useCreateTask();
  const createLead = useCreateSponsorLead();

  const items = useMemo(() => {
    const out = [];
    if (canNav(role, 'speakers', capabilities)) {
      (speakers.data || []).forEach((s) => out.push({ kind: 'Speaker', title: s.name, sub: s.organization, href: '/program?tab=speakers' }));
    }
    if (canNav(role, 'sessions', capabilities)) {
      (sessions.data?.sessions || []).forEach((s) => out.push({ kind: 'Session', title: s.title, sub: `${s.day} · ${s.startTime}`, href: '/program?tab=sessions' }));
    }
    if (canNav(role, 'tasks', capabilities)) {
      (tasks.data || []).forEach((t) => out.push({ kind: 'Task', title: t.title, sub: t.priority, href: '/tasks' }));
    }
    if (canNav(role, 'media', capabilities)) {
      (media.data || []).forEach((m) => out.push({ kind: 'Media asset', title: m.name, sub: m.status.replace(/_/g, ' '), href: '/media' }));
    }
    if (canNav(role, 'finance', capabilities)) {
      (sponsorships.data || []).forEach((s) => out.push({ kind: 'Sponsorship', title: s.sponsorName, sub: `${s.amount.toLocaleString()} ${s.currency}`, href: `/finance?tab=${s.fundingSource === 'IEEE_FUNDING' ? 'ieeeFunding' : 'sponsorships'}` }));
      (expenses.data || []).forEach((e) => out.push({ kind: 'Expense', title: e.title, sub: `${e.amount.toLocaleString()} ${e.currency}`, href: '/finance?tab=expenses' }));
    }
    if (canNav(role, 'procurement', capabilities)) {
      (procurementItems.data || []).forEach((p) => out.push({ kind: 'Procurement', title: p.title, sub: p.vendorName || p.status.replace(/_/g, ' '), href: '/finance?tab=quotes' }));
    }
    if (canNav(role, 'leads', capabilities)) {
      (sponsorLeads.data || []).forEach((l) => out.push({ kind: 'Sponsor lead', title: l.organizationName, sub: l.stage.replace(/_/g, ' '), href: `/finance?tab=${l.fundingSource === 'IEEE_FUNDING' ? 'ieeeFunding' : 'sponsorships'}` }));
    }
    if (canNav(role, 'compliance', capabilities)) {
      (complianceDeadlines.data || []).forEach((c) => out.push({ kind: 'Compliance', title: c.title, sub: c.dueDate || c.status, href: '/logistics?tab=compliance' }));
    }
    if (canNav(role, 'registrations', capabilities)) {
      (registrations.data || []).forEach((r) => out.push({ kind: 'Registration', title: r.fullName, sub: r.affiliation || r.status, href: '/logistics?tab=registrations' }));
    }
    return out;
  }, [
    role, capabilities, speakers.data, sessions.data, tasks.data, media.data, sponsorships.data, expenses.data,
    procurementItems.data, sponsorLeads.data, complianceDeadlines.data, registrations.data,
  ]);

  const results = useMemo(() => {
    if (!query.trim()) return items.slice(0, 8);
    const q = query.toLowerCase();
    return items.filter((it) => it.title.toLowerCase().includes(q) || (it.sub || '').toLowerCase().includes(q)).slice(0, 20);
  }, [items, query]);

  // The action executor: "new expense 450 catering" resolves to a single
  // executable row pinned above the search results, gated by the same
  // capability the target module's create button already checks.
  const command = useMemo(() => parseCommand(query), [query]);
  const actionItem = useMemo(() => {
    if (!command) return null;
    if (command.kind === 'expense' && can(role, 'finance.write', capabilities)) {
      return {
        isAction: true,
        kind: '⚡ Create expense',
        title: command.title,
        sub: command.amount !== null ? `${command.amount.toLocaleString()} ${DEFAULT_CURRENCY}` : 'No amount parsed — edit after creating',
        run: () => createExpense.mutateAsync({ title: command.title, amount: command.amount ?? 0, currency: DEFAULT_CURRENCY }),
      };
    }
    if (command.kind === 'task' && can(role, 'tasks.create', capabilities)) {
      return {
        isAction: true,
        kind: '⚡ Create task',
        title: command.title,
        sub: 'Filed as MEDIUM priority',
        run: () => createTask.mutateAsync({ title: command.title }),
      };
    }
    if (command.kind === 'lead' && can(role, 'leads.write', capabilities)) {
      return {
        isAction: true,
        kind: '⚡ Create sponsor lead',
        title: command.title,
        sub: 'Added at the Researching stage',
        run: () => createLead.mutateAsync({ organizationName: command.title }),
      };
    }
    return null;
  }, [command, role, capabilities]);

  const displayResults = actionItem ? [actionItem, ...results] : results;

  const select = async (item) => {
    setOpen(false);
    if (item.isAction) {
      try {
        await item.run();
      } catch {
        // the mutation hook's own onError already surfaced a toast
      }
      return;
    }
    // item.href may already carry ?tab=… (hub deep links) — append q with the
    // right separator instead of always assuming a bare path.
    const separator = item.href.includes('?') ? '&' : '?';
    router.push(`${item.href}${separator}q=${encodeURIComponent(item.title)}`);
  };

  return (
    <AnimatePresence>
      {open ? (
        <>
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            transition={{ duration: 0.12 }}
            onClick={() => setOpen(false)}
            style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.55)', zIndex: 200 }}
          />
          <motion.div
            initial={{ opacity: 0, y: -8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.98 }}
            transition={SPRING.ui}
            style={{
              position: 'fixed', top: '18%', left: '50%', transform: 'translateX(-50%)',
              width: 560, maxWidth: '90vw', zIndex: 201,
              background: '#0A0A0B', border: `1px solid ${C.border}`, borderRadius: 12,
              boxShadow: '0 24px 70px rgba(0,0,0,0.6)', overflow: 'hidden',
            }}
          >
            <div style={{ padding: '12px 16px', borderBottom: `1px solid ${C.borderSoft}` }}>
              <input
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    setSelectedIndex((i) => (i + 1) % Math.max(displayResults.length, 1));
                  } else if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    setSelectedIndex((i) => (i - 1 + displayResults.length) % Math.max(displayResults.length, 1));
                  } else if (e.key === 'Enter') {
                    e.preventDefault();
                    if (displayResults[selectedIndex]) select(displayResults[selectedIndex]);
                  }
                }}
                placeholder="Search everything, or type a command like new expense…"
                style={{
                  width: '100%', background: 'none', border: 'none', outline: 'none',
                  color: C.text, fontFamily: FONT, fontSize: 14,
                }}
              />
            </div>
            <div style={{ maxHeight: 360, overflowY: 'auto' }}>
              {displayResults.length === 0 ? (
                <div style={{ padding: '24px 16px', fontFamily: FONT, fontSize: 12.5, color: C.faint, textAlign: 'center' }}>
                  No matches.
                </div>
              ) : (
                displayResults.map((it, i) => (
                  <div
                    key={`${it.kind}-${it.title}-${i}`}
                    onClick={() => select(it)}
                    style={{
                      display: 'flex', alignItems: 'center', gap: 10,
                      padding: '9px 16px', cursor: 'pointer',
                      borderBottom: `1px solid ${C.borderSoft}`,
                      borderLeft: it.isAction ? `2px solid ${C.orange}` : '2px solid transparent',
                      background: i === selectedIndex ? 'rgba(255,255,255,0.08)' : 'transparent',
                    }}
                    onMouseEnter={(e) => {
                      setSelectedIndex(i);
                      e.currentTarget.style.background = 'rgba(255,255,255,0.08)';
                    }}
                    onMouseLeave={(e) => (e.currentTarget.style.background = i === selectedIndex ? 'rgba(255,255,255,0.08)' : 'transparent')}
                  >
                    <span
                      style={{
                        fontSize: 10, fontWeight: 600, letterSpacing: 0.4,
                        color: it.isAction ? C.orange : C.blue,
                        background: it.isAction ? C.orangeDim : C.blueDim,
                        borderRadius: 5, padding: '2px 6px', flexShrink: 0, whiteSpace: 'nowrap',
                      }}
                    >
                      {it.kind}
                    </span>
                    <span style={{ flex: 1, minWidth: 0, fontFamily: FONT, fontSize: 13, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {it.title}
                    </span>
                    {it.sub ? (
                      <span style={{ fontFamily: FONT, fontSize: 11.5, color: it.isAction ? C.sub : C.faint, flexShrink: 0 }}>{it.sub}</span>
                    ) : null}
                  </div>
                ))
              )}
            </div>
            <div style={{ padding: '7px 16px', borderTop: `1px solid ${C.borderSoft}`, fontFamily: FONT, fontSize: 10.5, color: C.faint }}>
              {actionItem ? '↵ to run · Esc to close' : '↵ to jump · Esc to close'}
            </div>
          </motion.div>
        </>
      ) : null}
    </AnimatePresence>
  );
}
