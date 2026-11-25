'use client';

import { redirect } from 'next/navigation';

// Compliance moved into the Logistics hub. Kept as a redirect, not deleted,
// so old bookmarks and links still land somewhere real.
export default function CompliancePage() {
  redirect('/logistics?tab=compliance');
}
