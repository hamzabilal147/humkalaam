// Pure logic: no DOM, no network. Tested by tests/logic.test.mjs.

export const STATUSES = ['New', 'Contacted', 'Interested', 'Invited', 'Confirmed', 'Recorded',
  'Not interested', 'Archived'];
export const INTERESTS = ['', 'High', 'Medium', 'Low'];
export const CHANNELS = ['WhatsApp', 'Call', 'Email', 'In person'];
export const OUTCOMES = ['Message sent', 'No response', 'Replied', 'Interested', 'Not interested',
  'Invited', 'Confirmed', 'Rescheduled', 'Recorded', 'Other'];
const OUTCOME_STATUS = {
  'Interested': 'Interested', 'Not interested': 'Not interested', 'Invited': 'Invited',
  'Confirmed': 'Confirmed', 'Recorded': 'Recorded'
};
// Statuses that never count as "due" or "overdue".
const CLOSED = new Set(['Not interested', 'Archived']);

/* ───────────── Phone numbers ───────────── */

/**
 * Normalises a phone number for wa.me / tel:.
 * Returns { ok, digits, display, note } — `note` explains any change or doubt.
 * Never guesses silently: anything unusual is either flagged or explained.
 */
export function normalizePhone(raw, cc = '91') {
  const s = String(raw ?? '').trim();
  if (!s) return { ok: false, digits: '', display: '', note: 'No number given.' };
  let d = s.replace(/[\s\-().+\u00A0]/g, '');
  if (/\D/.test(d)) return { ok: false, digits: '', display: s, note: 'Contains letters or symbols.' };
  const notes = [];
  if (d.startsWith('00')) { d = d.slice(2); notes.push('International prefix 00 removed.'); }
  if (d.length === 11 && d.startsWith('0')) {
    d = d.slice(1); notes.push('Leading 0 removed.');
  }
  if (d.length === 10) {
    if (d.startsWith('0')) return { ok: false, digits: '', display: s, note: 'Starts with 0 — check the number.' };
    d = cc + d;
    if (cc === '91' && !/^[6-9]/.test(d.slice(2))) notes.push('Does not look like an Indian mobile — may be a landline.');
  } else if (d.length < 11) {
    return { ok: false, digits: '', display: s, note: 'Too short (' + d.length + ' digits).' };
  } else if (d.length > 15) {
    return { ok: false, digits: '', display: s, note: 'Too long (' + d.length + ' digits).' };
  } else if (d.startsWith('0')) {
    return { ok: false, digits: '', display: s, note: 'Starts with 0 — check the number.' };
  } else if (!d.startsWith(cc)) {
    notes.push('International number (not +' + cc + ').');
  } else if (cc === '91' && d.length !== 12) {
    return { ok: false, digits: '', display: s, note: 'Starts with 91 but has the wrong length.' };
  }
  return { ok: true, digits: d, display: formatDisplay(d, cc), note: notes.join(' ') };
}

function formatDisplay(d, cc) {
  if (cc === '91' && d.startsWith('91') && d.length === 12) {
    return '+91 ' + d.slice(2, 7) + ' ' + d.slice(7);
  }
  return '+' + d;
}

export function whatsappUrl(digits, message) {
  return 'https://wa.me/' + digits + (message ? '?text=' + encodeURIComponent(message) : '');
}

/* ───────────── Templates ───────────── */

/** Fills {{placeholders}}. Unknown or empty ones stay visible and are listed in `missing`. */
export function fillTemplate(body, vars) {
  const missing = [];
  const text = String(body ?? '').replace(/\{\{\s*([a-zA-Z_]+)\s*\}\}/g, (m, key) => {
    const v = vars[key.toLowerCase()];
    if (v == null || String(v).trim() === '') { if (!missing.includes(key)) missing.push(key); return m; }
    return String(v);
  });
  return { text, missing };
}

export function placeholdersIn(body) {
  const out = [];
  String(body ?? '').replace(/\{\{\s*([a-zA-Z_]+)\s*\}\}/g, (m, k) => {
    k = k.toLowerCase(); if (!out.includes(k)) out.push(k); return m;
  });
  return out;
}

/** "2026-12-20" → "Sunday, 20 December 2026" (no time-zone shift). */
export function formatLongDate(ymd) {
  const d = parseYmd(ymd);
  if (!d) return '';
  return d.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}

