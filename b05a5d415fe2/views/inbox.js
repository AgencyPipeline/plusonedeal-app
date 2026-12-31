import { FIELD } from '../fields.js';
import { BHKS, INTENTS, STATUSES, TYPES, act, api, downloadCsv, empty, field, h, labelOf, moneyInput, group as grouped, rupees, select, toast } from '../lib.js';
import { icon, mark as brandMark } from '../icons.js';
import { board as makeBoard } from './board.js';
import { row, skeleton, swap } from './cards.js';
import { orb } from './skyline.js';

const cache = new Map(); // keeps each list, its filters and its place while a listing is open
const VIEWS = [['board', 'Board', 'board'], ['list', 'List', 'list'], ['favourites', 'Favourites', 'star']];
/** The page takes the colour of what it shows: blue for sale, magenta for rent, orange for buyers, green for tenants. */
const HUE = { inbox: 'sale', wanted: 'buyer', investors: 'invest', review: 'check', sale: 'sale', rent: 'rent', buy_requirement: 'buyer', rent_requirement: 'tenant' };
const DATES = [['1', 'Last 24 hours'], ['7', 'Last 7 days'], ['30', 'Last 30 days']];
const phone = matchMedia('(max-width: 760px)');
const remembered = () => { try { return localStorage.getItem('view'); } catch { return null; } };

/** Each category dashboard: its title, what it holds, and the tabs that split it. */
export const LISTS = {
  inbox: { title: 'Listings', kind: 'offer', tabs: [['', 'All'], ['sale', 'For sale'], ['rent', 'For rent']], none: ['No properties yet', 'Switch on the WhatsApp groups you want to follow. New posts from them start in the New column.'] },
  wanted: { title: 'Requirements', kind: 'want', tabs: [['', 'All'], ['buy_requirement', 'Buyers'], ['rent_requirement', 'Tenants']], none: ['No requirements yet', 'Posts from people who want to buy or rent land here.'] },
  investors: { title: 'Investors', kind: 'investor', intro: 'Properties for sale that already earn rent, or whose post states a yield. Yields are estimates before costs.', none: ['No income properties yet', 'Pre-leased properties and posts with a rent or a yield land here.'] },
  review: { title: 'To check', intro: 'The system was not sure about these. Correct them, or dismiss them.' },
};
const DETAIL_PICKS = [ // [filter, label, options, any]
  ['age', 'Freshness', [['new', 'New this week'], ['stale', 'Needs confirming again']], 'Any'], ['availability', 'Availability'], ['postedBy', 'Offered by'], ['readiness', 'Stage of building'], ['market', 'Market'], ['furnishing', 'Furnishing'],
  ['parking', 'Parking', [['1', 'With parking']], 'Any'], ['oc', 'OC'], ['distress', 'Distress sale'], ['heavyDeposit', 'Heavy deposit'], ['cobroke', 'Co-broking'], ['mandate', 'Mandate'],
  ['yieldMin', 'Rental yield', [['3', '3% or more'], ['4', '4% or more'], ['5', '5% or more'], ['6', '6% or more'], ['8', '8% or more']], 'Any'], ['verified', 'Verified', [['yes', 'Something verified'], ['no', 'Nothing verified']], 'Any'], ['origin', 'Added', [['whatsapp', 'From WhatsApp'], ['manual', 'By hand'], ['import', 'From a file']], 'Either way'],
];
const FOR_WANTED = ['age', 'furnishing', 'readiness', 'market', 'parking', 'cobroke', 'origin'];

