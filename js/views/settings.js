import { h, add, icon, field, toast, busy } from '../ui.js';
import { getConnection, setConnection, clearConnection, validateUrl, call } from '../api.js';
import { getSettings, saveSettings, clearCache, refresh } from '../store.js';
import { APP_VERSION } from '../version.js';

/* ───────────── Setup (first run, or "Change connection") ───────────── */

export function renderSetup(root) {
  const conn = getConnection();
  const url = h('input', { type: 'url', value: conn?.url || '', inputmode: 'url', autocomplete: 'off',
    placeholder: 'https://script.google.com/macros/s/…/exec', required: true });
  const token = h('input', { type: 'password', value: conn?.token || '', autocomplete: 'off', required: true });
  const show = h('input', { type: 'checkbox', id: 'showtok', onchange: () => { token.type = show.checked ? 'text' : 'password'; } });
  const result = h('div', { role: 'status', 'aria-live': 'polite' });
  const btn = h('button', { type: 'submit', class: 'btn primary' }, 'Test and save');

  add(root, 
    h('div', { class: 'brand-hero' },
      h('img', { src: 'icons/icon-192.png', alt: '', width: 72, height: 72 }),
      h('h1', { class: 'page-title' }, 'Humkalaam'),
      h('p', { class: 'muted' }, 'Connect the app to your Google Sheet. You only do this once on this phone.')),
    h('form', { class: 'card', onsubmit: async (e) => {
      e.preventDefault();
      result.replaceChildren();
      const err = validateUrl(url.value);
      if (err) { result.append(h('p', { class: 'warning' }, icon('alert', 18), err)); return; }
      if (token.value.trim().length < 20) {
        result.append(h('p', { class: 'warning' }, icon('alert', 18), 'The token looks too short. Copy it again from the Sheet.'));
        return;
      }
      try {
        const res = await busy(btn, () => call('ping', {}, { url: url.value.trim(), token: token.value.trim() }));
        setConnection(url.value, token.value);
        result.append(h('p', { class: 'ok-text' }, 'Connected (script version ' + res.version + ').'));
        toast('Connected', 'ok');
        refresh().catch(() => {});
        setTimeout(() => { location.hash = '#/dashboard'; }, 600);
      } catch (e2) {
        result.append(h('p', { class: 'warning' }, icon('alert', 18), 'Connection failed: ' + e2.message));
      }
    } },
      field('Apps Script web app URL', url, 'Apps Script → Deploy → Manage deployments → Web app URL.'),
      field('API token', token, 'Google Sheet → Humkalaam menu → Show API token.'),
      h('label', { class: 'check', for: 'showtok' }, show, 'Show token'),
      btn, result),
    h('p', { class: 'muted small center' }, 'The URL and token are stored only on this phone.'));
}

/* ───────────── Settings ───────────── */

export function renderSettings(root) {
  const s = getSettings();
  const conn = getConnection();
  const studio = h('input', { type: 'text', value: s.studio, maxlength: 100 });
  const loc = h('textarea', { rows: 3, maxlength: 400 }, s.studioLocation);
  const community = h('input', { type: 'url', value: s.communityLink, placeholder: 'https://chat.whatsapp.com/…' });
  const cc = h('input', { type: 'text', value: s.countryCode, inputmode: 'numeric', pattern: '[0-9]{1,3}', maxlength: 3 });

  add(root, 
    h('h1', { class: 'page-title' }, 'Settings'),
    h('form', { class: 'card', onsubmit: (e) => {
      e.preventDefault();
      if (!/^\d{1,3}$/.test(cc.value)) { toast('Country code must be 1–3 digits.', 'error'); return; }
      saveSettings({ studio: studio.value.trim(), studioLocation: loc.value.trim(),
        communityLink: community.value.trim(), countryCode: cc.value });
      toast('Settings saved', 'ok');
    } },
      h('h2', { class: 'section-title' }, 'Message details'),
      field('Studio name {{studio}}', studio),
      field('Studio address or map link {{studio_location}}', loc),
      field('WhatsApp Community link {{community_link}}', community),
      field('Default country code', cc, 'Added in front of 10-digit numbers. India is 91.'),
      h('button', { type: 'submit', class: 'btn primary' }, 'Save')),

    h('section', { class: 'card' },
      h('h2', { class: 'section-title' }, 'Connection'),
      h('p', { class: 'muted small' }, conn ? 'Connected to …' + conn.url.slice(-18) : 'Not connected'),
      h('a', { class: 'btn', href: '#/setup' }, 'Change connection'),
      h('button', { type: 'button', class: 'btn ghost', onclick: () => {
        if (!confirm('Remove the URL, token and cached data from this phone?')) return;
        clearConnection(); clearCache(); location.hash = '#/setup';
      } }, 'Disconnect this phone')),

    h('section', { class: 'card' },
      h('h2', { class: 'section-title' }, 'App'),
      h('p', { class: 'muted small' }, 'Version ' + APP_VERSION),
      h('button', { type: 'button', class: 'btn', onclick: async (e) => {
        const reg = await navigator.serviceWorker?.getRegistration();
        if (!reg) { toast('Updates work once the app is installed from the website.', 'info'); return; }
        await busy(e.currentTarget, () => reg.update());
        toast(reg.waiting || reg.installing ? 'Update found. Tap Reload on the banner.' : 'You have the latest version.', 'info');
      } }, 'Check for update'),
      h('button', { type: 'button', class: 'btn ghost', onclick: () => {
        if (!confirm('Clear the offline copy of artist data on this phone? It reloads next time you are online.')) return;
        clearCache(); toast('Offline data cleared', 'ok');
      } }, 'Clear offline data')));
}

