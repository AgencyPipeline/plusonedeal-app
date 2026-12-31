// Leads: the board from Generated to Closed, what is due, the funnel, and every customer.
import { ago, api, empty, h, loading, page, select } from '../lib.js';
import { DROP_REASONS, SIDES, SOURCES, STAGES, isOpen, sideOf } from '../leads.js';
import { bars } from './charts.js';
import { dragCards } from '../drag.js';
import { icon, stageIcon } from '../icons.js';
import { dayStart, dueText, logTalk, moveLead, stageSelect, wantsText } from './leadforms.js';

const DAY = 86400000; const labelOf = (list, k) => list.find(([v]) => v === k)?.[1] ?? k;
const keep = { side: '', who: '', q: '', days: '90' }; // stays while moving between screens
const initials = (name) => name.split(/\s+/).map((w) => [...w][0]).slice(0, 2).join('').toUpperCase();
const late = (l) => l.nextAt != null && l.nextAt < Date.now();
export const nextLine = (l) => l.nextAction && h('span', { class: `next${late(l) ? ' late' : ''}` }, icon('clock'), h('span', {}, h('b', {}, l.nextAction), ` ${late(l) ? 'was due ' : ''}${late(l) ? ago(l.nextAt) === 'just now' ? 'just now' : dueText(l.nextAt).replace(/^[TY]/, (c) => c.toLowerCase()) : dueText(l.nextAt)}`));

function card(l, user, reload) {
  const s = sideOf(l.side);
  const open = h('a', { class: 'kcard-main', href: `#/lead/${l.id}` }, h('span', { class: 'kcard-top' }, h('span', { class: 'tag' }, s.one), h('span', { class: 'kcard-right' }, l.temperature === 'hot' && h('span', { class: 'flag flag-hot' }, 'Hot'), l.assignee && h('span', { class: 'holder', title: `With ${l.assignee}`, 'aria-label': `With ${l.assignee}` }, initials(l.assignee)))),
    h('span', { class: 'title lead-name' }, l.customer), h('span', { class: 'place' }, wantsText(l) || 'Nothing asked yet'), isOpen(l.stage) && l.matches > 0 && h('span', { class: 'hint' }, `${l.matches} ${l.matches === 1 ? 'post fits' : 'posts fit'}`),
    l.stage === 'Drop' ? h('span', { class: 'hint' }, labelOf(DROP_REASONS, l.dropReason)) : nextLine(l));
  open.draggable = false;
  return h('li', { class: 'kcard', 'data-hue': s.hue, 'data-id': l.id }, open, h('div', { class: 'kcard-foot' }, h('span', { class: 'status' }, stageIcon(l.stage), stageSelect(l, user, reload))));
}

function board(leads, user, reload) {
  const cols = STAGES.map((stage) => { const mine = leads.filter((l) => l.stage === stage);
    return { stage, mine, el: h('section', { class: 'kcol', 'data-drop': stage, 'aria-label': stage }, h('header', { class: 'kcol-head' }, stageIcon(stage), h('h2', {}, stage), h('span', { class: 'kcol-n' }, mine.length)), h('div', { class: 'kcol-scroll' }, h('ul', { class: 'kcol-list' }, mine.length ? mine.map((l) => card(l, user, reload)) : h('li', { class: 'kcol-empty' }, stage === 'Generated' ? 'New leads land here' : 'Nothing here yet')))) }; });
  const track = h('div', { class: 'board', tabIndex: -1 }, cols.map((c) => c.el));
  const tabs = h('div', { class: 'ktabs', role: 'group', 'aria-label': 'Go to a stage' }, cols.map((c) => h('button', { type: 'button', class: 'ktab', 'data-drop': c.stage, 'aria-label': `${c.stage}, ${c.mine.length}`, onclick: () => c.el.scrollIntoView({ inline: 'start', block: 'nearest' }) }, stageIcon(c.stage), h('span', { class: 'n' }, c.mine.length))));
  const el = h('div', { class: 'lead-board' }, tabs, track);
  if (user.can.includes('leads_edit')) { dragCards(el, track, { labelFor: () => 'Drop on another stage', onDrop: async (id, stage) => { const l = leads.find((x) => x.id === id); if (l && await moveLead(l, stage)) reload(); } }); el.append(h('p', { class: 'hint' }, h('span', { class: 'for-mouse' }, 'Drag a card to another stage, or use the menu on it.'), h('span', { class: 'for-touch' }, 'Hold a card, then drag it. Or use the menu on it.'))); }
  const here = () => { const left = track.getBoundingClientRect().left; const end = track.scrollLeft > 0 && track.scrollLeft + track.clientWidth >= track.scrollWidth - 4; const now = end ? cols.at(-1) : cols.reduce((a, b) => (Math.abs(b.el.getBoundingClientRect().left - left) < Math.abs(a.el.getBoundingClientRect().left - left) ? b : a)); [...tabs.children].forEach((t, i) => t.setAttribute('aria-current', String(cols[i] === now))); };
  track.addEventListener('scroll', () => requestAnimationFrame(here), { passive: true }); requestAnimationFrame(here);
  return el;
}

