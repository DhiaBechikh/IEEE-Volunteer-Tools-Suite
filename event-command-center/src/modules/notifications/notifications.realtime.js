const { serviceClient } = require('../../config/supabase');

// Broadcasts a notification row over Supabase Realtime to whichever channel
// its recipient listens on: a private per-user channel for a targeted
// notification, or a shared per-role channel for a broadcast-style one
// (e.g. every LOGISTICS or MEDIA teammate). Frontend clients subscribe with:
//
//   supabase.channel(`role:LOGISTICS`)
//     .on('broadcast', { event: 'notification:new' }, ({ payload }) => ...)
//     .subscribe()
//
// This is deliberately called AFTER the DB transaction that inserted the
// notification row has committed (see speakers.service.js /
// sponsorships.service.js) — never from inside it — so a client is never
// notified about a row that a rollback later erased. It's also
// fire-and-forget: a Realtime outage must never fail the cascade or the
// HTTP response that triggered it. The notifications row in Postgres is
// always the source of truth; this is a low-latency nice-to-have on top.
async function emitNotification(notification) {
  if (!serviceClient || !notification) return;

  const channelName = notification.recipient_user_id
    ? `user:${notification.recipient_user_id}`
    : `role:${notification.recipient_role}`;

  const channel = serviceClient.channel(channelName);
  try {
    // subscribe() takes a status callback and returns immediately — it does
    // NOT resolve on join, so wrap it: sending before the join completes
    // silently drops the broadcast.
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('realtime subscribe timed out')), 5000);
      channel.subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          clearTimeout(timer);
          resolve();
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
          clearTimeout(timer);
          reject(new Error(`realtime subscribe failed: ${status}`));
        }
      });
    });
    await channel.send({
      type: 'broadcast',
      event: 'notification:new',
      payload: notification,
    });
  } catch (err) {
    console.error(`Realtime notification emit failed (${channelName}):`, err.message);
  } finally {
    await serviceClient.removeChannel(channel);
  }
}

module.exports = { emitNotification };