/** "17:30" → "5:30 pm" */
export function formatTime(hhmm) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm ?? ''));
  if (!m) return '';
  let h = Number(m[1]);
  const ap = h >= 12 ? 'pm' : 'am';
  h = h % 12 || 12;
  return h + ':' + m[2] + ' ' + ap;
}

/* ───────────── Dates ───────────── */

export function toYmd(date) {
  const y = date.getFullYear(), m = date.getMonth() + 1, d = date.getDate();
  return y + '-' + String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0');
}

export function parseYmd(ymd) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(ymd ?? ''));
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return d.getMonth() === Number(m[2]) - 1 ? d : null;
}

export function addDays(ymd, n) {
  const d = parseYmd(ymd);
  d.setDate(d.getDate() + n);
  return toYmd(d);
}

/** 'overdue' | 'today' | 'upcoming' | '' for an artist's follow-up. */
export function followUpState(artist, todayYmd) {
  const t = artist.tracking;
  if (!t.nextFollowUp || CLOSED.has(t.status)) return '';
  if (t.nextFollowUp < todayYmd) return 'overdue';
  if (t.nextFollowUp === todayYmd) return 'today';
  return 'upcoming';
}

export function shortDate(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d)) return '';
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function shortDateTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d)) return '';
  return d.toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
}

export function ymdLabel(ymd) {
  const d = parseYmd(ymd);
  return d ? d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
}

/* ───────────── Artists: mapping, tags ───────────── */

// Matches form questions by keywords, so small header edits don't break anything.
const FIELD_RULES = [
  ['name', /full name/i],
  ['penName', /pen name|stage name/i],
  ['phone', /whatsapp.*number|contact number|phone|mobile/i],
  ['email', /e-?mail/i],
  ['city', /^city/i],
  ['state', /^state/i],
  ['bio', /introduction|bio/i],
  ['languages', /language|literary form/i],
  ['link', /social|youtube|published work|link/i],
  ['community', /community/i],
  ['consent', /may we contact/i]
];

export function mapFields(answers) {
  const f = {};
  for (const [q, a] of answers) {
    for (const [key, re] of FIELD_RULES) {
      if (f[key] === undefined && re.test(q)) { f[key] = String(a ?? '').trim(); break; }
    }
  }
  return f;
}

const LANG_RULES = [
  ['Hindi', /hindi|हिंदी|हिन्दी/i],
  ['Urdu', /urdu|اردو|उर्दू/i],
  ['Punjabi', /punjabi|panjabi|ਪੰਜਾਬੀ|पंजाबी|پنجابی/i],
  ['English', /english/i]
];
const FORM_RULES = [
  ['Ghazal', /ghazal|gazal|ग़ज़ल|गज़ल|غزل/i],
  ['Nazm', /nazm|नज़्म|نظم/i],
  ['Shayari', /shayari|shayri|shairi|शायरी|شاعری/i],
  ['Poetry', /poe|kavita|कविता|geet|गीत|ਕਵਿਤਾ|verse|spoken word/i],
  ['Story / Prose', /story|stories|kahani|कहानी|prose|fiction|novel|essay|article|afsana|افسانہ/i]
];
export const LANGUAGE_OPTIONS = [...LANG_RULES.map(r => r[0]), 'Other'];
export const CATEGORY_OPTIONS = [...FORM_RULES.map(r => r[0]), 'Other'];

function tagsFrom(text, rules) {
  const found = rules.filter(([, re]) => re.test(text)).map(([n]) => n);
  return found.length ? found : (String(text).trim() ? ['Other'] : []);
}

export function normCity(c) {
  return String(c ?? '').trim().replace(/\s+/g, ' ').toLowerCase()
    .replace(/(^|[\s-])\p{L}/gu, s => s.toUpperCase());
}

/** Turns an API artist into the shape the UI uses. */
export function prepareArtist(raw) {
  const f = mapFields(raw.answers || []);
  const tracking = Object.assign({
    status: 'New', interest: '', nextFollowUp: '', notes: '', lastContacted: '',
    followUpCount: 0, updatedAt: ''
  }, raw.tracking || {});
  return {
    id: raw.id,
    timestamp: raw.timestamp || '',
    answers: raw.answers || [],
    ...f,
    name: f.name || '(no name)',
    city: normCity(f.city),
    languageTags: tagsFrom(f.languages || '', LANG_RULES),
    categoryTags: tagsFrom(f.languages || '', FORM_RULES),
    wantsCommunity: /^yes/i.test(f.community || ''),
    consentOk: /^yes/i.test(f.consent || ''),
    tracking
  };
}