function followUps(leads, user, reload) {
  const now = Date.now(); const today = dayStart(now) + DAY; const due = leads.filter((l) => l.nextAt != null).sort((a, b) => a.nextAt - b.nextAt);
  if (!due.length) return empty('Nothing to follow up', 'Every open lead carries a next step with a date. They show up here.');
  const row = (l) => h('li', { class: 'follow', 'data-hue': sideOf(l.side).hue }, h('a', { href: `#/lead/${l.id}` }, h('strong', {}, l.customer), h('span', { class: 'hint' }, `${sideOf(l.side).one}, ${l.stage}${l.assignee ? `, with ${l.assignee}` : ''}`)), nextLine(l),
    h('div', { class: 'actions' }, l.phone && h('a', { class: 'button', href: `tel:+${l.phone}` }, 'Call'), l.phone && h('a', { class: 'button', href: `https://wa.me/${l.phone}`, target: '_blank', rel: 'noopener noreferrer' }, 'WhatsApp'), user.can.includes('leads_edit') && h('button', { type: 'button', class: 'primary', onclick: async () => { if (await logTalk(l)) reload(); } }, 'Done, what next')));
  return [['Overdue', due.filter((l) => l.nextAt < now)], ['Today', due.filter((l) => l.nextAt >= now && l.nextAt < today)], ['Next 7 days', due.filter((l) => l.nextAt >= today && l.nextAt < today + 7 * DAY)], ['Later', due.filter((l) => l.nextAt >= today + 7 * DAY)]]
    .map(([title, list]) => list.length > 0 && h('section', {}, h('h2', {}, `${title} (${list.length})`), h('ul', { class: 'follows' }, list.map(row))));
}

function funnelView(d) {
  const first = d.steps[0].n; if (!first) return empty('No leads in this time', 'Add a lead, or choose a longer time. The funnel fills as leads move.');
  const closed = d.steps.at(-1).n; const pct = (n, of) => (of ? `${Math.round((n / of) * 100)}%` : '0%');
  return [h('div', { class: 'sums' }, [[first, first === 1 ? 'lead came in' : 'leads came in'], [closed, 'closed', 'good'], [pct(closed, first), 'of leads closed'], [d.open, 'open now'], [d.late, 'with an overdue step', d.late ? 'bad' : '']].map(([n, label, c]) => h('div', { class: c ?? '' }, h('strong', {}, n), h('span', {}, label)))),
    h('div', { class: 'charts' }, h('section', { class: 'chart chart-wide' }, h('h2', {}, 'How far they came'), h('p', { class: 'hint' }, 'Each bar counts the leads that reached this stage or went further.'), h('ol', { class: 'funnel' }, d.steps.map((s, i) => { const bar = h('span', { class: 'funnel-bar' }); bar.style.width = `${Math.max((s.n / first) * 100, 0.5)}%`; const before = i ? d.steps[i - 1].n : null; return h('li', {}, h('span', {}, stageIcon(s.stage), s.stage), h('span', { class: 'funnel-track', 'aria-hidden': 'true' }, bar), h('strong', {}, s.n), h('span', { class: 'hint' }, before ? `${pct(s.n, before)} of the stage before` : i ? '' : 'All leads')); }))),
      h('section', { class: 'chart' }, h('h2', {}, 'Where they came from'), bars(d.sources.map((x) => ({ name: `${labelOf(SOURCES, x.source)}${x.closed ? `, ${x.closed} closed` : ''}`, n: x.n })))),
      h('section', { class: 'chart' }, h('h2', {}, 'Why leads were dropped'), d.drops.length ? bars(d.drops.map((x) => ({ name: labelOf(DROP_REASONS, x.reason), n: x.n }))) : h('p', { class: 'chart-none' }, 'No lead was dropped in this time.')))];
}

