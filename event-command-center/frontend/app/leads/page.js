'use client';

import { redirect } from 'next/navigation';

// Sponsor Leads moved into the Finance hub's Sponsorships > Pipeline tab.
// Kept as a redirect, not deleted, so old bookmarks and links still land
// somewhere real.
export default function LeadsPage() {
  redirect('/finance?tab=sponsorships');
}
