// Firebase init wrapper. Pulls config from event-config.js (EVENT_CONFIG.firebase).
// Exposes window.FB = { app, auth, db, storage, ready }.

(function () {
  if (typeof EVENT_CONFIG === 'undefined' || !EVENT_CONFIG.firebase) {
    console.error('[firebase] EVENT_CONFIG.firebase missing — check event-config.js loaded first.');
    return;
  }

  const cfg = EVENT_CONFIG.firebase;
  if (!firebase.apps.length) firebase.initializeApp(cfg);

  const auth = firebase.auth();
  const db = firebase.database();
  const storage = firebase.storage ? firebase.storage() : null;

  // Persistence: keep user signed in across reloads.
  auth.setPersistence(firebase.auth.Auth.Persistence.LOCAL).catch((e) =>
    console.warn('[firebase] persistence error:', e.message)
  );

  window.FB = {
    app: firebase.app(),
    auth,
    db,
    storage,
    ready: true,
    // Resolves once Firebase has determined whether a user is signed in (or not).
    waitForAuth() {
      return new Promise((resolve) => {
        const unsub = auth.onAuthStateChanged((user) => {
          unsub();
          resolve(user);
        });
      });
    },
    // Read once at a path.
    async get(path) {
      const snap = await db.ref(path).once('value');
      return snap.val();
    },
    async set(path, value) {
      await db.ref(path).set(value);
    },
    async update(path, value) {
      await db.ref(path).update(value);
    },
    async push(path, value) {
      const ref = db.ref(path).push();
      await ref.set(value);
      return ref.key;
    },
    async remove(path) {
      await db.ref(path).remove();
    },
  };

  console.log('[firebase] initialized:', cfg.projectId);
})();
