// App state + the offline copy of the last loaded data (kept in localStorage on this phone).
import { call } from './api.js';
import { prepareArtist } from './logic.js';

const DATA_KEY = 'hk.data';
const SETTINGS_KEY = 'hk.settings';
const PENDING_KEY = 'hk.pendingLog';

const DEFAULT_SETTINGS = {
  countryCode: '91',
  studio: 'Unmute Studio, Chandigarh/Mohali',
  studioLocation: '',
  communityLink: ''
};

export const state = {
  raw: null,          // last API response (getAll)
  artists: [],        // prepared artists
  byId: new Map(),
  log: [],
  templates: [],
  loadedAt: '',       // when the data was last fetched from the server
  loading: false,
  error: ''
};

const listeners = new Set();
export function subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); }
function emit() { listeners.forEach(fn => fn()); }

function apply(raw, loadedAt) {
  state.raw = raw;
  state.loadedAt = loadedAt;
  state.artists = (raw.artists || []).map(prepareArtist);
  state.byId = new Map(state.artists.map(a => [a.id, a]));
  state.log = (raw.log || []).slice().sort((a, b) => (b.timestamp || '').localeCompare(a.timestamp || ''));
  state.templates = raw.templates || [];
}

export function loadCached() {
  try {
    const c = JSON.parse(localStorage.getItem(DATA_KEY));
    if (c && c.raw) { apply(c.raw, c.loadedAt); return true; }
  } catch { /* corrupt cache: ignore */ }
  return false;
}

function saveCache() {
  try {
    localStorage.setItem(DATA_KEY, JSON.stringify({ raw: state.raw, loadedAt: state.loadedAt }));
  } catch { /* storage full: app still works online */ }
}

export function clearCache() {
  localStorage.removeItem(DATA_KEY);
  state.raw = null; state.artists = []; state.byId = new Map(); state.log = []; state.templates = [];
  state.loadedAt = '';
  emit();
}

let inflight = null;
export function refresh() {
  if (inflight) return inflight;
  state.loading = true; state.error = ''; emit();
  inflight = call('getAll').then(raw => {
    apply(raw, new Date().toISOString());
    saveCache();
  }).catch(err => {
    state.error = err.message;
    throw err;
  }).finally(() => {
    state.loading = false; inflight = null; emit();
  });
  return inflight;
}

/** Patch local data after a successful write, so the screen updates without a full reload. */
function patchTracking(artistId, tracking) {
  const ra = state.raw.artists.find(a => a.id === artistId);
  if (ra) ra.tracking = tracking;
  apply(state.raw, state.loadedAt);
  saveCache();
  emit();
}

export async function updateTracking(artistId, fields) {
  const res = await call('updateTracking', { artistId, ...fields });
  patchTracking(artistId, res.tracking);
  return res;
}

export async function logContact(artistId, fields) {
  const res = await call('logContact', { artistId, ...fields });
  state.raw.log = [...(state.raw.log || []), res.entry];
  patchTracking(artistId, res.tracking);
  return res;
}

export async function saveTemplate(t) {
  const res = await call('saveTemplate', t);
  const list = state.raw.templates || [];
  const i = list.findIndex(x => x.key === t.key);
  if (i >= 0) list[i] = res.template; else list.push(res.template);
  state.raw.templates = list;
  apply(state.raw, state.loadedAt); saveCache(); emit();
  return res;
}

export async function deleteTemplate(key) {
  await call('deleteTemplate', { key });
  state.raw.templates = (state.raw.templates || []).filter(t => t.key !== key);
  apply(state.raw, state.loadedAt); saveCache(); emit();
}

export function logFor(artistId) {
  return state.log.filter(e => e.artistId === artistId);
}

/* Settings (studio name etc.) — stored on this phone only. */
export function getSettings() {
  try { return { ...DEFAULT_SETTINGS, ...JSON.parse(localStorage.getItem(SETTINGS_KEY)) }; }
  catch { return { ...DEFAULT_SETTINGS }; }
}
export function saveSettings(s) {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify({ ...getSettings(), ...s }));
}

/* WhatsApp hand-off: remember what was sent, to offer one-tap logging on return. */
export function setPendingLog(p) { localStorage.setItem(PENDING_KEY, JSON.stringify({ ...p, at: Date.now() })); }
export function takePendingLog(maxAgeMs = 2 * 3600 * 1000) {
  try {
    const p = JSON.parse(localStorage.getItem(PENDING_KEY));
    localStorage.removeItem(PENDING_KEY);
    return p && Date.now() - p.at < maxAgeMs ? p : null;
  } catch { return null; }
}
export function peekPendingLog() {
  try { return JSON.parse(localStorage.getItem(PENDING_KEY)); } catch { return null; }
}
