import { h, add, statusBadge, icon } from '../ui.js';
import { state } from '../store.js';
import { dashboardStats, STATUSES, ymdLabel, shortDate, toYmd, followUpState } from '../logic.js';

export function renderDashboard(root) {
  const s = dashboardStats(state.artists);
  const today = toYmd(new Date());

  const stat = (label, value, href, alert) =>
    h('a', { class: 'stat' + (alert && value ? ' alert' : ''), href },
      h('span', { class: 'stat-value' }, String(value)),
      h('span', { class: 'stat-label' }, label));

  add(root, 
    h('h1', { class: 'page-title' }, 'Dashboard'),
    h('div', { class: 'stats' },
      stat('Total artists', s.total, '#/artists'),
      stat('New this week', s.newThisWeek, '#/artists?sort=newest'),
      stat('Follow-ups today', s.dueToday, '#/artists?sort=followup'),
      stat('Overdue', s.overdue, '#/artists?sort=followup', true)),

    h('section', { class: 'card' },
      h('h2', { class: 'section-title' }, 'By status'),
      h('ul', { class: 'status-counts' }, STATUSES.map(st =>
        h('li', {}, h('a', { href: '#/artists?status=' + encodeURIComponent(st) },
          statusBadge(st), h('span', { class: 'count' }, String(s.byStatus[st] || 0))))))),

    h('section', { class: 'card' },
      h('h2', { class: 'section-title' }, 'Follow-ups due'),
      s.due.length ? h('ul', { class: 'mini-list' }, s.due.map(a => {
        const over = followUpState(a, today) === 'overdue';
        return h('li', {}, h('a', { href: '#/artist/' + a.id, class: over ? 'overdue' : '' },
          h('span', { class: 'mini-main' }, h('span', { class: 'name', dir: 'auto' }, a.name),
            h('span', { class: 'muted' }, a.tracking.status)),
          h('span', { class: 'mini-side' + (over ? ' danger-text' : '') },
            over ? 'Overdue · ' + ymdLabel(a.tracking.nextFollowUp) : 'Today'),
          icon('chevron', 18)));
      })) : h('p', { class: 'empty' }, 'Nothing due. Well done.')),

    h('section', { class: 'card' },
      h('h2', { class: 'section-title' }, 'New registrations'),
      s.newRegs.length ? h('ul', { class: 'mini-list' }, s.newRegs.slice(0, 10).map(a =>
        h('li', {}, h('a', { href: '#/artist/' + a.id },
          h('span', { class: 'mini-main' }, h('span', { class: 'name', dir: 'auto' }, a.name),
            h('span', { class: 'muted' }, [a.city, a.categoryTags.join(', ')].filter(Boolean).join(' · '))),
          h('span', { class: 'mini-side muted' }, shortDate(a.timestamp)),
          icon('chevron', 18))))) : h('p', { class: 'empty' }, 'No artists with status "New".'),
      s.newRegs.length > 10 ? h('a', { class: 'more', href: '#/artists?status=New' },
        'See all ' + s.newRegs.length) : null)
  );
}
