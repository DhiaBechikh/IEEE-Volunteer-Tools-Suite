// App bootstrap: init dark mode, wait for auth, register routes, start router.

(async function () {
  Shared.initDarkMode();

  // Wait for Firebase to determine auth state.
  const user = await FB.waitForAuth();
  if (user) {
    try {
      await Auth.loadProfile(user);
    } catch (e) {
      console.warn('[app] failed to load profile:', e);
    }
  }

  // Listen for sign-out / sign-in elsewhere in the app.
  FB.auth.onAuthStateChanged(async (u) => {
    if (!u) {
      Auth.currentUser = null;
      Auth.currentProfile = null;
      renderTopBar();
      Router.navigate('/login');
    } else if (!Auth.currentUser || Auth.currentUser.uid !== u.uid) {
      await Auth.loadProfile(u);
      renderTopBar();
      Router._dispatch();
    }
  });

  // Mount.
  const mount = document.getElementById('app');
  Router.setMount(mount);

  // Routes.
  Router.register('/login', { render: Views.login });
  Router.register('/signup', { render: Views.signup });

  Router.register('/', {
    guard: Router.requireAuth(),
    render: Views.home,
  });

  Router.register('/admin/events/new', {
    guard: Router.requireAdmin(),
    render: Views.adminNewEvent,
  });

  Router.register('/event/:id', {
    guard: async (ctx) => {
      if (!ctx.user) return '/login';
      if (Auth.isAdmin()) return null;
      const role = await Auth.getEventRole(ctx.params.id);
      if (!role) {
        Shared.toast('You do not have access to this event', 'error');
        return '/';
      }
      ctx.eventRole = role;
      return null;
    },
    render: Views.eventDashboard,
  });

  // Top bar.
  renderTopBar();

  // Default redirect: '#/' → already handled by guard. Just start.
  if (!location.hash) location.hash = '#/';

  Router.start();
})();

function renderTopBar() {
  const bar = document.getElementById('topBar');
  if (!bar) return;

  if (!Auth.currentUser) {
    bar.innerHTML = '';
    bar.classList.add('hidden');
    return;
  }
  bar.classList.remove('hidden');

  const initials = (Auth.currentProfile?.displayName || Auth.currentProfile?.email || '?')
    .split(/\s+/)
    .map((s) => s[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  bar.innerHTML = `
    <a href="#/" class="topbar-brand">⚖️ Judging Platform</a>
    <div class="topbar-actions">
      <button id="darkModeBtn" class="topbar-btn" title="Toggle dark mode">🌓</button>
      <div class="topbar-user">
        <span class="avatar">${Shared.escape(initials)}</span>
        <span class="topbar-username">${Shared.escape(Auth.currentProfile?.displayName || Auth.currentProfile?.email || '')}</span>
        ${Auth.isAdmin() ? '<span class="badge badge-admin">ADMIN</span>' : ''}
      </div>
      <button id="signOutBtn" class="topbar-btn">Sign out</button>
    </div>
  `;

  document.getElementById('darkModeBtn').addEventListener('click', () => Shared.toggleDarkMode());
  document.getElementById('signOutBtn').addEventListener('click', async () => {
    await Auth.signOut();
    Shared.toast('Signed out', 'info');
  });
}
