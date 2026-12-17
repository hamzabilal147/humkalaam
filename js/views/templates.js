import { h, add, icon, field, toast, busy } from '../ui.js';
import { state, saveTemplate, deleteTemplate } from '../store.js';

const PLACEHOLDERS = [
  ['{{name}}', 'Artist full name'], ['{{first_name}}', 'First name'], ['{{pen_name}}', 'Pen name'],
  ['{{date}}', 'Date you pick when sending'], ['{{time}}', 'Time you pick when sending'],
  ['{{studio}}', 'Studio name (Settings)'], ['{{studio_location}}', 'Address / map link (Settings)'],
  ['{{community_link}}', 'Community link (Settings)'], ['{{link}}', 'Episode link you paste when sending']
];

export function renderTemplates(root) {
  add(root, 
    h('div', { class: 'section-head' }, h('h1', { class: 'page-title' }, 'Templates'),
      h('a', { class: 'btn small', href: '#/template/new' }, icon('plus', 18), 'New')),
    state.templates.length ? h('ul', { class: 'mini-list card' }, state.templates.map(t =>
      h('li', {}, h('a', { href: '#/template/' + encodeURIComponent(t.key) },
        h('span', { class: 'mini-main' }, h('span', { class: 'name' }, t.title),
          h('span', { class: 'muted clamp' }, t.body.replace(/\s+/g, ' ').slice(0, 90))),
        icon('chevron', 18)))))
      : h('p', { class: 'empty' }, 'No templates. Run setup in the Sheet to add the starter set, or tap New.'));
}

export function renderTemplateEdit(root, key) {
  const isNew = key === 'new';
  const t = isNew ? { key: '', title: '', body: '' } : state.templates.find(x => x.key === key);
  if (!t) { add(root, h('p', { class: 'empty' }, 'Template not found.')); return; }

  const title = h('input', { type: 'text', value: t.title, maxlength: 100, required: true });
  const body = h('textarea', { rows: 12, maxlength: 2000, required: true, dir: 'auto' }, t.body);
  const saveBtn = h('button', { type: 'submit', class: 'btn primary' }, 'Save template');

  const insert = (ph) => {
    const s = body.selectionStart ?? body.value.length;
    body.value = body.value.slice(0, s) + ph + body.value.slice(body.selectionEnd ?? s);
    body.focus();
    body.selectionStart = body.selectionEnd = s + ph.length;
  };

  add(root, 
    h('a', { class: 'back', href: '#/templates' }, icon('back', 20), 'Templates'),
    h('h1', { class: 'page-title' }, isNew ? 'New template' : 'Edit template'),
    h('form', { class: 'card', onsubmit: async (e) => {
      e.preventDefault();
      const k = isNew ? makeKey(title.value) : t.key;
      try {
        await busy(saveBtn, () => saveTemplate({ key: k, title: title.value, body: body.value }));
        toast('Template saved', 'ok');
        location.hash = '#/templates';
      } catch (err) {
        toast('Not saved: ' + err.message, 'error', 6000);
      }
    } },
      field('Title', title),
      field('Message', body),
      h('p', { class: 'muted small' }, 'Tap to insert a placeholder:'),
      h('div', { class: 'chips' }, PLACEHOLDERS.map(([ph, label]) =>
        h('button', { type: 'button', class: 'chip', title: label, 'aria-label': 'Insert ' + label,
          onclick: () => insert(ph) }, ph))),
      saveBtn,
      isNew ? null : h('button', { type: 'button', class: 'btn danger', onclick: async (e) => {
        if (!confirm('Delete the template "' + t.title + '"? This removes it from the Sheet.')) return;
        try {
          await busy(e.currentTarget, () => deleteTemplate(t.key));
          toast('Template deleted', 'ok');
          location.hash = '#/templates';
        } catch (err) { toast('Not deleted: ' + err.message, 'error', 6000); }
      } }, icon('trash', 18), 'Delete')));
}

function makeKey(title) {
  const base = title.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 30) || 'template';
  let k = base, n = 2;
  while (state.templates.some(t => t.key === k)) k = base + '_' + n++;
  return k;
}
