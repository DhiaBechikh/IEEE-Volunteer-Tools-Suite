'use client';

import Link from 'next/link';
import { motion } from 'framer-motion';
import Shell from '@/components/shell/Shell';
import { C, FONT, fadeUp } from '@/lib/theme';
import { Card, PageHeader, StatusPill } from '@/components/ui/primitives';
import {
  useSpeakers, useSessions, useSponsorships, useTasks, useMediaAssets,
  useProcurementItems, useSponsorLeads, useComplianceDeadlines,
  useFinanceSummary, useActivity,
} from '@/lib/queries';
import { DEFAULT_CURRENCY, deriveDaysToEvent, formatMoney } from '@/lib/mappers';
import { useAuthStore } from '@/stores/authStore';
import { canNav } from '@/lib/rbac';

// Where each activity module's events link back to, so a feed row is a
// jumping-off point rather than a dead end.
const MODULE_HREF = {
  speakers: '/program?tab=speakers',
  sessions: '/program?tab=sessions',
  venues: '/logistics?tab=venues',
  finance: '/finance?tab=sponsorships',
  media: '/media',
  tasks: '/tasks',
  procurement: '/finance?tab=quotes',
  leads: '/finance?tab=sponsorships',
  compliance: '/logistics?tab=compliance',
  registrations: '/logistics?tab=registrations',
};

const MODULE_LABEL = {
  speakers: 'Speakers',
  sessions: 'Sessions',
  venues: 'Venues',
  finance: 'Finance',
  media: 'Media',
  tasks: 'Tasks',
  procurement: 'Procurement',
  leads: 'Leads',
  compliance: 'Compliance',
  registrations: 'Registrations',
};

// Cascade/escalation events are the ones worth visually flagging — they mean
// work was created for someone else, which is the whole point of the
// interconnected model.
const KIND_ACCENT = {
  CASCADE_FIRED: C.blue,
  ESCALATED: C.danger,
  CONVERTED: C.ok,
};

