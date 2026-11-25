// Hash-based SPA router with role guards.
// Routes are registered with: Router.register(pattern, { guard, render })
// Pattern syntax: '/event/:id/score' — :name params extracted into ctx.params.
// Default route: '#/' redirects based on auth + role.

(function () {
  const routes = [];
  let mountEl = null;
  let currentCleanup = null;

  function compile(pattern) {
    const keys = [];
    const re = new RegExp(
      '^' +
        pattern
          .replace(/\/$/, '')
          .replace(/:([\w]+)/g, (_, k) => {
            keys.push(k);
            return '([^/]+)';
          })
          .replace(/\//g, '\\/') +
        '\\/?$'
    );
    return { re, keys };
  }

  const Router = {
    register(pattern, { guard, render }) {
      routes.push({ pattern, ...compile(pattern), guard, render });
    },

    setMount(el) {
      mountEl = el;
    },

    navigate(hash) {
      if (!hash.startsWith('#')) hash = '#' + hash;
      if (location.hash === hash) {
        this._dispatch();
      } else {
        location.hash = hash;
      }
    },

    async _dispatch() {
      const hash = location.hash.replace(/^#/, '') || '/';
      const path = hash.split('?')[0];
      const queryStr = hash.split('?')[1] || '';
      const query = Object.fromEntries(new URLSearchParams(queryStr));

      // Find matching route.
      let matched = null;
      let params = {};
      for (const r of routes) {
        const m = path.match(r.re);
        if (m) {
          matched = r;
          params = Object.fromEntries(r.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])]));
          break;
        }
      }

      if (!matched) {
        this._render404();
        return;
      }

      const ctx = { path, params, query, user: Auth.currentUser, profile: Auth.currentProfile };

      // Guard.
      if (matched.guard) {
        const guardResult = await matched.guard(ctx);
        if (guardResult === false) return; // guard handled redirect itself
        if (typeof guardResult === 'string') {
          this.navigate(guardResult);
          return;
        }
      }

      // Cleanup previous view.
      if (currentCleanup) {
        try {
          currentCleanup();
        } catch (e) {
          console.warn('[router] cleanup error:', e);
        }
        currentCleanup = null;
      }

      // Render.
      if (mountEl) mountEl.innerHTML = '';
      try {
        const result = await matched.render(ctx, mountEl);
        if (typeof result === 'function') currentCleanup = result;
      } catch (e) {
        console.error('[router] render error:', e);
        if (mountEl) {
          mountEl.innerHTML = `<div class="error-box">Failed to load page: ${Shared.escape(e.message)}</div>`;
        }
      }
    },

    _render404() {
      if (!mountEl) return;
      mountEl.innerHTML = `
        <div class="empty-view">
          <h2>Page not found</h2>
          <p>That route doesn't exist.</p>
          <a href="#/" class="btn btn-primary">Go home</a>
        </div>
      `;
    },

    start() {
      window.addEventListener('hashchange', () => this._dispatch());
      this._dispatch();
    },
  };

  // Common guards.
  Router.requireAuth = function (redirectTo = '/login') {
    return (ctx) => (ctx.user ? null : redirectTo);
  };
  Router.requireAdmin = function (redirectTo = '/') {
    return (ctx) => {
      if (!ctx.user) return '/login';
      if (Auth.isAdmin()) return null;
      Shared.toast('Admin access required', 'error');
      return redirectTo;
    };
  };
  Router.requireEventRole = function (allowed = ['oc', 'judge', 'applicant']) {
    return async (ctx) => {
      if (!ctx.user) return '/login';
      if (Auth.isAdmin()) return null;
      const role = await Auth.getEventRole(ctx.params.id);
      if (!role || !allowed.includes(role.role)) {
        Shared.toast('You do not have access to this event', 'error');
        return '/';
      }
      ctx.eventRole = role;
      return null;
    };
  };

  window.Router = Router;
})();
