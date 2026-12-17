import { h, add, icon, field, select, toast, busy, sheet } from '../ui.js';
import { state, getSettings, setPendingLog, peekPendingLog, takePendingLog, logContact } from '../store.js';
import {
  normalizePhone, whatsappUrl, fillTemplate, placeholdersIn, templateVars, CHANNELS, OUTCOMES,
  statusAfterContact, toYmd, addDays
} from '../logic.js';

/* ───────────── WhatsApp composer ───────────── */

export function renderCompose(root, id) {
  const a = state.byId.get(id);
  if (!a) { add(root, h('p', { class: 'empty' }, 'Artist not found.')); return; }
  const settings = getSettings();
  const phone = normalizePhone(a.phone, settings.countryCode);

  add(root, h('a', { class: 'back', href: '#/artist/' + id }, icon('back', 20), a.name));
  add(root, h('h1', { class: 'page-title' }, 'WhatsApp message'));
  if (!phone.ok) {
    add(root, h('p', { class: 'warning' }, icon('alert', 18), 'Cannot send: ' + phone.note));
    return;
  }

  const tplSelect = select([['', 'No template (write your own)'], ...state.templates.map(t => [t.key, t.title])], '',
    { 'aria-label': 'Template' });
  const extras = h('div', { class: 'extras' });
  const dateIn = h('input', { type: 'date' });
  const timeIn = h('input', { type: 'time', step: 300 });
  const linkIn = h('input', { type: 'url', placeholder: 'https://…', inputmode: 'url' });
  const msg = h('textarea', { rows: 10, dir: 'auto', 'aria-label': 'Message' });
  const missingEl = h('p', { class: 'warning', hidden: true });
  const send = h('a', { class: 'btn whatsapp big', target: '_blank', rel: 'noopener' }, icon('whatsapp'), 'Open in WhatsApp');
  let edited = false;

  const tpl = () => state.templates.find(t => t.key === tplSelect.value);

  const refill = () => {
    const t = tpl();
    const needs = t ? placeholdersIn(t.body) : [];
    extras.replaceChildren(
      needs.includes('date') ? field('Date', dateIn) : '',
      needs.includes('time') ? field('Time', timeIn) : '',
      needs.includes('link') ? field('Episode link', linkIn) : '');
    if (t) {
      const r = fillTemplate(t.body, templateVars(a, settings, { date: dateIn.value, time: timeIn.value, link: linkIn.value }));
      msg.value = r.text;
      edited = false;
    }
    check();
  };

  const check = () => {
    // Whatever {{…}} is still in the message has not been filled in.
    const left = placeholdersIn(msg.value);
    missingEl.hidden = !left.length;
    missingEl.textContent = left.length ? 'Still to fill in: ' + left.map(k => '{{' + k + '}}').join(', ') +
      (left.some(k => ['studio_location', 'community_link', 'studio'].includes(k)) ? ' (set these in Settings)' : '') : '';
    send.href = whatsappUrl(phone.digits, msg.value.trim());
  };

  const confirmOverwrite = (fn) => () => {
    if (edited && !confirm('Replace your edited message with the template?')) return;
    fn();
  };

  tplSelect.addEventListener('change', confirmOverwrite(refill));
  for (const el of [dateIn, timeIn, linkIn]) el.addEventListener('input', confirmOverwrite(refill));
  msg.addEventListener('input', () => { edited = true; check(); });
  send.addEventListener('click', (e) => {
    if (!msg.value.trim()) { e.preventDefault(); toast('Write a message first.', 'error'); return; }
    const t = tpl();
    setPendingLog({ artistId: a.id, template: t ? t.key : '', title: t ? t.title : 'Custom message' });
  });

  add(root, 
    h('p', { class: 'muted' }, 'To ' + a.name + ' · ' + phone.display),
    field('Template', tplSelect),
    extras,
    field('Message (you can edit it)', msg),
    missingEl,
    send,
    h('p', { class: 'muted small center' }, 'WhatsApp opens with this message. Press send there. ' +
      'When you come back, the app offers to log it.'));
  check();
}

/* ───────────── Offer to log after returning from WhatsApp ───────────── */

