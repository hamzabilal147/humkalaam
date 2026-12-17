import { h, icon, toast } from './ui.js';
import { getConnection } from './api.js';
import { state, subscribe, loadCached, refresh } from './store.js';
import { shortDateTime } from './logic.js';
import { renderDashboard } from './views/dashboard.js';
import { renderArtists } from './views/artists.js';
import { renderDetail } from './views/detail.js';
import { renderCompose, renderLog, maybeOfferLog } from './views/compose.js';
import { renderTemplates, renderTemplateEdit } from './views/templates.js';
import { renderSetup, renderSettings } from './views/settings.js';

const view = document.getElementById('view');
const banner = document.getElementById('banner');
const refreshBtn = document.getElementById('refresh');

// Screens that are re-drawn when data changes (forms are not, so typing is never lost).
const LIVE = new Set(['dashboard', 'artists', 'templates']);
let current = '';

function parseHash() {
  const raw = location.hash.replace(/^#\/?/, '') || 'dashboard';
  const [path, query = ''] = raw.split('?');
  const parts = path.split('/').map(decodeURIComponent);
  return { name: parts[0], arg: parts[1], params: new URLSearchParams(query) };
}

function route() {
  const { name, arg, params } = parseHash();
  if (!getConnection() && name !== 'setup') { location.replace('#/setup'); return; }
  current = name;
  const keepScroll = view.dataset.screen === name + (arg || '') ? window.scrollY : 0;
  view.dataset.screen = name + (arg || '');
  view.replaceChildren();
  switch (name) {
    case 'dashboard': renderDashboard(view); break;
    case 'artists': renderArtists(view, params); break;
    case 'artist': renderDetail(view, arg); break;
    case 'compose': renderCompose(view, arg); break;
    case 'log': renderLog(view, arg, params); break;
    case 'templates': renderTemplates(view); break;
    case 'template': renderTemplateEdit(view, arg); break;
    case 'settings': renderSettings(view); break;
    case 'setup': renderSetup(view); break;
    default: renderDashboard(view);
  }
  if (!state.raw && name !== 'setup' && name !== 'settings') {
    view.prepend(h('p', { class: 'empty' }, state.loading ? 'Loading artists…' :
      'No data yet. Connect to the internet and tap refresh.'));
  }
  // Highlight the bottom-nav tab.
  const tab = { artist: 'artists', compose: 'artists', log: 'artists', template: 'templates', setup: 'settings' }[name] || name;
  document.querySelectorAll('.bottom-nav a').forEach(a => {
    if (a.dataset.tab === tab) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
  document.body.classList.toggle('no-nav', name === 'setup' && !getConnection());
  window.scrollTo(0, keepScroll);
}

function drawBanner() {
  const parts = [];
  if (!navigator.onLine) parts.push(h('span', { class: 'banner-row' }, icon('offline', 16), 'Offline · viewing saved data. Changes need a connection.'));
  if (state.error && navigator.onLine) parts.push(h('span', { class: 'banner-row' }, icon('alert', 16), 'Could not refresh: ' + state.error));
  if (state.loadedAt && (!navigator.onLine || state.error)) parts.push(h('span', { class: 'muted' }, 'Last updated ' + shortDateTime(state.loadedAt)));
  banner.replaceChildren(...parts);
  banner.hidden = !parts.length;
  refreshBtn.classList.toggle('spinning', state.loading);
  refreshBtn.disabled = state.loading;
}

subscribe(() => {
  drawBanner();
  const typing = view.contains(document.activeElement) && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);
  if (LIVE.has(current) && !typing) route();
});

refreshBtn.addEventListener('click', () => {
  refresh().then(() => toast('Up to date', 'ok', 1800)).catch(err => toast(err.message, 'error', 6000));
});

window.addEventListener('hashchange', route);
window.addEventListener('online', () => { drawBanner(); refresh().catch(() => {}); });
window.addEventListener('offline', drawBanner);

let lastRefresh = 0;
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  maybeOfferLog();
  // Reload data when returning to the app after a few minutes away.
  if (getConnection() && Date.now() - lastRefresh > 5 * 60 * 1000) {
    lastRefresh = Date.now();
    refresh().catch(() => {});
  }
});

// Pull-to-refresh: drag down from the top of the page.
(() => {
  let startY = null;
  const hint = document.getElementById('ptr');
  window.addEventListener('touchstart', e => { startY = window.scrollY === 0 ? e.touches[0].clientY : null; }, { passive: true });
  window.addEventListener('touchmove', e => {
    if (startY == null) return;
    const dy = e.touches[0].clientY - startY;
    hint.classList.toggle('show', dy > 30);
    hint.classList.toggle('ready', dy > 90);
  }, { passive: true });
  window.addEventListener('touchend', () => {
    if (startY != null && hint.classList.contains('ready') && getConnection()) refreshBtn.click();
    hint.className = 'ptr';
    startY = null;
  });
})();

// Service worker: offline app shell + update notice.
if ('serviceWorker' in navigator) {
  window.addEventListener('load', async () => {
    try {
      const reg = await navigator.serviceWorker.register('sw.js');
      const offerUpdate = (worker) => {
        const bar = document.getElementById('update');
        bar.hidden = false;
        bar.querySelector('button').onclick = () => worker.postMessage('skipWaiting');
      };
      if (reg.waiting && navigator.serviceWorker.controller) offerUpdate(reg.waiting);
      reg.addEventListener('updatefound', () => {
        const w = reg.installing;
        w?.addEventListener('statechange', () => {
          if (w.state === 'installed' && navigator.serviceWorker.controller) offerUpdate(w);
        });
      });
      let reloaded = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (!reloaded) { reloaded = true; location.reload(); }
      });
    } catch (err) {
      console.error('Service worker registration failed:', err.message);
    }
  });
}

// Start: show saved data at once, then load fresh data.
loadCached();
drawBanner();
route();
if (getConnection()) {
  lastRefresh = Date.now();
  refresh().catch(() => {});
}
maybeOfferLog();
