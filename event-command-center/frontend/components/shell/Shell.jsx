'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { motion } from 'framer-motion';
import { C, FONT, SPRING, LogoPaths, initialsOf } from '@/lib/theme';
import { canNav } from '@/lib/rbac';
import { useAuthStore } from '@/stores/authStore';
import { useUiStore } from '@/stores/uiStore';
import { useSessions, useFinanceSummary, useNotifications, useMarkNotificationRead, useMarkAllNotificationsRead } from '@/lib/queries';
import { deriveDaysToEvent, formatMoney } from '@/lib/mappers';
import LoginScreen from '@/components/shell/LoginScreen';
import Toasts from '@/components/ui/Toasts';
import CommandPalette from '@/components/CommandPalette';
import Drawer from '@/components/ui/Drawer';

// Consolidated from 12 flat items to 8, grouped by the four real OC squads
// instead of by database table: Program (speakers + sessions), Finance
// (pipeline/income/expenses/quotes/vendors), Logistics (venues/registrations/
// hackathon teams/compliance). A hub's `navIds` is every capability that
// could put someone inside it — the item shows if the viewer has ANY of
// them, since each squad still only sees the tabs they're actually granted.
const NAV = [
  { id: 'overview', href: '/', label: 'Overview', icon: '◈', navIds: ['overview'] },
  { id: 'program', href: '/program', label: 'Program', icon: '◉', navIds: ['speakers', 'sessions'] },
  { id: 'finance', href: '/finance', label: 'Finance', icon: '◍', navIds: ['finance', 'procurement', 'leads'] },
  { id: 'logistics', href: '/logistics', label: 'Logistics', icon: '⬡', navIds: ['venues', 'registrations', 'compliance'] },
  { id: 'tasks', href: '/tasks', label: 'Tasks', icon: '☰', navIds: ['tasks'] },
  { id: 'media', href: '/media', label: 'Media & PR', icon: '◫', navIds: ['media'] },
  { id: 'users', href: '/users', label: 'Users', icon: '◎', navIds: ['users'] },
];

