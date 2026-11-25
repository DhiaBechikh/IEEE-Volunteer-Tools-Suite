'use client';

import { redirect } from 'next/navigation';

// Venues moved into the Logistics hub. Kept as a redirect, not deleted, so
// old bookmarks and links still land somewhere real.
export default function VenuesPage() {
  redirect('/logistics?tab=venues');
}
