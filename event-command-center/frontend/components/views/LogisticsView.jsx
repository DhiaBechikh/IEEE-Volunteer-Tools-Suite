'use client';

import { useState, useEffect } from 'react';
import { useSearchParams } from 'next/navigation';
import { motion } from 'framer-motion';
import { fadeUp } from '@/lib/theme';
import { useVenues, useRegistrations, useHackathonTeams, useComplianceDeadlines } from '@/lib/queries';
import { useAuthStore } from '@/stores/authStore';
import { canNav } from '@/lib/rbac';
import { PageHeader } from '@/components/ui/primitives';
import Tabs from '@/components/ui/Tabs';
import VenuesView from '@/components/views/VenuesView';
import RegistrationsView from '@/components/views/RegistrationsView';
import HackathonTeamsView from '@/components/views/HackathonTeamsView';
import ComplianceView from '@/components/views/ComplianceView';

// Logistics hub: everything the venue/logistics squad owns — the physical
// rooms, who's shown up to fill them, the hackathon teams inside that
// headcount, and the external deadlines (contracts, permits, insurance)
// that gate whether any of it can happen at all.
const ALL_TABS = [
  { id: 'venues', label: 'Venues', navId: 'venues' },
  { id: 'registrations', label: 'Registrations', navId: 'registrations' },
  { id: 'teams', label: 'Hackathon Teams', navId: 'registrations' },
  { id: 'compliance', label: 'Compliance', navId: 'compliance' },
];

export default function LogisticsView() {
  const role = useAuthStore((s) => s.user?.role);
  const capabilities = useAuthStore((s) => s.capabilities);

  const venues = useVenues();
  const registrations = useRegistrations();
  const teams = useHackathonTeams();
  const compliance = useComplianceDeadlines();

  // Compliance is the most sensitive of the four (PROGRAM_MANAGER + SUPER_ADMIN
  // only) — a LOGISTICS user reaches this hub but must not see that tab.
  const tabs = ALL_TABS.filter((t) => canNav(role, t.navId, capabilities));

  const searchParams = useSearchParams();
  const urlTab = searchParams.get('tab');
  const [tab, setTab] = useState(tabs.some((t) => t.id === urlTab) ? urlTab : tabs[0]?.id);

  // Re-sync when a Link changes ?tab= while this hub is already mounted
  // (App Router keeps the component alive across a same-page query change).
  useEffect(() => {
    if (urlTab && tabs.some((t) => t.id === urlTab)) setTab(urlTab);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urlTab]);

  const changeTab = (id) => {
    setTab(id);
    const url = new URL(window.location.href);
    url.searchParams.set('tab', id);
    window.history.replaceState({}, '', url);
  };

  const active = tabs.some((t) => t.id === tab) ? tab : tabs[0]?.id;

  return (
    <motion.div {...fadeUp}>
      <PageHeader title="Logistics" sub="Venues, registration & the compliance clock that gates the venue" />

      <Tabs
        tabs={tabs.map((t) => ({
          ...t,
          count: t.id === 'venues' ? venues.data?.length ?? 0
            : t.id === 'registrations' ? registrations.data?.length ?? 0
            : t.id === 'teams' ? teams.data?.length ?? 0
            : t.id === 'compliance' ? compliance.data?.length ?? 0
            : undefined,
        }))}
        value={active}
        onChange={changeTab}
      />

      {active === 'venues' ? <VenuesView embedded />
        : active === 'registrations' ? <RegistrationsView embedded />
        : active === 'teams' ? <HackathonTeamsView embedded />
        : active === 'compliance' ? <ComplianceView embedded />
        : null}
    </motion.div>
  );
}
