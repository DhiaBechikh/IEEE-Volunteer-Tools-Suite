'use client';

import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/stores/authStore';
import { useUiStore } from '@/stores/uiStore';

// Backend cascades broadcast on role:<ROLE> / user:<id>. A received event
// raises a toast and re-syncs the affected queries instantly.
export default function RealtimeListener() {
  const user = useAuthStore((s) => s.user);
  const pushToast = useUiStore((s) => s.pushToast);
  const qc = useQueryClient();

  useEffect(() => {
    if (!supabase || !user?.role) return undefined;

    const onNotification = ({ payload }) => {
      pushToast({
        title: payload?.title || 'NOTIFICATION',
        message: payload?.message || '',
        kind: 'realtime',
      });
      ['tasks', 'sessions', 'speakers', 'sponsorships'].forEach((key) =>
        qc.invalidateQueries({ queryKey: [key] })
      );
    };

    const roleChannel = supabase
      .channel(`role:${user.role}`)
      .on('broadcast', { event: 'notification:new' }, onNotification)
      .subscribe();
    const userChannel = supabase
      .channel(`user:${user.id}`)
      .on('broadcast', { event: 'notification:new' }, onNotification)
      .subscribe();

    return () => {
      supabase.removeChannel(roleChannel);
      supabase.removeChannel(userChannel);
    };
  }, [user?.role, user?.id, pushToast, qc]);

  return null;
}