export default function Shell({ children }) {
  const pathname = usePathname();
  const user = useAuthStore((s) => s.user);
  const capabilities = useAuthStore((s) => s.capabilities);
  const token = useAuthStore((s) => s.token);
  const logout = useAuthStore((s) => s.logout);
  const refreshCapabilities = useAuthStore((s) => s.refreshCapabilities);
  const collapsed = useUiStore((s) => s.sidebarCollapsed);
  const toggleSidebar = useUiStore((s) => s.toggleSidebar);

  const sessions = useSessions();
  const finance = useFinanceSummary();
  const notifications = useNotifications();
  const markRead = useMarkNotificationRead();
  const markAllRead = useMarkAllNotificationsRead();

  // Only fires for non-VOLUNTEER roles (useFinanceSummary is role-gated
  // internally) — a volunteer never issues this request at all.

  // Hydration guard: SSR and first client paint both render the frame only.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const [notifOpen, setNotifOpen] = useState(false);

  // Re-sync the capabilities map periodically so an Access Matrix
  // grant/revoke reaches an already-signed-in user without them having to
  // log out — otherwise it's only ever fetched once, at login, and persisted
  // to localStorage indefinitely.
  useEffect(() => {
    if (!token) return;
    refreshCapabilities();
    const interval = setInterval(refreshCapabilities, 5 * 60 * 1000);
    window.addEventListener('focus', refreshCapabilities);
    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', refreshCapabilities);
    };
  }, [token, refreshCapabilities]);

  if (!mounted) return <div style={{ minHeight: '100vh', background: C.bg }} />;
  if (!token || !user) {
    return (
      <div style={{ minHeight: '100vh', background: C.bg }}>
        <LoginScreen />
        <Toasts />
      </div>
    );
  }

  const daysToEvent = deriveDaysToEvent(sessions.data?.dayKeys || []);
  const primaryLedger = finance.data?.[0];
  const budgetLabel = primaryLedger ? formatMoney(primaryLedger.secured, primaryLedger.currency) : null;
  const notifList = notifications.data || [];
  const unreadCount = notifList.filter((n) => n.status === 'UNREAD').length;

  const hasAnyNav = (n) => n.navIds.some((navId) => canNav(user.role, navId, capabilities));
  const items = NAV.filter(hasAnyNav);
  const active = (n) => (n.href === '/' ? pathname === '/' : pathname.startsWith(n.href));
  const currentNav = NAV.find((n) => active(n));
  const blocked = currentNav && !hasAnyNav(currentNav);
  const W = collapsed ? 56 : 208;

  return (
    <div style={{ display: 'flex', minHeight: '100vh', background: C.bg, fontFamily: FONT }}>
      {/* Sidebar */}
      <motion.aside
        animate={{ width: W }}
        transition={SPRING.drawer}
        style={{
          flexShrink: 0, borderRight: `1px solid ${C.borderSoft}`,
          display: 'flex', flexDirection: 'column',
          position: 'sticky', top: 0, height: '100vh', overflow: 'hidden',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: collapsed ? '18px 14px' : '18px 18px', flexShrink: 0 }}>
          <svg width={22} height={22} viewBox="0 0 34 34" fill="none" style={{ flexShrink: 0 }}>
            <LogoPaths />
          </svg>
          {!collapsed && (
            <span style={{ fontSize: 13, fontWeight: 600, letterSpacing: 0.2, whiteSpace: 'nowrap' }}>COMMAND CENTER</span>
          )}
        </div>

        <nav style={{ flex: 1, padding: '8px 8px' }}>
          {items.map((n) => {
            const isActive = active(n);
            return (
              <Link key={n.id} href={n.href} style={{ textDecoration: 'none' }}>
                <motion.div
                  whileHover={isActive ? {} : { backgroundColor: C.hover }}
                  style={{
                    display: 'flex', alignItems: 'center', gap: 10,
                    padding: collapsed ? '9px 10px' : '8px 10px',
                    margin: '2px 0', borderRadius: 8,
                    background: isActive ? C.active : 'transparent',
                    color: isActive ? C.blue : C.sub,
                    fontSize: 13, fontWeight: 500,
                    justifyContent: collapsed ? 'center' : 'flex-start',
                    whiteSpace: 'nowrap',
                    transition: 'color 0.15s ease',
                  }}
                  title={collapsed ? n.label : undefined}
                >
                  <span style={{ fontSize: 13, width: 16, textAlign: 'center', flexShrink: 0 }}>{n.icon}</span>
                  {!collapsed && n.label}
                </motion.div>
              </Link>
            );
          })}
        </nav>

        <motion.button
          onClick={toggleSidebar}
          whileHover={{ backgroundColor: C.hover, color: C.text }}
          style={{
            margin: 8, padding: '7px 0', borderRadius: 8, flexShrink: 0,
            background: 'none', border: 'none', color: C.faint, cursor: 'pointer', fontSize: 12,
          }}
          title={collapsed ? 'Expand' : 'Collapse'}
        >
          {collapsed ? '»' : '«'}
        </motion.button>
      </motion.aside>

      {/* Main column */}
      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
        {/* Telemetry top bar */}
        <header
          style={{
            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
            padding: '0 24px', height: 52, flexShrink: 0,
            borderBottom: `1px solid ${C.borderSoft}`,
            position: 'sticky', top: 0, zIndex: 40,
            background: 'rgba(5,5,5,0.75)', backdropFilter: 'blur(12px)', WebkitBackdropFilter: 'blur(12px)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 12, color: C.sub }}>
              <span style={{ width: 6, height: 6, borderRadius: '50%', background: C.blue, animation: 'syncPulse 2s ease-in-out infinite' }} />
              LIVE SYNC
            </span>
            {daysToEvent != null && (
              <span style={{ fontSize: 12, color: C.orange, fontWeight: 600 }}>T−{daysToEvent}D</span>
            )}
            {budgetLabel && (
              <span style={{ fontSize: 12, color: C.sub }}>
                <span style={{ color: C.orange, fontWeight: 600 }}>{budgetLabel}</span> secured
              </span>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            {/* Bell icon with unread count badge */}
            <motion.button
              onClick={() => setNotifOpen(true)}
              whileHover={{ color: C.text }}
              style={{
                position: 'relative', background: 'none', border: 'none',
                color: unreadCount > 0 ? C.blue : C.faint,
                cursor: 'pointer', fontSize: 16, padding: 4, lineHeight: 1,
              }}
              title={`Notifications${unreadCount > 0 ? ` (${unreadCount} unread)` : ''}`}
            >
              🔔
              {unreadCount > 0 && (
                <span
                  style={{
                    position: 'absolute', top: 0, right: 0,
                    width: 14, height: 14, borderRadius: '50%',
                    background: C.blue, color: '#001929',
                    fontSize: 9, fontWeight: 700, fontFamily: FONT,
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    border: `1.5px solid ${C.bg}`,
                  }}
                >
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </motion.button>

            <motion.button
              onClick={() => window.dispatchEvent(new CustomEvent('app:command-palette:open'))}
              whileHover={{ borderColor: '#374151', color: C.text }}
              style={{
                display: 'flex', alignItems: 'center', gap: 8,
                background: 'rgba(255,255,255,0.02)', border: `1px solid ${C.border}`, borderRadius: 8,
                padding: '5px 10px', cursor: 'pointer', color: C.faint, fontFamily: FONT, fontSize: 12,
              }}
            >
              Search
              <span style={{ fontSize: 10, border: `1px solid ${C.border}`, borderRadius: 4, padding: '1px 5px', color: C.faint }}>
                ⌘K
              </span>
            </motion.button>

            <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
              <span
                style={{
                  width: 26, height: 26, borderRadius: '50%', flexShrink: 0,
                  background: C.blueDim, border: `1px solid ${C.border}`,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontSize: 10, fontWeight: 600, color: C.blue,
                }}
              >
                {initialsOf(user.fullName || user.email)}
              </span>
              <span>
                <span style={{ display: 'block', fontSize: 12, fontWeight: 500, lineHeight: 1.2 }}>
                  {user.fullName || user.email.split('@')[0]}
                </span>
                <span style={{ display: 'block', fontSize: 10, color: C.faint, letterSpacing: 0.4 }}>
                  {user.role.replace(/_/g, ' ')}
                </span>
              </span>
            </div>
            <motion.button
              onClick={logout}
              whileHover={{ color: C.orange }}
              title="Sign out"
              style={{ background: 'none', border: 'none', color: C.faint, cursor: 'pointer', fontSize: 13, padding: 4 }}
            >
              ⏻
            </motion.button>
          </div>
        </header>

        <main style={{ flex: 1, padding: '28px 24px', maxWidth: 1280, width: '100%', margin: '0 auto' }}>
          {blocked ? (
            <div style={{ padding: '64px 0', textAlign: 'center', color: C.sub, fontSize: 13 }}>
              Your role does not have access to this module.
            </div>
          ) : (
            children
          )}
        </main>
      </div>

      <CommandPalette />
      <Toasts />

      {/* Notification Inbox Drawer */}
      <Drawer
        open={notifOpen}
        title={`Notifications${unreadCount > 0 ? ` · ${unreadCount} unread` : ''}`}
        onClose={() => setNotifOpen(false)}
        width={400}
        footer={
          unreadCount > 0 ? (
            <button
              onClick={() => markAllRead.mutate()}
              style={{
                background: 'none', border: `1px solid ${C.border}`, borderRadius: 8,
                color: C.sub, fontFamily: FONT, fontSize: 12, padding: '6px 12px', cursor: 'pointer',
              }}
              onMouseEnter={(e) => { e.currentTarget.style.color = C.text; }}
              onMouseLeave={(e) => { e.currentTarget.style.color = C.sub; }}
            >
              Mark all as read
            </button>
          ) : null
        }
      >
        {notifList.length === 0 && (
          <div style={{ padding: '32px 0', textAlign: 'center', fontFamily: FONT, fontSize: 13, color: C.faint }}>
            No notifications yet.
          </div>
        )}
        {notifList.map((n) => (
          <div
            key={n.id}
            style={{
              padding: '12px 0',
              borderBottom: `1px solid ${C.borderSoft}`,
              borderLeft: n.status === 'UNREAD' ? `3px solid ${C.blue}` : '3px solid transparent',
              paddingLeft: 12,
              opacity: n.status === 'READ' ? 0.55 : 1,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
              <div>
                <div style={{ fontFamily: FONT, fontSize: 12.5, fontWeight: 600, color: C.text, marginBottom: 3 }}>
                  {n.title}
                </div>
                <div style={{ fontFamily: FONT, fontSize: 11.5, color: C.sub, lineHeight: 1.5 }}>{n.message}</div>
                <div style={{ fontFamily: FONT, fontSize: 10.5, color: C.faint, marginTop: 5 }}>
                  {new Date(n.createdAt).toLocaleString()}
                </div>
              </div>
              {n.status === 'UNREAD' && (
                <button
                  onClick={() => markRead.mutate({ id: n.id })}
                  style={{
                    background: 'none', border: 'none', color: C.faint, cursor: 'pointer',
                    fontFamily: FONT, fontSize: 10, padding: '2px 6px', borderRadius: 4, flexShrink: 0,
                    whiteSpace: 'nowrap',
                  }}
                  onMouseEnter={(e) => { e.currentTarget.style.color = C.blue; }}
                  onMouseLeave={(e) => { e.currentTarget.style.color = C.faint; }}
                >
                  Mark read
                </button>
              )}
            </div>
          </div>
        ))}
      </Drawer>
    </div>
  );
}
