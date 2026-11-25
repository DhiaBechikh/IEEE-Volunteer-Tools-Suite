// Authentication + role helpers.
// Global roles: 'admin' | 'user'. Per-event roles: 'oc' | 'judge' | 'applicant'.
// First registered user auto-promotes to global admin.

(function () {
  const Auth = {
    currentUser: null,
    currentProfile: null, // /users/{uid} record

    async signUp(email, password, displayName) {
      const cred = await FB.auth.createUserWithEmailAndPassword(email, password);
      if (displayName) {
        await cred.user.updateProfile({ displayName });
      }
      await this._ensureProfile(cred.user, displayName);
      return cred.user;
    },

    async signIn(email, password) {
      const cred = await FB.auth.signInWithEmailAndPassword(email, password);
      await this._ensureProfile(cred.user);
      return cred.user;
    },

    async signInWithGoogle() {
      const provider = new firebase.auth.GoogleAuthProvider();
      const cred = await FB.auth.signInWithPopup(provider);
      await this._ensureProfile(cred.user);
      return cred.user;
    },

    async sendPasswordReset(email) {
      await FB.auth.sendPasswordResetEmail(email);
    },

    async signOut() {
      await FB.auth.signOut();
      this.currentUser = null;
      this.currentProfile = null;
    },

    // Ensures /users/{uid} exists. First-ever user becomes admin.
    async _ensureProfile(user, displayName) {
      const path = `users/${user.uid}`;
      let profile = await FB.get(path);
      if (!profile) {
        // Bootstrap: if no users in DB, this one becomes admin.
        const allUsers = await FB.get('users');
        const isFirst = !allUsers || Object.keys(allUsers).length === 0;
        profile = {
          uid: user.uid,
          email: user.email,
          displayName: displayName || user.displayName || user.email.split('@')[0],
          photoURL: user.photoURL || null,
          globalRole: isFirst ? 'admin' : 'user',
          createdAt: firebase.database.ServerValue.TIMESTAMP,
        };
        await FB.set(path, profile);
        if (isFirst) {
          console.log('[auth] First user — auto-promoted to admin:', user.email);
        }
      }
      this.currentUser = user;
      this.currentProfile = profile;
      return profile;
    },

    // Loads profile for a uid (used after auth restore on page load).
    async loadProfile(user) {
      const profile = await FB.get(`users/${user.uid}`);
      this.currentUser = user;
      this.currentProfile = profile;
      return profile;
    },

    isAdmin() {
      return this.currentProfile?.globalRole === 'admin';
    },

    // Returns role object for a given event: { role, permissions } or null if not assigned.
    async getEventRole(eventId) {
      if (!this.currentUser) return null;
      return await FB.get(`events/${eventId}/roles/${this.currentUser.uid}`);
    },

    // Lists all events the current user has access to (admin sees all).
    async listMyEvents() {
      const events = (await FB.get('events')) || {};
      if (this.isAdmin()) {
        return Object.entries(events).map(([id, e]) => ({ id, ...e, _myRole: 'admin' }));
      }
      const uid = this.currentUser.uid;
      const out = [];
      for (const [id, ev] of Object.entries(events)) {
        const role = ev.roles?.[uid];
        if (role) out.push({ id, ...ev, _myRole: role.role, _myPermissions: role.permissions || {} });
      }
      return out;
    },
  };

  window.Auth = Auth;
})();
