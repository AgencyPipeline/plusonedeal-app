// The first screen: what needs doing, then each category with its stages.
import { STATUSES, api, empty, h, loading, page } from '../lib.js';
import { icon, stageIcon } from '../icons.js';

const CATEGORIES = [['sale', 'For sale', 'inbox'], ['rent', 'For rent', 'inbox'], ['buy_requirement', 'Buyers looking', 'wanted'], ['rent_requirement', 'Tenants looking', 'wanted']];
const upTo = (n, limit) => (n >= limit ? `${limit - 1}+` : String(n));

/** Large and first until this person's own number is linked. */
function connect({ server, accounts }) {
  const mine = accounts.filter((a) => a.mine && a.linked); if (mine.length) return null;
  return h('section', { class: 'connect' }, h('div', {}, h('h2', {}, 'Connect your WhatsApp'), h('p', {}, 'Property posts from the groups you choose come in here by themselves. Scan a QR code or type a short code on your phone. PlusOneDeal only reads and never sends.'),
    !server?.online && h('p', { class: 'hint' }, server ? 'The WhatsApp server is not answering right now, so linking has to wait.' : 'The WhatsApp server is still being set up. Linking opens as soon as it is ready.')), h('a', { class: 'button primary big', href: '#/whatsapp' }, icon('phone'), 'Connect WhatsApp'));
}

export function overview({ user, unread, whatsapp }) {
  const el = h('div', {}, loading());
  const load = async () => {
    let d;
    try { d = await api('/overview'); } catch (e) { el.replaceChildren(empty('The overview did not load', e.message, h('button', { type: 'button', onclick: load }, 'Try again'))); return; }
    const count = (intent, status) => d.counts.filter((c) => c.intent === intent && (!status || c.status === status)).reduce((n, c) => n + c.n, 0);
    const todo = [
      [d.own, 'listings on your plate', 'listing on your plate', '#/inbox/board?assigned=me', 'person'],
      [d.review, 'posts to check', 'post to check', '#/review', 'check'], [unread, 'new matches', 'new match', '#/alerts', 'bell'],
      [d.stale, 'listings to confirm again', 'listing to confirm again', '#/inbox/list?age=stale', 'phone'], [d.distress, 'new distress sales', 'new distress sale', '#/inbox/list?distress=yes&status=New', 'target'],
    ].filter(([n]) => n > 0);
    const any = d.counts.length > 0;
    el.replaceChildren(
      h('section', {}, h('h2', {}, 'To do'), todo.length ? h('ul', { class: 'todo' }, todo.map(([n, many, one, href, i]) => h('li', {}, h('a', { href }, icon(i), h('strong', {}, upTo(n, d.limit)), h('span', {}, n === 1 ? one : many))))) : h('p', { class: 'hint' }, any ? 'Nothing is waiting for you.' : 'Nothing yet. Posts appear once WhatsApp groups are switched on, or add a listing by hand.')),
      h('section', {}, h('h2', {}, `Last ${d.days} days`), h('div', { class: 'cats' }, CATEGORIES.filter(([, , list]) => user.can.includes(list === 'inbox' ? 'listings' : 'requirements')).map(([intent, label, list]) => {
        const total = count(intent); const today = d.today[intent] ?? 0;
        return h('article', { class: `cat cat-${intent}` }, h('header', {}, h('h3', {}, h('a', { href: `#/${list}/board?intent=${intent}` }, label)), h('strong', { class: 'cat-n' }, total), h('span', { class: 'hint' }, today ? `${today} in the last 24 hours` : 'None in the last 24 hours')),
          h('ul', {}, STATUSES.map(([s]) => { const n = count(intent, s); return h('li', {}, h('a', { href: `#/${list}/list?intent=${intent}&status=${encodeURIComponent(s)}` }, stageIcon(s), h('span', {}, s), h('span', { class: 'n' }, n)), h('span', { class: 'cat-bar', 'aria-hidden': 'true' }, bar(total ? n / total : 0))); })));
      }))),
      h('p', { class: 'hint plus' }, 'A closed deal often leads to the next one. Ask the client who else they know who wants to buy, sell, rent or invest.'));
  };
  load();
  return page('Overview', null, (user.can.includes('whatsapp_own') || user.can.includes('whatsapp')) && connect(whatsapp), el, user.can.includes('edit') && h('p', { class: 'actions' }, h('a', { class: 'button', href: '#/add' }, 'Add a listing')));
}
function bar(share) { const el = h('span'); el.style.width = `${Math.round(share * 100)}%`; return el; }
