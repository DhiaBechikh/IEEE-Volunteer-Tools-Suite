'use client';

import { redirect } from 'next/navigation';

// Procurement moved into the Finance hub as two tabs (Quotes/Vendors). Kept
// as a redirect, not deleted, so old bookmarks and links still land
// somewhere real.
export default function ProcurementPage() {
  redirect('/finance?tab=quotes');
}
