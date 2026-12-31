import { STATUSES, act, api, empty, h } from '../lib.js';
import { stageIcon } from '../icons.js';
import { moveTo } from '../pipeline.js';
import { dragCards } from '../drag.js';
import { boardCard, skeleton, swap } from './cards.js';

/** Six columns, one per status. `query()` gives the filters that are on right now. */
export function board({ query, user }) {
  let limit = 100;
  const spots = { left: 0 }; // where the person had scrolled to, because hiding the board forgets it
  const cols = STATUSES.map(([status]) => {
    const list = h('ul', { class: 'kcol-list' }); const n = h('span', { class: 'kcol-n' }); const tabN = h('span', { class: 'n' });
    const more = h('button', { type: 'button', class: 'more', hidden: true }, 'Show older');
    const tab = h('button', { type: 'button', class: 'ktab', 'data-drop': status, onclick: () => c.el.scrollIntoView({ inline: 'start', block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }) }, stageIcon(status), tabN);
    const c = { status, list, n, tab, tabN, more, count: 0, next: null, items: new Map(), top: 0,
      el: h('section', { class: 'kcol', 'data-drop': status, 'aria-label': status }, h('header', { class: 'kcol-head' }, stageIcon(status), h('h2', {}, status), n), h('div', { class: 'kcol-scroll' }, list, more)) };
    more.addEventListener('click', () => act(more, async () => {
      const q = new URLSearchParams(query()); q.set('status', status); q.set('cursor', c.next);
      const d = await api(`/listings?${q}`); c.next = d.next; add(c, d.listings); draw(c);
    }));
    c.el.querySelector('.kcol-scroll').addEventListener('scroll', (e) => { if (e.target.clientHeight) c.top = e.target.scrollTop; });
    return c;
  });
  const track = h('div', { class: 'board', tabIndex: -1 }, cols.map((c) => c.el));
  const tabs = h('div', { class: 'ktabs', role: 'group', 'aria-label': 'Go to a stage' }, cols.map((c) => c.tab));
  const el = h('div', { class: 'board-view' }, tabs, track, user.can.includes('edit') && h('p', { class: 'board-hint hint' }, h('span', { class: 'for-mouse' }, 'Drag a card to another column, or use the status menu on it.'), h('span', { class: 'for-touch' }, 'Hold a card, then drag it to another stage. Or use the status menu on it.')));

  const showCount = (c) => (c.count >= limit ? `${limit - 1}+` : String(c.count));
  function draw(c) {
    const count = showCount(c);
    c.n.textContent = count; c.tabN.textContent = count; c.tab.setAttribute('aria-label', `${c.status}, ${count}`);
    c.more.hidden = !c.next;
    if (!c.items.size) c.list.replaceChildren(h('li', { class: 'kcol-empty' }, c.count ? 'More cards are below' : c.status === 'New' ? 'New posts land here' : 'Nothing here yet'));
    else c.list.querySelector('.kcol-empty, .bones')?.remove();
  }
  function add(c, listings) { for (const l of listings) { if (c.items.has(l.id)) continue; const node = boardCard(l, user); c.items.set(l.id, { l, node }); c.list.append(node); } }
  const newest = (a, b) => b.l.firstSeenAt - a.l.firstSeenAt || (a.l.id < b.l.id ? 1 : -1);
  const find = (id) => { for (const c of cols) if (c.items.has(id)) return { c, item: c.items.get(id) }; return null; };
  const bump = (c, by) => { if (c.count < limit || by < 0 && !c.next) c.count += by; };

  function take(c, item) { // put one card where its date says it belongs
    c.items.set(item.l.id, item);
    const order = [...c.items.values()].sort(newest); const after = order[order.indexOf(item) + 1];
    c.list.insertBefore(item.node, after?.node ?? null);
  }
  /** One listing changed somewhere. Returns false when the board cannot tell where it belongs and should load again. */
  function apply({ listing, id = listing?.id, favourite, gone }) {
    const at = find(id);
    if (!at) return !listing;
    const { c, item } = at;
    if (gone) { item.node.remove(); c.items.delete(id); bump(c, -1); draw(c); return true; }
    const l = favourite === undefined ? { ...item.l, ...listing } : { ...item.l, favourite };
    const to = cols.find((x) => x.status === l.status);
    if (favourite !== undefined && item.node.contains(document.activeElement)) { item.l.favourite = favourite; return true; }
    const focused = item.node.contains(document.activeElement);
    const fresh = { l, node: boardCard(l, user) };
    if (to === c) { swap(item.node, fresh.node); c.items.set(id, fresh); return true; }
    item.node.remove(); c.items.delete(id); bump(c, -1); draw(c);
    if (to.el.hidden) return true;
    bump(to, 1); take(to, fresh); draw(to); fresh.node.classList.add('landed');
    if (focused) { fresh.node.querySelector('select').focus({ preventScroll: true }); fresh.node.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
    return true;
  }

  if (user.can.includes('edit')) dragCards(el, track, {
    labelFor: () => 'Drop on another stage',
    onDrop: (id, status) => { const at = find(id); if (at) moveTo(at.item.l, status); },
  });

  let raf;
  track.addEventListener('scroll', () => { if (track.clientWidth) spots.left = track.scrollLeft; cancelAnimationFrame(raf); raf = requestAnimationFrame(here); }, { passive: true });
  function here() { // which column the phone is showing
    const shown = cols.filter((c) => !c.el.hidden); const left = track.getBoundingClientRect().left;
    const end = track.scrollLeft + track.clientWidth >= track.scrollWidth - 4 && track.scrollLeft > 0;
    const now = end ? shown.at(-1) : shown.reduce((a, b) => (Math.abs(b.el.getBoundingClientRect().left - left) < Math.abs(a.el.getBoundingClientRect().left - left) ? b : a), shown[0]);
    for (const c of cols) c.tab.setAttribute('aria-current', String(c === now));
  }

  return {
    el, apply,
    busy: () => document.body.classList.contains('dragging'),
    nodeOf: (id) => cols.map((c) => c.items.get(id)?.node).find(Boolean),
    atTop: () => cols[0].el.querySelector('.kcol-scroll').scrollTop < 40,
    size: () => cols.reduce((n, c) => n + c.count, 0),
    wait() { for (const c of cols) { c.items.clear(); c.more.hidden = true; c.n.textContent = ''; c.tabN.textContent = ''; c.list.replaceChildren(...skeleton(c.status === 'New' ? 3 : 1, 'kcard')); } },
    async fetch() { return api(`/listings/board?${query()}`); },
    show(d) {
      limit = d.countLimit;
      for (const c of cols) {
        const data = d.columns.find((x) => x.status === c.status);
        c.el.hidden = c.tab.hidden = !data;
        c.items.clear(); c.list.replaceChildren(); c.next = data?.next ?? null; c.count = data?.count ?? 0;
        if (data) add(c, data.listings);
        draw(c);
      }
      here();
      return d.columns.flatMap((c) => c.listings).sort((a, b) => b.firstSeenAt - a.firstSeenAt || (a.id < b.id ? 1 : -1))[0] ?? null;
    },
    fail(message, again) { for (const c of cols) { c.items.clear(); c.list.replaceChildren(); } cols[0].list.replaceChildren(h('li', {}, empty('The board did not load', message, h('button', { type: 'button', onclick: again }, 'Try again')))); },
    restore() { track.scrollLeft = spots.left; for (const c of cols) c.el.querySelector('.kcol-scroll').scrollTop = c.top; here(); },
    mark(id) { for (const c of cols) for (const [k, { node }] of c.items) node.classList.toggle('open', k === id); },
  };
}
