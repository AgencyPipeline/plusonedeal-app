// The first screen: the street of categories, what needs doing, and charts of the last 30 days.
import { STATUSES, TYPES, api, empty, h, labelOf, loading } from '../lib.js';
import { icon, mark, stageIcon } from '../icons.js';
import { bars, columns } from './charts.js';
import { perWindow, street } from './skyline.js';

// [post type, label, list, colour, roof, in a sentence]
const CATEGORIES = [['sale', 'For sale', 'inbox', 'sale', 'tank', 'for sale'], ['rent', 'For rent', 'inbox', 'rent', 'dish', 'for rent'], ['buy_requirement', 'Buyers', 'wanted', 'buyer', 'gable', 'buyers looking'], ['rent_requirement', 'Tenants', 'wanted', 'tenant', 'garden', 'tenants looking']];
const LIGHTS = [['new', 'New', ['New']], ['busy', 'Being worked on', ['Shortlisted', 'Contacted', 'Visit Scheduled']], ['closed', 'Closed', ['Closed']], ['shut', 'Rejected', ['Rejected']]];
const DAY = 86400000;
const upTo = (n, limit) => (n >= limit ? `${limit - 1}+` : String(n));

/** Large and first until this person's own number is linked. */
function connect({ server, accounts }) {
  const mine = accounts.filter((a) => a.mine && a.linked); if (mine.length) return null;
  return h('section', { class: 'connect', 'data-hue': 'tenant' }, h('div', {}, h('h2', {}, 'Connect your WhatsApp'), h('p', {}, 'Property posts from the groups you choose come in here by themselves. Scan a QR code or type a short code on your phone. PlusOneDeal only reads and never sends.'),
    !server?.online && h('p', {}, server ? 'The WhatsApp server is not answering right now, so linking has to wait.' : 'The WhatsApp server is still being set up. Linking opens as soon as it is ready.')), h('a', { class: 'button big', href: '#/whatsapp' }, icon('phone'), 'Connect WhatsApp'));
}

/** Thirty days, oldest first, with the days nobody posted. */
function byDay(d, shown) {
  const on = (day, options) => new Date(day * DAY).toLocaleDateString('en-IN', { timeZone: 'UTC', ...options });
  return Array.from({ length: d.days }, (_, i) => { const day = d.today0 - (d.days - 1 - i); return { label: on(day, { day: 'numeric', month: 'short' }), long: on(day, { weekday: 'long', day: 'numeric', month: 'long' }), parts: Object.fromEntries(shown.map(([intent, , , hue]) => [hue, d.daily.find((x) => x.day === day && x.intent === intent)?.n ?? 0])) }; });
}

