// Audit log helper: write a record for any state-changing action.
// Call: Audit.log(eventId, 'team.create', { teamId, name }, { before, after })

(function () {
  const Audit = {
    async log(eventId, action, target = {}, diff = {}) {
      if (!Auth.currentUser) return;
      const entry = {
        actorUid: Auth.currentUser.uid,
        actorEmail: Auth.currentProfile?.email || null,
        actorName: Auth.currentProfile?.displayName || null,
        action, // e.g. 'team.create', 'score.update', 'event.phase.change'
        target, // identifying info, e.g. { teamId: 't_123' }
        before: diff.before ?? null,
        after: diff.after ?? null,
        timestamp: firebase.database.ServerValue.TIMESTAMP,
      };
      const path = eventId ? `events/${eventId}/audit` : 'audit';
      try {
        await FB.push(path, entry);
      } catch (e) {
        console.warn('[audit] write failed:', e.message);
      }
    },

    async list(eventId, limit = 200) {
      const snap = await FB.db
        .ref(`events/${eventId}/audit`)
        .orderByChild('timestamp')
        .limitToLast(limit)
        .once('value');
      const out = [];
      snap.forEach((c) => out.push({ id: c.key, ...c.val() }));
      return out.reverse();
    },
  };

  window.Audit = Audit;
})();
