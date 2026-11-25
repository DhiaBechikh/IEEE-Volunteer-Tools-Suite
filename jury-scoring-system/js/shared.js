// Shared utilities: toasts, modals, escaping, route params, dark mode.

(function () {
  const Shared = {
    // ---------- DOM helpers ----------
    $(sel, root = document) {
      return root.querySelector(sel);
    },
    $$(sel, root = document) {
      return Array.from(root.querySelectorAll(sel));
    },
    el(tag, attrs = {}, children = []) {
      const node = document.createElement(tag);
      for (const [k, v] of Object.entries(attrs)) {
        if (k === 'class') node.className = v;
        else if (k === 'style' && typeof v === 'object') Object.assign(node.style, v);
        else if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2).toLowerCase(), v);
        else if (k === 'html') node.innerHTML = v;
        else if (v != null) node.setAttribute(k, v);
      }
      for (const c of [].concat(children)) {
        if (c == null) continue;
        node.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
      }
      return node;
    },
    escape(s) {
      if (s == null) return '';
      return String(s)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    },

    // ---------- Toast ----------
    toast(message, type = 'info', duration = 3500) {
      let host = document.getElementById('toastHost');
      if (!host) {
        host = document.createElement('div');
        host.id = 'toastHost';
        document.body.appendChild(host);
      }
      const t = this.el('div', { class: `toast toast-${type}`, role: 'status' }, message);
      host.appendChild(t);
      requestAnimationFrame(() => t.classList.add('show'));
      setTimeout(() => {
        t.classList.remove('show');
        setTimeout(() => t.remove(), 300);
      }, duration);
    },

    // ---------- Modal ----------
    confirm(message, { okText = 'Confirm', cancelText = 'Cancel', danger = false } = {}) {
      return new Promise((resolve) => {
        const overlay = this.el('div', { class: 'modal-overlay' });
        const card = this.el('div', { class: 'modal-card' }, [
          this.el('p', { class: 'modal-msg' }, message),
          this.el('div', { class: 'modal-actions' }, [
            this.el(
              'button',
              {
                class: 'btn btn-secondary',
                onClick: () => {
                  overlay.remove();
                  resolve(false);
                },
              },
              cancelText
            ),
            this.el(
              'button',
              {
                class: danger ? 'btn btn-danger' : 'btn btn-primary',
                onClick: () => {
                  overlay.remove();
                  resolve(true);
                },
              },
              okText
            ),
          ]),
        ]);
        overlay.appendChild(card);
        document.body.appendChild(overlay);
      });
    },

    // ---------- Dark mode ----------
    initDarkMode() {
      const stored = localStorage.getItem('darkMode');
      const prefersDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches;
      const enabled = stored === 'true' || (stored === null && prefersDark);
      document.documentElement.classList.toggle('dark', enabled);
    },
    toggleDarkMode() {
      const next = !document.documentElement.classList.contains('dark');
      document.documentElement.classList.toggle('dark', next);
      localStorage.setItem('darkMode', String(next));
    },

    // ---------- Time ----------
    formatDate(ts) {
      if (!ts) return '';
      const d = new Date(ts);
      return d.toLocaleString();
    },

    // ---------- Slugify ----------
    slugify(s) {
      return String(s || '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 60);
    },
  };

  window.Shared = Shared;
})();
