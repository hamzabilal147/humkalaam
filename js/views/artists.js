import { h, add, statusBadge, icon, select } from '../ui.js';
import { state } from '../store.js';
import {
  filterArtists, sortArtists, uniqueCities, STATUSES, CATEGORY_OPTIONS, LANGUAGE_OPTIONS,
  followUpState, toYmd, ymdLabel
} from '../logic.js';

const KEY = 'hk.listFilters';

function loadFilters(params) {
  let f = { q: '', status: '', category: '', language: '', city: '', sort: 'newest' };
  try { f = { ...f, ...JSON.parse(sessionStorage.getItem(KEY)) }; } catch { /* ignore */ }
  // Links from the dashboard set a fresh filter.
  if (params.has('status') || params.has('sort')) {
    f = { ...f, q: '', category: '', language: '', city: '', status: params.get('status') || '',
      sort: params.get('sort') || f.sort };
  }
  return f;
}

export function renderArtists(root, params) {
  const f = loadFilters(params);
  const save = () => sessionStorage.setItem(KEY, JSON.stringify(f));
  save();

  const listEl = h('ul', { class: 'artist-list', 'aria-live': 'polite' });
  const countEl = h('p', { class: 'muted result-count' });

  const draw = () => {
    const today = toYmd(new Date());
    const rows = sortArtists(filterArtists(state.artists, f), f.sort);
    countEl.textContent = rows.length + ' of ' + state.artists.length + ' artists';
    listEl.replaceChildren(...rows.map(a => {
      const fu = followUpState(a, today);
      return h('li', {}, h('a', { href: '#/artist/' + a.id, class: 'artist-row' + (fu === 'overdue' ? ' overdue' : '') },
        h('div', { class: 'row-top' },
          h('span', { class: 'name', dir: 'auto' }, a.name),
          statusBadge(a.tracking.status)),
        a.penName ? h('div', { class: 'pen', dir: 'auto' }, '“' + a.penName + '”') : null,
        h('div', { class: 'row-meta muted' },
          [a.categoryTags.join(', '), a.city].filter(Boolean).join(' · ')),
        fu === 'overdue' ? h('div', { class: 'overdue-flag' }, icon('alert', 16),
          'Follow-up overdue · ' + ymdLabel(a.tracking.nextFollowUp)) :
          fu === 'today' ? h('div', { class: 'today-flag' }, 'Follow-up today') : null));
    }));
    if (!rows.length) listEl.append(h('li', { class: 'empty' }, 'No artists match.'));
  };

  const onChange = (key) => (e) => { f[key] = e.target.value; save(); draw(); };

  const search = h('input', {
    type: 'search', placeholder: 'Name, pen name, city or phone', value: f.q,
    'aria-label': 'Search artists', autocomplete: 'off', oninput: onChange('q')
  });

  const filters = h('details', { class: 'filters', open: !!(f.status || f.category || f.language || f.city) },
    h('summary', {}, 'Filter and sort'),
    h('div', { class: 'filter-grid' },
      h('label', {}, 'Status', select(['', ...STATUSES].map(s => [s, s || 'All']), f.status, { onchange: onChange('status') })),
      h('label', {}, 'Category', select(['', ...CATEGORY_OPTIONS].map(s => [s, s || 'All']), f.category, { onchange: onChange('category') })),
      h('label', {}, 'Language', select(['', ...LANGUAGE_OPTIONS].map(s => [s, s || 'All']), f.language, { onchange: onChange('language') })),
      h('label', {}, 'City', select(['', ...uniqueCities(state.artists)].map(s => [s, s || 'All']), f.city, { onchange: onChange('city') })),
      h('label', {}, 'Sort', select([['newest', 'Newest first'], ['followup', 'Follow-up date']], f.sort, { onchange: onChange('sort') })),
      h('button', { type: 'button', class: 'btn ghost', onclick: () => {
        Object.assign(f, { q: '', status: '', category: '', language: '', city: '', sort: 'newest' });
        save(); root.replaceChildren(); renderArtists(root, new URLSearchParams());
      } }, 'Clear all')));

  add(root, 
    h('h1', { class: 'page-title' }, 'Artists'),
    h('div', { class: 'search' }, icon('search', 20), search),
    filters, countEl, listEl);
  draw();
}
