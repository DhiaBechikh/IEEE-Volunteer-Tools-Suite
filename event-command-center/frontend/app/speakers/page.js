'use client';

import { redirect } from 'next/navigation';

// Speakers moved into the Program hub. Kept as a redirect, not deleted, so
// old bookmarks and links still land somewhere real.
export default function SpeakersPage() {
  redirect('/program?tab=speakers');
}