let offering = false;
export function maybeOfferLog() {
  const p = peekPendingLog();
  if (!p || offering) return;
  if (Date.now() - p.at < 1500) return; // still leaving the app
  const a = state.byId.get(p.artistId);
  if (!a) { takePendingLog(); return; }
  offering = true;
  takePendingLog();
  sheet('Log this WhatsApp message?', (close) => {
    const yes = h('button', { class: 'btn primary', type: 'button' }, 'Yes, log it');
    yes.addEventListener('click', async () => {
      const today = toYmd(new Date());
      const keepNext = a.tracking.nextFollowUp > today ? a.tracking.nextFollowUp : '';
      try {
        await busy(yes, () => logContact(a.id, {
          channel: 'WhatsApp', template: p.template, outcome: 'Message sent',
          summary: 'Sent "' + p.title + '" on WhatsApp', nextFollowUp: keepNext
        }));
        toast('Logged', 'ok');
        close();
      } catch (err) {
        toast('Not logged: ' + err.message + ' Use "Add details" to try again later.', 'error', 7000);
      }
    });
    return h('div', {},
      h('p', { dir: 'auto' }, a.name + ' · ' + p.title),
      h('p', { class: 'muted small' }, 'Saves channel WhatsApp, outcome "Message sent".'),
      h('div', { class: 'sheet-actions' },
        yes,
        h('a', { class: 'btn', href: '#/log/' + a.id + '?channel=WhatsApp&template=' + encodeURIComponent(p.template),
          onclick: () => close() }, 'Add details'),
        h('button', { class: 'btn ghost', type: 'button', onclick: () => close() }, 'Not sent')));
  });
  // Allow the next offer once this sheet closes.
  setTimeout(() => { offering = false; }, 500);
}

/* ───────────── Log a contact ───────────── */

export function renderLog(root, id, params) {
  const a = state.byId.get(id);
  if (!a) { add(root, h('p', { class: 'empty' }, 'Artist not found.')); return; }
  const today = toYmd(new Date());

  const channel = select(CHANNELS, params.get('channel') || 'WhatsApp');
  const template = select([['', 'None'], ...state.templates.map(t => [t.key, t.title])], params.get('template') || '');
  const outcome = select(OUTCOMES, params.get('channel') === 'WhatsApp' ? 'Message sent' : 'Replied');
  const summary = h('textarea', { rows: 3, maxlength: 1000, dir: 'auto', placeholder: 'What was said or agreed' });
  const next = h('input', { type: 'date', value: a.tracking.nextFollowUp > today ? a.tracking.nextFollowUp : '' });
  const statusNote = h('p', { class: 'muted small' });
  const updateNote = () => {
    const after = statusAfterContact(a.tracking.status, outcome.value);
    statusNote.textContent = after === a.tracking.status
      ? 'Status stays "' + after + '".' : 'Status will change from "' + a.tracking.status + '" to "' + after + '".';
  };
  outcome.addEventListener('change', updateNote);
  updateNote();

  const quick = (label, days) => h('button', { type: 'button', class: 'chip',
    onclick: () => { next.value = addDays(today, days); } }, label);

  const saveBtn = h('button', { type: 'submit', class: 'btn primary' }, 'Save contact');
  add(root, 
    h('a', { class: 'back', href: '#/artist/' + id }, icon('back', 20), a.name),
    h('h1', { class: 'page-title' }, 'Log a contact'),
    h('form', { class: 'card', onsubmit: async (e) => {
      e.preventDefault();
      try {
        await busy(saveBtn, () => logContact(a.id, {
          channel: channel.value, template: template.value, outcome: outcome.value,
          summary: summary.value, nextFollowUp: next.value
        }));
        toast('Contact logged', 'ok');
        location.hash = '#/artist/' + a.id;
      } catch (err) {
        toast('Not saved: ' + err.message, 'error', 6000);
      }
    } },
      h('div', { class: 'two-col' }, field('Channel', channel), field('Outcome', outcome)),
      statusNote,
      field('Template used', template),
      field('Summary', summary),
      field('Next follow-up', next, 'Leave empty if no follow-up is needed.'),
      h('div', { class: 'chips' }, quick('In 3 days', 3), quick('In 1 week', 7), quick('In 2 weeks', 14),
        h('button', { type: 'button', class: 'chip', onclick: () => { next.value = ''; } }, 'None')),
      saveBtn));
}