/** One category dashboard (as a board, a list or favourites), or the "To check" queue. All views share one set of filters. */
export function inbox({ mode, user, view, preset }) {
  const review = mode === 'review'; const { title: name, kind, tabs, intro, none } = LISTS[mode];
  if (cache.has(mode)) { const c = cache.get(mode); c.wake(view, preset); return c.el; }

  const filters = {};
  let now = review ? 'list' : 'board';
  let next = null; let top = null; let run = 0; let checkedAt = Date.now(); let stale = false; let scrollTop = 0; let pageTop = 0;
  const query = (extra = {}) => new URLSearchParams(Object.entries({ state: review ? 'review' : 'accepted', kind, ...filters, fav: now === 'favourites' ? '1' : '', ...extra }).filter(([, v]) => v != null && v !== '')).toString();

  // ---- the two ways to show listings
  const list = h('ul', { class: 'rows' });
  const more = h('button', { type: 'button', class: 'more', hidden: true, onclick: () => load({ append: true }) }, 'Show older posts');
  const table = h('div', { class: 'table' }, h('div', { class: 'row row-head', 'aria-hidden': 'true' }, h('span', {}, 'Price'), h('span', {}, 'Property'), h('span', {}, 'Group'), h('span', { class: 'cell-score' }, 'Match'), h('span', { class: 'head-status' }, review ? '' : 'Status')), list);
  const items = new Map();
  const kanban = review ? null : makeBoard({ query, user });
  const fresh = h('button', { type: 'button', class: 'fresh', hidden: true, onclick: () => { el.scrollTop = 0; window.scrollTo(0, 0); load({ landed: waiting }); } });
  let waiting = new Set(); const said = h('p', { class: 'sr', role: 'status' });
  const first = h('div', { class: 'first-run', hidden: true });

  async function load({ append = false, quiet = false, landed = null } = {}) {
    const mine = ++run; const onBoard = now === 'board';
    stale = false; fresh.hidden = true;
    if (!append && !quiet) { first.hidden = true; if (onBoard) kanban.wait(); else { items.clear(); list.replaceChildren(...skeleton(6, 'row')); } }
    more.hidden = true;
    try {
      const d = onBoard ? await kanban.fetch() : await api(`/listings?${query(append ? { cursor: next } : {})}`);
      if (mine !== run) return;
      if (onBoard) { if (kanban.busy()) { stale = true; return; } top = kanban.show(d); first.hidden = kanban.size() > 0; if (!first.hidden) first.replaceChildren(emptyState()); }
      else {
        if (!append) { items.clear(); list.replaceChildren(); top = d.listings[0] ?? null; }
        next = d.next; more.hidden = !next;
        for (const l of d.listings) if (!items.has(l.id)) { const node = row(l, { review, user }); items.set(l.id, { l, node }); list.append(node); }
        bare();
      }
      if (!append) { checkedAt = Date.now(); waiting = new Set(); }
      if (landed?.size) { for (const id of landed) (onBoard ? kanban.nodeOf(id) : items.get(id)?.node)?.classList.add('arrived'); said.textContent = `${landed.size} new ${landed.size === 1 ? 'post' : 'posts'} added`; }
      mark();
    } catch (e) {
      if (mine !== run) return;
      if (append || quiet) { more.hidden = !next; toast(e.message, { error: true }); }
      else if (onBoard) kanban.fail(e.message, () => load());
      else list.replaceChildren(h('li', { class: 'whole' }, empty('The list did not load', e.message, h('button', { type: 'button', onclick: () => load() }, 'Try again'))));
    }
  }
  const bare = () => { table.classList.toggle('is-empty', !items.size); if (!items.size) list.replaceChildren(h('li', { class: 'whole' }, emptyState())); };
  const active = () => Object.keys(filters).filter((k) => filters[k] != null && filters[k] !== '');
  function emptyState() {
    if (active().length) return empty('Nothing fits these filters', 'Remove one or two to see more posts.', h('button', { type: 'button', onclick: clear }, 'Clear filters'));
    if (review) return empty('Nothing to check', 'Posts the system could not read with confidence will wait here for you.');
    if (now === 'favourites') return empty('No favourites yet', 'Press the star on a listing to keep it here. Only you see your favourites.');
    const opens = user.can.includes('whatsapp') || user.can.includes('whatsapp_own');
    return empty(none[0], !opens && mode === 'inbox' ? 'Posts appear here once groups are switched on.' : none[1], opens && h('a', { class: 'button', href: '#/groups' }, 'Choose groups'));
  }

  // ---- filters
  const inputs = {}; // how a saved search puts each filter back on screen
  const names = {}; // how each filter reads as a chip
  const set = (key, value) => { filters[key] = value; sync(); load(); };
  const pick = (key, options, any, label) => {
    const el = select(options, '', { 'aria-label': label, onchange: (e) => set(key, e.target.value) }, any);
    inputs[key] = (v) => { el.value = v ?? ''; }; names[key] = (v) => [...el.options].find((o) => o.value === String(v))?.textContent ?? label;
    return el;
  };
  const text = (key, label, props) => {
    const el = h('input', { type: 'text', placeholder: 'Any', onchange: (e) => set(key, e.target.value.trim()), ...props });
    inputs[key] = (v) => { el.value = v ?? ''; }; names[key] = (v) => `${label}: ${v}`;
    return el;
  };
  let typing;
  const search = h('input', { type: 'search', placeholder: phone.matches ? 'Search listings' : 'Search posts, names or numbers', 'aria-label': 'Search', enterKeyHint: 'search', oninput: (e) => { clearTimeout(typing); typing = setTimeout(() => set('q', e.target.value.trim()), 350); } });
  inputs.q = (v) => { clearTimeout(typing); search.value = v ?? ''; }; names.q = (v) => `Search: ${v}`;
  const known = h('datalist', { id: `buildings-${mode}` });
  const min = moneyInput(null, 'Lowest price'); const max = moneyInput(null, 'Highest price');
  inputs.min = (v) => min.set(Number(v) || null); inputs.max = (v) => max.set(Number(v) || null);
  names.min = (v) => `From ${rupees(Number(v))}`; names.max = (v) => `Up to ${rupees(Number(v))}`;
  const readMoney = () => { if (Number.isNaN(min.rupees) || Number.isNaN(max.rupees)) { toast('Prices must be numbers, for example 85 lakh.', { error: true }); return; } filters.min = min.rupees; set('max', max.rupees); };
  min.addEventListener('change', readMoney); max.addEventListener('change', readMoney);
  const profilePick = !review && user.can.includes('profiles') && pick('requirement', [['any', 'Matches any profile']], 'All posts', 'Matches');
  const groupPick = pick('group', [], 'Any group', 'Group');
  const assignPick = !review && pick('assigned', [['me', 'Me'], ['none', 'Nobody']], 'Anyone', 'Assigned to'); if (assignPick) { const plain = names.assigned; names.assigned = (v) => `Assigned to: ${plain(v)}`; }
  const segments = tabs ? tabBar() : null;
  const quick = [profilePick, !kind && pick('intent', INTENTS, 'All post types', 'Post type'), pick('type', TYPES, 'All properties', 'Property type')].filter(Boolean);
  const picks = h('div', { class: 'picks' }, quick);
  const grid = h('div', { class: 'filter-grid' },
    field('BHK', pick('bhk', BHKS, 'Any', 'BHK')), field('Date', pick('days', DATES, 'Any date', 'Date')), field('Building or society', text('building', 'Building', { list: known.id })), field('Location', text('location', 'Location')),
    grouped('Price from', min), grouped('Price to', max), !review && field('Assigned to', assignPick), user.can.includes('whatsapp') && field('Group', groupPick), !review && field('Status', pick('status', STATUSES, 'Any', 'Status')));
  if (kind) grid.append(h('details', { class: 'fold more-filters' }, h('summary', {}, 'Filter by deal details'), h('div', { class: 'filter-grid' }, DETAIL_PICKS.filter(([k]) => kind !== 'want' || FOR_WANTED.includes(k)).map(([k, label, options = FIELD[k].options, any = 'Any']) => { const el = pick(k, options, any, label); const plain = names[k]; names[k] = (v) => (['yes', 'no'].includes(String(v)) ? `${label}: ${plain(v)}` : plain(v)); return field(label, el); }))));
  function tabBar() {
    const buttons = tabs.map(([v, label]) => h('button', { type: 'button', 'data-intent': v, 'data-hue': HUE[v] ?? HUE[mode], onclick: () => set('intent', v) }, label, h('span', { class: 'n' })));
    const el_ = h('div', { class: 'segments', role: 'group', 'aria-label': 'Show' }, buttons);
    names.intent = (v) => tabs.find(([k]) => k === v)?.[1] ?? v;
    el_.sync = () => { if (el) el.dataset.hue = HUE[filters.intent] ?? HUE[mode]; for (const b of buttons) b.setAttribute('aria-pressed', String(b.dataset.intent === (filters.intent ?? ''))); };
    el_.count = (d) => { for (const b of buttons) { const n = d.counts.filter((c) => (b.dataset.intent ? c.intent === b.dataset.intent : tabs.some(([k]) => k === c.intent))).reduce((sum, c) => sum + c.n, 0); b.querySelector('.n').textContent = n || ''; b.title = `${n} in the last ${d.days} days`; } };
    return el_;
  }
  const panel = h('dialog', { class: 'filters', 'aria-label': 'Filters' }, h('header', { class: 'sheet-head' }, h('h2', {}, 'Filters'), h('button', { type: 'button', class: 'plain-icon', 'aria-label': 'Close filters', onclick: () => panel.close() }, icon('close'))),
    grid, h('div', { class: 'sheet-foot' }, h('button', { type: 'button', class: 'primary', onclick: () => panel.close() }, 'Show listings'), h('button', { type: 'button', onclick: () => clear() }, 'Clear all')));
  const filterN = h('span', { class: 'filter-n', hidden: true });
  const filterBtn = h('button', { type: 'button', class: 'filter-btn', 'aria-expanded': 'false', onclick: () => { if (panel.open) panel.close(); else { if (phone.matches) panel.showModal(); else panel.show(); filterBtn.setAttribute('aria-expanded', 'true'); } } }, icon('filter'), h('span', { class: 'label' }, 'Filters'), filterN);
  panel.addEventListener('close', () => { filterBtn.setAttribute('aria-expanded', 'false'); if (panel.contains(document.activeElement) || document.activeElement === document.body) filterBtn.focus(); });
  panel.addEventListener('click', (e) => { if (e.target === panel && phone.matches) panel.close(); });
  panel.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !phone.matches) panel.close(); });
  function clear() { for (const k of Object.keys(filters)) delete filters[k]; for (const put of Object.values(inputs)) put(null); saved.reset(); sync(); load(); }

  // ---- what is on, as chips, and saving it
  const chips = h('div', { class: 'chips' });
  const saved = review ? { reset() {}, fill() {}, picker: null, remove: null } : savedSearches();
  function sync() {
    const on = active().filter((k) => !(tabs && k === 'intent')); segments?.sync(); const hidden = on.filter((k) => k !== 'q').length;
    filterN.hidden = !hidden; filterN.textContent = hidden; filterBtn.setAttribute('aria-label', hidden ? `Filters, ${hidden} on` : 'Filters');
    chips.replaceChildren(...on.filter((k) => k !== 'q').map((k) => h('button', { type: 'button', class: 'chip', 'aria-label': `Remove filter: ${names[k](filters[k])}`, onclick: () => { inputs[k](null); set(k, ''); (chips.querySelector('.chip') ?? search).focus(); } }, h('span', { class: 'cut' }, names[k](filters[k])), icon('close'))),
      ...(active().length && !review ? [saved.open] : []), ...(on.length ? [h('button', { type: 'button', class: 'link', onclick: clear }, 'Clear all')] : []));
    chips.hidden = !on.length && !active().length;
    if (!review) saved.sync();
  }
  function savedSearches() {
    let all = [];
    const picker = select([], '', { class: 'saved', 'aria-label': 'Saved searches', onchange: () => {
      const s = all.find((x) => x.id === picker.value);
      if (!s) { clear(); return; }
      for (const k of Object.keys(filters)) delete filters[k];
      const { fav, kind: _, ...rest } = s.query; Object.assign(filters, rest);
      for (const [k, put] of Object.entries(inputs)) put(rest[k]);
      if (fav && now !== 'favourites') { sync(); go('favourites'); } else if (!fav && now === 'favourites') { sync(); go('list'); } else { sync(); load(); }
      if (panel.open && phone.matches) panel.close();
    } }, 'Saved searches');
    const remove = h('button', { type: 'button', class: 'link', hidden: true, onclick: async () => {
      const s = all.find((x) => x.id === picker.value);
      if (s && await act(remove, () => api(`/searches/${s.id}`, { method: 'DELETE' }), `Removed the saved search ${s.name}`)) { picker.value = ''; await fill(); }
    } }, 'Remove this saved search');
    const name = h('input', { type: 'text', maxLength: 60, required: true, placeholder: 'For example: 2 BHK Baner under 95 L', 'aria-label': 'Name for this search' });
    const saveBtn = h('button', { class: 'primary' }, 'Save');
    const form = h('form', { class: 'save-search', hidden: true, onsubmit: async (e) => {
      e.preventDefault();
      const q = Object.fromEntries(active().map((k) => [k, filters[k]])); if (now === 'favourites') q.fav = '1'; q.kind = kind;
      const r = await act(saveBtn, () => api('/searches', { method: 'POST', body: { name: name.value, query: q } }), `Saved as ${name.value}`);
      if (r) { form.hidden = true; await fill(); picker.value = r.id; syncOwn(); }
    } }, name, saveBtn, h('button', { type: 'button', onclick: () => { form.hidden = true; } }, 'Cancel'));
    const open = h('button', { type: 'button', class: 'link', onclick: () => { form.hidden = false; name.value = all.find((s) => s.id === picker.value)?.name ?? ''; name.focus(); } }, 'Save this search');
    const syncOwn = () => { remove.hidden = !picker.value; if (!active().length) form.hidden = true; };
    async function fill() {
      try { all = (await api('/searches')).searches.filter((s) => (s.query.kind ?? 'offer') === kind); } catch { return; }
      const v = picker.value;
      picker.replaceChildren(h('option', { value: '' }, all.length ? 'Saved searches' : 'No saved searches'), ...all.map((s) => h('option', { value: s.id }, s.name)));
      picker.value = all.some((s) => s.id === v) ? v : '';
      syncOwn();
    }
    return { picker, remove, form, open, fill, sync: syncOwn, reset: () => { picker.value = ''; } };
  }

  // ---- header
  const csv = user.can.includes('export') && h('button', { type: 'button', class: 'csv', onclick: () => act(csv, () => downloadCsv(query(), `plusonedeal-${name.toLowerCase()}-${new Date().toLocaleDateString('en-CA')}.csv`), 'CSV downloaded') }, icon('download'), 'Download CSV');
  const toggle = !review && h('nav', { class: 'views', 'aria-label': 'View' }, VIEWS.map(([key, label, i]) => h('a', { href: `#/${mode}/${key}`, 'data-view': key, 'aria-label': label }, icon(i), h('span', {}, label))));
  const title = h('div', { class: 'title-row' }, brandMark(), h('h1', {}, name));
  const bar = h('div', { class: 'bar' }, h('div', { class: 'bar-main' }, h('div', { class: 'search' }, icon('search'), search), picks, filterBtn, saved.picker), panel, chips, saved.remove, saved.form, known);
  const body = h('div', { class: 'list-body' });
  const el = h('section', { class: 'list-pane', 'data-hue': HUE[mode] }, h('header', { class: 'list-head' }, title, toggle, csv, mode === 'inbox' && user.can.includes('edit') && h('a', { class: 'button add', href: '#/add', 'aria-label': 'Add a listing' }, icon('plus'), h('span', {}, 'Add')), orb(), intro && h('p', {}, intro)), segments, bar, fresh, said, first, body);
  function place() { // on a phone every filter lives in the sheet; on a desktop the common ones stay in view
    if (phone.matches) { grid.prepend(picks); if (saved.picker) grid.prepend(saved.picker); if (csv) grid.append(csv); }
    else { filterBtn.before(picks); if (saved.picker) filterBtn.after(saved.picker); if (csv) (toggle || title).after(csv); }
    search.placeholder = phone.matches ? 'Search listings' : 'Search posts, names or numbers';
    if (panel.open) panel.close();
  }
  phone.addEventListener('change', place);

  const go = (view_) => { window.location.hash = `#/${mode}/${view_}`; };
  function show(v) {
    now = v; el.dataset.view = v;
    if (!review) { try { localStorage.setItem('view', v); } catch { /* private window: the board opens next time */ } toggle.querySelectorAll('a').forEach((a) => (a.dataset.view === v ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'))); }
    body.replaceChildren(...(v === 'board' ? [kanban.el] : [table, more]));
    items.clear(); scrollTop = 0; pageTop = 0;
    load();
  }

  async function fillPicks() {
    const add = (sel, options, key) => { sel.querySelectorAll('[data-dyn]').forEach((o) => o.remove()); sel.append(...options.map(([k, l]) => h('option', { value: k, 'data-dyn': '' }, l))); sel.value = filters[key] ?? ''; };
    const jobs = [saved.fill()];
    if (!known.children.length) api('/buildings').then((d) => known.replaceChildren(...d.buildings.map((b) => h('option', { value: b.name })))).catch(() => {});
    if (profilePick) jobs.push(api('/requirements').then((d) => add(profilePick, d.requirements.filter((r) => r.active).map((r) => [r.id, `Matches ${r.name}`]), 'requirement')).catch(() => {}));
    if (assignPick) jobs.push(api('/team').then((d) => add(assignPick, d.people.filter((x) => x.id !== user.id).map((x) => [x.id, x.name]), 'assigned')).catch(() => {}));
    if (user.can.includes('whatsapp')) jobs.push(api('/groups').then((d) => add(groupPick, d.groups.map((g) => [g.jid, g.name]), 'group')).catch(() => {}));
    if (segments) api('/overview').then((d) => segments.count(d)).catch(() => {});
    await Promise.all(jobs); sync();
  }
  const openId = () => /^#\/listing\/(.+)$/.exec(window.location.hash)?.[1];
  const mark = () => { const id = openId(); for (const [k, { node }] of items) node.classList.toggle('open', k === id); kanban?.mark(id); };
  let picksAt = 0;
  /** Filters that came with the address, for example from the overview. They replace what was on. */
  function use(p) { for (const k of Object.keys(filters)) delete filters[k]; for (const put of Object.values(inputs)) put(null); saved.reset(); for (const [k, v] of p) if (names[k]) { filters[k] = v; inputs[k]?.(v); } sync(); }
  function wake(v, p) {
    if (p) { use(p); show(v ?? now); }
    else if (v && v !== now) show(v);
    else if (stale) load({ quiet: true });
    mark();
    if (openId() && panel.open) panel.close();
    if (Date.now() - picksAt > 60000) { picksAt = Date.now(); fillPicks(); }
    if (Date.now() - checkedAt > 60000) check();
    requestAnimationFrame(() => { if (el.clientHeight) { el.scrollTop = scrollTop; if (now === 'board') kanban.restore(); if (phone.matches || pageTop) window.scrollTo(0, pageTop); } });
  }
  el.addEventListener('scroll', () => { if (el.clientHeight) scrollTop = el.scrollTop; }, { passive: true });
  async function check() {
    if (document.hidden || !el.isConnected || !el.clientHeight || document.body.classList.contains('dragging')) return;
    checkedAt = Date.now(); const mine = run;
    try {
      const { fresh: ids } = await api(`/listings?${query({ peek: 1, after: top ? `${top.firstSeenAt}_${top.id}` : undefined })}`);
      if (mine !== run || !ids.length) return;
      // Someone at the top of the list, not in the middle of something, gets the new posts at once. Anyone else is asked.
      const at = document.activeElement; const occupied = (body.contains(at) && at.matches('select, input, textarea, button')) || panel.open || el.scrollTop > 40 || window.scrollY > 40 || (now === 'board' && !kanban.atTop());
      if (!occupied) { load({ quiet: true, landed: new Set(ids) }); return; }
      waiting = new Set(ids); fresh.textContent = `${ids.length >= 50 ? '50 or more' : ids.length} new ${ids.length === 1 ? 'post' : 'posts'}. Show ${ids.length === 1 ? 'it' : 'them'}`; if (fresh.hidden) said.textContent = fresh.textContent; fresh.hidden = false;
    } catch { /* the next check will try again */ }
  }
  window.addEventListener('newest', check); // the menu asks every 15 seconds whether anything is new

  // A listing changed here or in the open listing beside this one.
  const changed = ({ detail: d }) => {
    if (d.reload) picksAt = 0; // profile and group names may have changed too
    if (d.saved && !d.reload) return;
    
    let known_ = true;
    if (now === 'board') known_ = kanban.apply(d);
    else {
      const id = d.id ?? d.listing?.id; const at = items.get(id);
      if (at && (d.gone || (d.favourite === false && now === 'favourites'))) { at.node.remove(); items.delete(id); bare(); }
      else if (at && d.favourite !== undefined) at.l.favourite = d.favourite;
      if (at && !d.gone && items.has(id)) { const l = { ...at.l, ...d.listing }; const beside = d.favourite !== undefined && at.node.contains(document.activeElement); if (!beside) items.set(id, { l, node: swap(at.node, row(l, { review, user })) }); mark(); }
      else if (!at && d.favourite && now === 'favourites') known_ = false;
    }
    if (d.reload || !known_) { if (el.clientHeight && !kanban?.busy()) load({ quiet: true }); else stale = true; }
  };
  window.addEventListener('listing', changed);

  cache.set(mode, { el, wake, keep: () => { pageTop = window.scrollY; }, close: () => { window.removeEventListener('newest', check); window.removeEventListener('listing', changed); phone.removeEventListener('change', place); } });
  place(); sync();
  if (preset) use(preset);
  show(review ? 'list' : view ?? 'board');
  picksAt = Date.now(); fillPicks();
  return el;
}

/** Which view "Listings" opens in: the one used last. */
export const lastView = () => (VIEWS.some(([v]) => v === remembered()) ? remembered() : 'board');
/** Before another screen covers the list, remember how far down the page it was. */
export const keepPlace = (mode) => cache.get(mode)?.keep();
export const forgetLists = () => { for (const c of cache.values()) c.close(); cache.clear(); };
