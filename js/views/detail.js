import { h, add, icon, statusBadge, field, select, toast, busy } from '../ui.js';
import { state, updateTracking, logFor, getSettings } from '../store.js';
import {
  normalizePhone, STATUSES, INTERESTS, shortDate, shortDateTime, ymdLabel, followUpState, toYmd, safeUrl
} from '../logic.js';

export function renderDetail(root, id) {
  const a = state.byId.get(id);
  if (!a) {
    add(root, h('p', { class: 'empty' }, 'Artist not found. Pull fresh data with the refresh button.'),
      h('a', { class: 'btn', href: '#/artists' }, 'Back to artists'));
    return;
  }
  const settings = getSettings();
  const phone = normalizePhone(a.phone, settings.countryCode);
  const email = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(a.email || '') ? a.email : '';
  const fu = followUpState(a, toYmd(new Date()));

  // ── Header
  add(root, 
    h('a', { class: 'back', href: '#/artists' }, icon('back', 20), 'Artists'),
    h('header', { class: 'detail-head' },
      h('h1', { class: 'page-title', dir: 'auto' }, a.name),
      a.penName ? h('p', { class: 'pen', dir: 'auto' }, '“' + a.penName + '”') : null,
      h('div', { class: 'head-meta' }, statusBadge(a.tracking.status),
        h('span', { class: 'muted' }, a.id + ' · registered ' + shortDate(a.timestamp))),
      fu === 'overdue' ? h('p', { class: 'overdue-flag' }, icon('alert', 16),
        'Follow-up overdue since ' + ymdLabel(a.tracking.nextFollowUp)) : null));

  // ── Contact buttons
  const warnings = [];
  if (!a.consentOk) warnings.push('This artist did not answer "Yes" to being contacted about future episodes.');
  if (!phone.ok) warnings.push('WhatsApp number needs checking: ' + phone.note + (a.phone ? ' (as entered: ' + a.phone + ')' : ''));
  else if (phone.note) warnings.push('Number: ' + phone.note + ' Using ' + phone.display + '.');

  add(root,
    h('div', { class: 'contact-actions' },
      phone.ok ? h('a', { class: 'btn whatsapp', href: '#/compose/' + a.id }, icon('whatsapp'), 'WhatsApp')
        : h('button', { class: 'btn whatsapp', type: 'button', disabled: true }, icon('whatsapp'), 'WhatsApp'),
      phone.ok ? h('a', { class: 'btn', href: 'tel:+' + phone.digits }, icon('phone'), 'Call')
        : h('button', { class: 'btn', type: 'button', disabled: true }, icon('phone'), 'Call'),
      email ? h('a', { class: 'btn', href: 'mailto:' + email }, icon('mail'), 'Email')
        : h('button', { class: 'btn', type: 'button', disabled: true, title: 'No email given' }, icon('mail'), 'Email')),
    phone.ok ? h('p', { class: 'muted center' }, phone.display) : null,
    warnings.map(w => h('p', { class: 'warning' }, icon('alert', 18), w)),
    a.wantsCommunity ? h('p', { class: 'note-chip' }, 'Asked for the WhatsApp Community invitation link') : null
  );

  // ── Tracking form
  const t = a.tracking;
  const status = select(STATUSES, t.status, { name: 'status' });
  const interest = select(INTERESTS.map(i => [i, i || 'Not set']), t.interest, { name: 'interest' });
  const next = h('input', { type: 'date', name: 'next', value: t.nextFollowUp });
  const notes = h('textarea', { name: 'notes', rows: 4, maxlength: 2000, dir: 'auto' }, t.notes);
  const saveBtn = h('button', { type: 'submit', class: 'btn primary' }, 'Save');
  const form = h('form', { class: 'card', onsubmit: async (e) => {
    e.preventDefault();
    try {
      await busy(saveBtn, () => updateTracking(a.id, {
        status: status.value, interest: interest.value, nextFollowUp: next.value, notes: notes.value
      }));
      toast('Saved', 'ok');
    } catch (err) {
      toast('Not saved: ' + err.message, 'error', 6000); // form keeps your text
    }
  } },
    h('h2', { class: 'section-title' }, 'Tracking'),
    h('div', { class: 'two-col' }, field('Status', status), field('Interest', interest)),
    field('Next follow-up', next),
    field('Notes', notes),
    h('p', { class: 'muted small' }, [
      t.lastContacted ? 'Last contacted ' + shortDateTime(t.lastContacted) : 'Not contacted yet',
      ' · ', t.followUpCount + ' contact' + (t.followUpCount === 1 ? '' : 's')]),
    saveBtn);
  add(root, form);

  // ── Contact history
  const entries = logFor(a.id);
  add(root, h('section', { class: 'card' },
    h('div', { class: 'section-head' }, h('h2', { class: 'section-title' }, 'Contact history'),
      h('a', { class: 'btn small', href: '#/log/' + a.id }, icon('log', 18), 'Log contact')),
    entries.length ? h('ol', { class: 'history' }, entries.map(e =>
      h('li', {},
        h('div', { class: 'row-top' }, h('strong', {}, e.channel + ' · ' + e.outcome),
          h('span', { class: 'muted small' }, shortDateTime(e.timestamp))),
        e.template ? h('div', { class: 'muted small' }, 'Template: ' + templateTitle(e.template)) : null,
        e.summary ? h('p', { dir: 'auto' }, e.summary) : null)))
      : h('p', { class: 'empty' }, 'No contacts logged yet.')));

  // ── Form answers
  add(root, h('section', { class: 'card' },
    h('h2', { class: 'section-title' }, 'Registration'),
    h('dl', { class: 'answers' }, a.answers.map(([q, ans]) => {
      const isTs = q.toLowerCase() === 'timestamp';
      const url = safeUrl(ans);
      return [h('dt', {}, q),
        h('dd', { dir: 'auto' }, isTs ? shortDateTime(ans) :
          url ? h('a', { href: url, target: '_blank', rel: 'noopener noreferrer' }, icon('link', 16), url) :
          (String(ans).trim() || '—'))];
    }))));
}

function templateTitle(key) {
  const t = state.templates.find(x => x.key === key);
  return t ? t.title : key;
}
