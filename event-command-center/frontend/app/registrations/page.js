'use client';

import { redirect } from 'next/navigation';

// Registrations lives inside the Logistics hub as a tab.
export default function RegistrationsPage() {
  redirect('/logistics?tab=registrations');
}