/* ───────────── Filtering, sorting, dashboard ───────────── */

export function searchText(a) {
  return [a.name, a.penName, a.city, String(a.phone || '').replace(/\D/g, '')].join(' ').toLowerCase();
}

export function filterArtists(list, { q = '', status = '', category = '', language = '', city = '' } = {}) {
  const terms = q.toLowerCase().trim().split(/\s+/).filter(Boolean)
    .map(t => /^[\d+\-\s()]+$/.test(t) ? t.replace(/\D/g, '') : t).filter(Boolean);
  return list.filter(a => {
    if (status && a.tracking.status !== status) return false;
    if (category && !a.categoryTags.includes(category)) return false;
    if (language && !a.languageTags.includes(language)) return false;
    if (city && a.city !== city) return false;
    if (terms.length) {
      const hay = searchText(a);
      if (!terms.every(t => hay.includes(t))) return false;
    }
    return true;
  });
}

export function sortArtists(list, mode = 'newest') {
  const copy = [...list];
  if (mode === 'followup') {
    copy.sort((a, b) => {
      const x = a.tracking.nextFollowUp, y = b.tracking.nextFollowUp;
      if (x && y) return x < y ? -1 : x > y ? 1 : 0;
      if (x) return -1;
      if (y) return 1;
      return (b.timestamp || '').localeCompare(a.timestamp || '');
    });
  } else {
    copy.sort((a, b) => (b.timestamp || '').localeCompare(a.timestamp || ''));
  }
  return copy;
}

export function dashboardStats(list, now = new Date()) {
  const today = toYmd(now);
  const weekAgo = now.getTime() - 7 * 24 * 3600 * 1000;
  const byStatus = Object.fromEntries(STATUSES.map(s => [s, 0]));
  let newThisWeek = 0, dueToday = 0, overdue = 0;
  const due = [];
  for (const a of list) {
    byStatus[a.tracking.status] = (byStatus[a.tracking.status] || 0) + 1;
    const ts = Date.parse(a.timestamp);
    if (!isNaN(ts) && ts >= weekAgo && ts <= now.getTime() + 60000) newThisWeek++;
    const st = followUpState(a, today);
    if (st === 'today') { dueToday++; due.push(a); }
    if (st === 'overdue') { overdue++; due.push(a); }
  }
  due.sort((a, b) => a.tracking.nextFollowUp.localeCompare(b.tracking.nextFollowUp));
  const newRegs = sortArtists(list.filter(a => a.tracking.status === 'New'), 'newest');
  return { total: list.length, newThisWeek, dueToday, overdue, byStatus, due, newRegs };
}

export function uniqueCities(list) {
  return [...new Set(list.map(a => a.city).filter(Boolean))].sort((a, b) => a.localeCompare(b));
}

/** Mirrors the Apps Script rule, so the app can say what a logged contact will do. */
export function statusAfterContact(current, outcome) {
  return OUTCOME_STATUS[outcome] || (current === 'New' ? 'Contacted' : current);
}

/** Template variables for one artist. */
export function templateVars(artist, settings, extra = {}) {
  return {
    name: artist.name === '(no name)' ? '' : artist.name.trim(),
    first_name: artist.name === '(no name)' ? '' : artist.name.trim().split(/\s+/)[0],
    pen_name: artist.penName || '',
    city: artist.city || '',
    studio: settings.studio || '',
    studio_location: settings.studioLocation || '',
    community_link: settings.communityLink || '',
    host: 'Hamza Bilal',
    show: 'Humkalaam with Hamza',
    date: extra.date ? formatLongDate(extra.date) : '',
    time: extra.time ? formatTime(extra.time) : '',
    link: extra.link || ''
  };
}

/** Only http(s) links are made clickable. */
export function safeUrl(s) {
  const t = String(s ?? '').trim();
  return /^https?:\/\/[^\s]+$/i.test(t) ? t : '';
}