export function overview({ user, unread, whatsapp }) {
  const el = h('div', { class: 'overview' }, loading()); const may = (p) => user.can.includes(p);
  const load = async () => {
    let d;
    try { d = await api(`/overview?charts=1&tz=${-new Date().getTimezoneOffset()}`); } catch (e) { el.replaceChildren(empty('The overview did not load', e.message, h('button', { type: 'button', onclick: load }, 'Try again'))); return; }
    const count = (intent, status) => d.counts.filter((c) => c.intent === intent && (!status || c.status === status)).reduce((n, c) => n + c.n, 0);
    const todo = [
      [d.own, 'listings on your plate', 'listing on your plate', '#/inbox/board?assigned=me', 'person', 'sale'],
      [d.review, 'posts to check', 'post to check', '#/review', 'check', 'check'], [unread, 'new matches', 'new match', '#/alerts', 'bell', 'rent'],
      [d.stale, 'listings to confirm again', 'listing to confirm again', '#/inbox/list?age=stale', 'phone', 'invest'], [d.distress, 'new distress sales', 'new distress sale', '#/inbox/list?distress=yes&status=New', 'target', 'buyer'],
    ].filter(([n]) => n > 0);
    const shown = CATEGORIES.filter(([, , list]) => may(list === 'inbox' ? 'listings' : 'requirements')); const any = shown.some(([intent]) => count(intent));
    const each = perWindow(shown.map(([intent]) => count(intent)));
    const windows = (intent) => LIGHTS.flatMap(([light, , stages]) => Array(Math.ceil(stages.reduce((sum, s) => sum + count(intent, s), 0) / each)).fill(light));
    el.replaceChildren(
      street({ head: h('div', { class: 'street-head' }, h('div', { class: 'title-row' }, mark(), h('h1', {}, 'Overview')),
        h('p', {}, any ? `Your last ${d.days} days. Each window is ${each === 1 ? 'one post' : `up to ${each} posts`}.` : 'A window lights up for every property post that arrives.'),
        h('ul', { class: 'lights' }, LIGHTS.map(([k, label]) => h('li', {}, h('span', { class: `pane pane-${k}`, 'aria-hidden': 'true' }), label))),
        may('edit') && h('a', { class: 'button', href: '#/add' }, icon('plus'), 'Add a listing')),
      towers: shown.map(([intent, label, list, key, roof, words]) => ({ key, roof, windows: windows(intent), href: `#/${list}/board?intent=${intent}`, sign: [h('strong', {}, count(intent)), h('span', { 'aria-hidden': 'true' }, label), h('span', { class: 'sr' }, words)] })) }),
      h('div', { class: 'page' }, (may('whatsapp_own') || may('whatsapp')) && connect(whatsapp),
        h('section', {}, h('h2', {}, 'To do'), todo.length ? h('ul', { class: 'todo' }, todo.map(([n, many, one, href, i, hue]) => h('li', {}, h('a', { href, 'data-hue': hue }, h('strong', {}, upTo(n, d.limit)), h('span', {}, n === 1 ? one : many), icon(i))))) : h('p', { class: 'hint' }, any ? 'Nothing is waiting for you.' : 'Nothing yet. Posts appear once WhatsApp groups are switched on, or add a listing by hand.')),
        h('div', { class: 'charts' },
          h('section', { class: 'chart chart-wide' }, h('h2', {}, 'Posts a day'), any ? columns(byDay(d, shown), shown.map(([, label, , key]) => [key, label])) : h('p', { class: 'chart-none' }, 'The chart starts with your first post.')),
          h('section', { class: 'chart', 'data-hue': 'sale' }, h('h2', {}, 'Busiest localities'), d.places.length ? bars(d.places.map((p) => ({ ...p, href: may('listings') ? `#/inbox/list?location=${encodeURIComponent(p.name)}` : null }))) : h('p', { class: 'chart-none' }, 'No locality has been named yet.')),
          h('section', { class: 'chart', 'data-hue': 'tenant' }, h('h2', {}, 'Kinds of property'), d.types.length ? bars(d.types.map((t) => ({ name: labelOf(TYPES, t.name) || t.name, n: t.n, href: may('listings') ? `#/inbox/list?type=${t.name}` : null }))) : h('p', { class: 'chart-none' }, 'No property has been read yet.'))),
        h('section', {}, h('h2', {}, 'Where they stand'), h('div', { class: 'cats' }, shown.map(([intent, label, list, key]) => {
          const total = count(intent); const today = d.today[intent] ?? 0;
          return h('article', { class: 'cat', 'data-hue': key }, h('header', {}, h('h3', {}, h('a', { href: `#/${list}/board?intent=${intent}` }, label)), h('strong', {}, total), h('p', {}, today ? `${today} in the last 24 hours` : 'None in the last 24 hours')),
            h('ul', {}, STATUSES.map(([s]) => { const n = count(intent, s); return h('li', {}, h('a', { href: `#/${list}/list?intent=${intent}&status=${encodeURIComponent(s)}` }, stageIcon(s), h('span', {}, s), h('span', { class: 'n' }, n), h('span', { class: 'cat-bar', 'aria-hidden': 'true' }, bar(total ? n / total : 0)))); })));
        }))),
        h('p', { class: 'hint plus' }, 'A closed deal often leads to the next one. Ask the client who else they know who wants to buy, sell, rent or invest.')));
  };
  load();
  window.addEventListener('newest', function fresh() { if (!el.isConnected) window.removeEventListener('newest', fresh); else if (!el.contains(document.activeElement)) load(); });
  return el;
}
function bar(share) { const el = h('span'); el.style.width = `${Math.round(share * 100)}%`; return el; }