function relativeTime(iso) {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.round(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.round(hrs / 24)}d ago`;
}

function Stat({ label, value, accent, href, sub }) {
  const inner = (
    <Card style={{ padding: '16px 18px', height: '100%' }}>
      <div style={{ fontFamily: FONT, fontSize: 11.5, color: C.sub }}>{label}</div>
      <div style={{ fontFamily: FONT, fontSize: 23, fontWeight: 600, letterSpacing: -0.5, marginTop: 5, color: accent || C.text }}>
        {value}
      </div>
      {sub ? <div style={{ fontFamily: FONT, fontSize: 11, color: C.faint, marginTop: 4 }}>{sub}</div> : null}
    </Card>
  );
  return href ? <Link href={href} style={{ textDecoration: 'none', display: 'block' }}>{inner}</Link> : inner;
}

function Panel({ title, children }) {
  return (
    <Card style={{ padding: 0, overflow: 'hidden' }}>
      <div
        style={{
          padding: '13px 16px', borderBottom: `1px solid ${C.borderSoft}`,
          fontFamily: FONT, fontSize: 13, fontWeight: 600,
        }}
      >
        {title}
      </div>
      {children}
    </Card>
  );
}

function EmptyLine({ children }) {
  return <div style={{ padding: '22px 16px', fontFamily: FONT, fontSize: 12.5, color: C.faint }}>{children}</div>;
}

export default function OverviewPage() {
  return (
    <Shell>
      <Overview />
    </Shell>
  );
}

function Overview() {
  const user = useAuthStore((s) => s.user);
  const capabilities = useAuthStore((s) => s.capabilities);
  const role = user?.role;

  const speakers = useSpeakers();
  const sessions = useSessions();
  const tasks = useTasks();
  const media = useMediaAssets();
  const procurement = useProcurementItems();
  const leads = useSponsorLeads();
  const compliance = useComplianceDeadlines();
  const summary = useFinanceSummary();
  const activity = useActivity(25);

  // Every hook is internally role-gated (it won't issue a request the role
  // would be 403'd on), so an empty array means either "no data" or "not
  // visible to you" — both of which should read as a hidden panel, never a
  // misleading zero. Hence the canNav checks on each stat below.
  const sp = speakers.data || [];
  const se = sessions.data?.sessions || [];
  const tk = tasks.data || [];
  const md = media.data || [];
  const pr = procurement.data || [];
  const ld = leads.data || [];
  const cd = compliance.data || [];
  const feed = activity.data || [];
  const ledger = summary.data?.[0];

  const showFinance = canNav(role, 'finance', capabilities);
  const showProcurement = canNav(role, 'procurement', capabilities);
  const showLeads = canNav(role, 'leads', capabilities);
  const showCompliance = canNav(role, 'compliance', capabilities);

  const daysToEvent = deriveDaysToEvent(sessions.data?.dayKeys || []);
  const confirmed = sp.filter((s) => s.status === 'CONFIRMED').length;
  const openTasks = tk.filter((t) => !t.done && t.status !== 'CANCELLED');
  const urgent = openTasks.filter((t) => t.priority === 'CRITICAL' || t.priority === 'HIGH');
  const mediaReady = md.filter((a) => a.status === 'READY' || a.status === 'PUBLISHED').length;

  const openQuotes = pr.filter((p) => ['QUOTE_REQUESTED', 'QUOTE_RECEIVED', 'NEGOTIATING'].includes(p.status));
  const awaitingBooking = pr.filter((p) => p.status === 'CONFIRMED' && !p.linkedExpenseId);
  const liveLeads = ld.filter((l) => !['COLD', 'DECLINED'].includes(l.stage));
  const signedUnconverted = ld.filter((l) => l.stage === 'SIGNED' && !l.convertedSponsorId);
  const liveLeadValue = liveLeads.reduce((sum, l) => sum + (l.estimatedValue || 0), 0);
  const atRisk = cd.filter((c) => c.isAtRisk && !c.isOverdue);
  const overdue = cd.filter((c) => c.isOverdue);
  // Explicitly flagged, as opposed to merely due within the 14-day window.
  const flaggedAtRisk = atRisk.filter((c) => c.status === 'AT_RISK');

  // Cross-module blockers: things already committed in one module that
  // another module still has to act on. This is the payoff of the
  // interconnected model — one list of "the chain is stalled here".
  const blockers = [
    ...overdue.map((c) => ({
      id: `cd-${c.id}`, tone: C.danger, label: 'OVERDUE',
      text: `${c.title} was due ${c.dueDate}`, href: '/logistics?tab=compliance',
    })),
    // isAtRisk is a read-time proximity signal (any open item due within 14
    // days), so distinguish one somebody actually flagged AT_RISK from one
    // that's merely approaching its date — labelling both "AT RISK" would
    // overstate the second.
    ...atRisk.map((c) => ({
      id: `cdr-${c.id}`,
      tone: c.status === 'AT_RISK' ? C.orange : C.sub,
      label: c.status === 'AT_RISK' ? 'AT RISK' : 'DUE SOON',
      text: `${c.title} due ${c.dueDate}`,
      href: '/logistics?tab=compliance',
    })),
    ...signedUnconverted.map((l) => ({
      id: `ld-${l.id}`, tone: C.orange, label: 'UNBOOKED',
      text: `${l.organizationName} is signed but not in the ledger yet`,
      href: `/finance?tab=${l.fundingSource === 'IEEE_FUNDING' ? 'ieeeFunding' : 'sponsorships'}`,
    })),
    ...awaitingBooking.map((p) => ({
      id: `pr-${p.id}`, tone: C.orange, label: 'UNBOOKED',
      text: `${p.title} confirmed but not booked as an expense`, href: '/finance?tab=quotes',
    })),
  ];

  const stats = [
    { key: 'speakers', el: <Stat label="Speakers confirmed" value={`${confirmed} / ${sp.length}`} href="/program?tab=speakers" /> },
    { key: 'sessions', el: <Stat label="Sessions scheduled" value={se.length} href="/program?tab=sessions" /> },
    showFinance && ledger && {
      key: 'income',
      el: (
        <Stat
          label="Income secured"
          value={formatMoney(ledger.secured, ledger.currency)}
          accent={C.orange}
          href="/finance?tab=sponsorships"
          sub={`${formatMoney(ledger.pipeline, ledger.currency)} in pipeline`}
        />
      ),
    },
    showFinance && ledger && {
      key: 'net',
      el: (
        <Stat
          label="Net balance"
          value={formatMoney(ledger.netBalance, ledger.currency)}
          accent={ledger.netBalance >= 0 ? C.blue : C.danger}
          href="/finance?tab=expenses"
          sub={`${formatMoney(ledger.paid, ledger.currency)} spent`}
        />
      ),
    },
    showLeads && {
      key: 'leads',
      el: (
        <Stat
          label="Live sponsor leads"
          value={liveLeads.length}
          href="/finance?tab=sponsorships"
          sub={liveLeadValue > 0 ? `${liveLeadValue.toLocaleString()} ${DEFAULT_CURRENCY} potential` : 'no value tracked'}
        />
      ),
    },
    showProcurement && {
      key: 'procurement',
      el: <Stat label="Open quotes" value={openQuotes.length} href="/finance?tab=quotes" sub={`${awaitingBooking.length} awaiting booking`} />,
    },
    showCompliance && {
      key: 'compliance',
      el: (
        <Stat
          label="Compliance attention"
          value={atRisk.length + overdue.length}
          accent={overdue.length ? C.danger : flaggedAtRisk.length ? C.orange : C.text}
          href="/logistics?tab=compliance"
          sub={
            overdue.length
              ? `${overdue.length} overdue · ${cd.length} tracked`
              : `${flaggedAtRisk.length} flagged at risk · ${cd.length} tracked`
          }
        />
      ),
    },
    { key: 'tasks', el: <Stat label="Open tasks" value={openTasks.length} href="/tasks" sub={`${urgent.length} high priority`} /> },
    { key: 'media', el: <Stat label="Media assets ready" value={`${mediaReady} / ${md.length}`} href="/media" /> },
  ].filter(Boolean);

  return (
    <motion.div {...fadeUp}>
      <PageHeader
        title="Command Center"
        sub={daysToEvent != null ? `${daysToEvent} days to the summit · every module, live` : 'Every module, live'}
      />

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 12 }}>
        {stats.map((s) => <div key={s.key}>{s.el}</div>)}
      </div>

      {blockers.length > 0 && (
        <div style={{ marginTop: 12 }}>
          <Panel title={`Needs attention · ${blockers.length}`}>
            {blockers.slice(0, 8).map((b) => (
              <Link key={b.id} href={b.href} style={{ textDecoration: 'none', color: 'inherit' }}>
                <div
                  style={{
                    display: 'flex', alignItems: 'center', gap: 10,
                    padding: '10px 16px', borderBottom: `1px solid ${C.borderSoft}`,
                    borderLeft: `2px solid ${b.tone}`, fontFamily: FONT,
                  }}
                >
                  <span style={{ fontSize: 9.5, fontWeight: 700, letterSpacing: 0.4, color: b.tone, width: 66, flexShrink: 0 }}>
                    {b.label}
                  </span>
                  <span style={{ flex: 1, minWidth: 0, fontSize: 12.5, color: C.text, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {b.text}
                  </span>
                </div>
              </Link>
            ))}
          </Panel>
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: '1.25fr 1fr', gap: 12, marginTop: 12 }}>
        <Panel title="Activity — across every module">
          {feed.length === 0 ? (
            <EmptyLine>Nothing has happened yet. Status changes and cascades land here.</EmptyLine>
          ) : (
            feed.slice(0, 12).map((a) => (
              <Link key={a.id} href={MODULE_HREF[a.module] || '/'} style={{ textDecoration: 'none', color: 'inherit' }}>
                <div
                  style={{
                    display: 'flex', alignItems: 'flex-start', gap: 10,
                    padding: '10px 16px', borderBottom: `1px solid ${C.borderSoft}`,
                    borderLeft: `2px solid ${KIND_ACCENT[a.kind] || 'transparent'}`,
                    fontFamily: FONT,
                  }}
                >
                  <span
                    style={{
                      fontSize: 9.5, fontWeight: 600, letterSpacing: 0.3, flexShrink: 0,
                      color: C.sub, background: 'rgba(255,255,255,0.05)',
                      borderRadius: 4, padding: '2px 6px', marginTop: 1, width: 74, textAlign: 'center',
                    }}
                  >
                    {MODULE_LABEL[a.module] || a.module}
                  </span>
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <span style={{ display: 'block', fontSize: 12.5, color: C.text, lineHeight: 1.45 }}>{a.summary}</span>
                    <span style={{ display: 'block', fontSize: 10.5, color: C.faint, marginTop: 2 }}>
                      {relativeTime(a.createdAt)}{a.actorEmail ? ` · ${a.actorEmail}` : ''}
                    </span>
                  </span>
                </div>
              </Link>
            ))
          )}
        </Panel>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <Panel title="Priority queue">
            {urgent.length === 0 ? (
              <EmptyLine>Queue clear.</EmptyLine>
            ) : (
              urgent.slice(0, 6).map((t) => (
                <Link key={t.id} href="/tasks" style={{ textDecoration: 'none', color: 'inherit' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 16px', borderBottom: `1px solid ${C.borderSoft}`, fontFamily: FONT }}>
                    <span style={{ flex: 1, minWidth: 0, fontSize: 12.5, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {t.title}
                    </span>
                    <StatusPill value={t.priority} />
                  </div>
                </Link>
              ))
            )}
          </Panel>

          <Panel title="Next sessions">
            {se.length === 0 ? (
              <EmptyLine>No sessions scheduled.</EmptyLine>
            ) : (
              se.slice(0, 5).map((s) => (
                <Link key={s.id} href="/program?tab=sessions" style={{ textDecoration: 'none', color: 'inherit' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 16px', borderBottom: `1px solid ${C.borderSoft}`, fontFamily: FONT }}>
                    <span style={{ fontSize: 11, color: C.blue, fontWeight: 600, width: 88, flexShrink: 0 }}>
                      {s.day} · {s.startTime}
                    </span>
                    <span style={{ flex: 1, minWidth: 0, fontSize: 12.5, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {s.title}
                    </span>
                  </div>
                </Link>
              ))
            )}
          </Panel>
        </div>
      </div>
    </motion.div>
  );
}