const people = (list) => (list.length ? h('ul', { class: 'cards' }, list.map((c) => h('li', {}, h('div', { class: 'card-main' }, h('h2', {}, c.name), h('p', { class: 'hint' }, [c.phone && `+${c.phone}`, c.email, `since ${ago(c.createdAt)}`].filter(Boolean).join(', ')), h('p', { class: 'chips' }, c.leads.map((l) => h('a', { class: 'chip', 'data-hue': sideOf(l.side).hue, href: `#/lead/${l.id}` }, `${sideOf(l.side).one}, ${l.stage}`)))))))
  : empty('No customers yet', 'A customer is added with their first lead.'));

const TABS = [['board', 'Board'], ['follow-ups', 'Follow-ups'], ['funnel', 'Funnel'], ['customers', 'Customers']];
export function leads({ user, id }) {
  const tab = TABS.some(([k]) => k === id) ? id : 'board'; const out = h('div', { class: 'jodi-view' }, loading()); let asked = 0;
  const load = async () => {
    const n = ++asked; const q = new URLSearchParams(Object.entries(tab === 'customers' ? { q: keep.q } : tab === 'funnel' ? { side: keep.side, days: keep.days } : { side: keep.side, who: keep.who, q: keep.q }).filter(([, v]) => v));
    try {
      const d = await api(`${tab === 'customers' ? '/customers' : tab === 'funnel' ? '/leads/funnel' : '/leads'}?${q}`); if (n !== asked) return;
      const spot = out.querySelector('.board')?.scrollLeft; const any = keep.side || keep.who || keep.q;
      const shown = tab === 'customers' ? people(d.customers) : tab === 'funnel' ? funnelView(d) : tab === 'follow-ups' ? followUps(d.leads, user, load) : d.leads.length || any ? board(d.leads, user, load) : empty('No leads yet', 'A lead is one person and one thing they want. Add one by hand, or open a post and press Add as a lead.', user.can.includes('leads_edit') && h('a', { class: 'button primary', href: '#/lead-add' }, 'Add a lead'));
      out.replaceChildren(...[shown].flat().filter(Boolean)); if (spot) out.querySelector('.board').scrollLeft = spot;
      if (d.leads?.length >= d.limit) out.append(h('p', { class: 'hint' }, `Only the ${d.limit} most urgent leads are shown. Use the filters to find the rest.`));
    } catch (e) { if (n === asked) out.replaceChildren(empty('The leads did not load', e.message, h('button', { type: 'button', onclick: load }, 'Try again'))); }
  };
  let timer; const search = h('input', { type: 'search', value: keep.q, placeholder: 'Name, number or area', 'aria-label': 'Search leads', oninput: () => { clearTimeout(timer); timer = setTimeout(() => { keep.q = search.value.trim(); load(); }, 300); } });
  const who = select([['me', 'Mine'], ['none', 'Nobody\'s yet']], '', { 'aria-label': 'Whose leads', onchange: () => { keep.who = who.value; load(); } }, 'Everyone\'s'); who.value = ['', 'me', 'none'].includes(keep.who) ? keep.who : '';
  api('/team').then((d) => { who.append(...d.people.filter((p) => p.id !== user.id).map((p) => h('option', { value: p.id }, p.name))); who.value = keep.who; }, () => {});
  const days = select([['30', 'Last 30 days'], ['90', 'Last 90 days'], ['180', 'Last 6 months'], ['365', 'Last year']], keep.days, { 'aria-label': 'Time', onchange: () => { keep.days = days.value; load(); } });
  const sides = h('div', { class: 'segments', role: 'group', 'aria-label': 'Kind of customer' }, [['', 'All', 'plain'], ...SIDES.map(([k, , many, , hue]) => [k, many, hue])].map(([k, label, hue]) => h('button', { type: 'button', 'data-hue': hue, 'aria-pressed': String(keep.side === k), onclick: (e) => { keep.side = k; for (const b of sides.children) b.setAttribute('aria-pressed', String(b === e.currentTarget)); load(); } }, label)));
  load();
  const fresh = () => { if (!out.isConnected) window.removeEventListener('leads', fresh); else load(); }; window.addEventListener('leads', fresh);
  return page('Leads', 'Everyone who wants to buy, sell, rent or invest, from the first call to the closed deal.', h('div', { class: 'lead-tools' }, h('nav', { class: 'tabs', 'aria-label': 'Leads' }, TABS.map(([k, label]) => h('a', { href: `#/leads/${k}`, 'aria-current': k === tab ? 'page' : null }, label))), user.can.includes('leads_edit') && h('a', { class: 'button primary', href: '#/lead-add' }, icon('plus'), 'Add a lead')),
    tab !== 'customers' && sides, h('div', { class: 'lead-filter' }, tab === 'funnel' ? days : [h('div', { class: 'search' }, icon('search'), search), tab !== 'customers' && who]), out);
}
