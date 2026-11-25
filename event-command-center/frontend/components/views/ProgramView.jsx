'use client';

import { useState, useEffect } from 'react';
import { useSearchParams } from 'next/navigation';
import { motion } from 'framer-motion';
import { fadeUp } from '@/lib/theme';
import { useSessions, useSpeakers } from '@/lib/queries';
import { PageHeader } from '@/components/ui/primitives';
import Tabs from '@/components/ui/Tabs';
import SpeakersView from '@/components/views/SpeakersView';
import SessionsView from '@/components/views/SessionsView';

// Program hub: Speakers + Sessions. The PR/coordination/speakers squad's
// content pipeline — who's confirmed and what they're speaking about — lives
// on one page instead of two separate nav items.
const HUB_TABS = [
  { id: 'speakers', label: 'Speakers' },
  { id: 'sessions', label: 'Sessions' },
];

export default function ProgramView() {
  const speakers = useSpeakers();
  const sessions = useSessions();

  const searchParams = useSearchParams();
  const urlTab = searchParams.get('tab');
  const [tab, setTab] = useState(HUB_TABS.some((t) => t.id === urlTab) ? urlTab : 'speakers');

  // Re-sync when a Link changes ?tab= while this hub is already mounted
  // (App Router keeps the component alive across a same-page query change).
  useEffect(() => {
    if (urlTab && HUB_TABS.some((t) => t.id === urlTab)) setTab(urlTab);
  }, [urlTab]);

  const changeTab = (id) => {
    setTab(id);
    const url = new URL(window.location.href);
    url.searchParams.set('tab', id);
    window.history.replaceState({}, '', url);
  };

  return (
    <motion.div {...fadeUp}>
      <PageHeader title="Program" sub="Speakers & the schedule they fill — one pipeline" />

      <Tabs
        tabs={[
          { id: 'speakers', label: 'Speakers', count: speakers.data?.length ?? 0 },
          { id: 'sessions', label: 'Sessions', count: sessions.data?.sessions?.length ?? 0 },
        ]}
        value={tab}
        onChange={changeTab}
      />

      {tab === 'speakers' ? <SpeakersView embedded /> : <SessionsView embedded />}
    </motion.div>
  );
}
