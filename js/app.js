// app.js — hash router, bottom nav, and app bootstrap.

const App = {
  container: null,

  navigate(path, params = {}) {
    const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== '' && v != null)).toString();
    location.hash = qs ? `${path}?${qs}` : path;
  },

  parseHash() {
    let hash = location.hash.slice(1) || '/';
    const [path, queryStr] = hash.split('?');
    const params = Object.fromEntries(new URLSearchParams(queryStr || ''));
    return { path: path || '/', params };
  },

  async route() {
    const { path, params } = this.parseHash();
    const segments = path.split('/').filter(Boolean); // e.g. ['items', ':id', 'edit']
    this.container.scrollTop = 0;
    this.setActiveNav(segments[0] || '');

    try {
      if (segments.length === 0) {
        return Views.home.page(this.container);
      }

      if (segments[0] === 'items') {
        if (segments.length === 1) return Views.items.list(this.container, params);
        if (segments[1] === 'new') return Views.items.form(this.container, null, params);
        if (segments[2] === 'edit') return Views.items.form(this.container, segments[1]);
        return Views.items.detail(this.container, segments[1]);
      }

      if (segments[0] === 'locations') {
        if (segments.length === 1) return Views.locations.list(this.container, params);
        if (segments[1] === 'new') return Views.locations.form(this.container, null);
        if (segments[2] === 'edit') return Views.locations.form(this.container, segments[1]);
        return Views.locations.detail(this.container, segments[1]);
      }

      if (segments[0] === 'putaway') return Views.workflow.putaway(this.container, params);
      if (segments[0] === 'pick') return Views.workflow.pick(this.container);
      if (segments[0] === 'reports') return Views.reports.page(this.container);
      if (segments[0] === 'settings') return Views.settings.page(this.container);

      this.container.innerHTML = `<div class="empty-state">Page not found. <a href="#/">Go home</a></div>`;
    } catch (err) {
      console.error(err);
      this.container.innerHTML = `<div class="empty-state">Something went wrong loading this page.<br><span class="mono">${UI.escapeHtml(err.message)}</span></div>`;
    }
  },

  setActiveNav(section) {
    document.querySelectorAll('.nav-item').forEach((el) => {
      el.classList.toggle('active', el.dataset.section === section || (section === '' && el.dataset.section === 'home'));
    });
  },

  async registerServiceWorker() {
    if ('serviceWorker' in navigator) {
      try {
        await navigator.serviceWorker.register('sw.js');
      } catch (err) {
        console.warn('Service worker registration failed', err);
      }
    }
  },

  init() {
    this.container = document.getElementById('app');
    window.addEventListener('hashchange', () => this.route());
    this.route();
    this.registerServiceWorker();
  },
};

document.addEventListener('DOMContentLoaded', () => App.init());
