import { api, ago, empty, forget, fullTime, h, toast } from './lib.js';
import { login } from './views/login.js';
import { icon, mark } from './icons.js';
import { LISTS, forgetLists, inbox, keepPlace, lastView } from './views/inbox.js';
import { overview } from './views/overview.js';
import { calculators } from './views/calculators.js';
import { addListing } from './views/details.js';
import { listing } from './views/listing.js';
import { jodi } from './views/jodi.js';
import { group, poster, tracking } from './views/tracking.js';
import { importer } from './views/import.js';
import { whatsapp } from './views/whatsapp.js';
import { alerts, deleted, profiles, setAside } from './views/manage.js';
import { groups } from './views/groups.js';
import { API } from './config.js';
import { activity, people } from './views/people.js';
import { saveTheme, themePicker } from './views/skyline.js';

const app = document.getElementById('app');
let lastList = 'inbox';
let me = null;
let shell = null;
const can = (p) => p === 'jodi' ? can('listings') && can('requirements') :  p == null || [p].flat().some((x) => me.user.can.includes(x));
const WA = ['whatsapp', 'whatsapp_own'];
let split = null; // the list with the open listing beside it; kept while moving between listings

const NAV = [
  ['overview', 'Overview', () => 0, null, 'home'], ['whatsapp', 'Connect WhatsApp', () => 0, WA, 'phone'], ['groups', 'Groups & Chats', () => 0, WA, 'groups'], ['inbox', 'Listings', () => 0, 'listings', 'board'], ['wanted', 'Requirements', () => 0, 'requirements', 'wanted'], ['tracking', 'Post tracking', () => 0, 'listings', 'track'], ['jodi', 'Jodi', () => 0, 'jodi', 'pair'], ['investors', 'Investors', () => 0, 'investors', 'yield'], ['review', 'To check', () => me.review, 'review', 'check'], ['alerts', 'Alerts', () => me.unread, null, 'bell'], ['profiles', 'Profiles', () => 0, 'profiles', 'target'], ['calculators', 'Calculators', () => 0, null, 'calc'],
  ['import', 'Import a file', () => 0, 'import', 'upload'], ['set-aside', 'Set aside', () => 0, 'review', 'aside'], ['deleted', 'Deleted', () => 0, 'deleted', 'trash'], ['people', 'People', () => 0, 'users', 'person'], ['activity', 'Activity', () => 0, 'activity', 'clock'],
];
// Every screen has its own colour, in the menu and across its top.
const PART_OF = { poster: 'tracking', group: 'tracking', lead: 'leads', 'lead-add': 'leads' }; // screens opened from a menu line keep it marked
const HUE = { tracking: 'buyer', overview: 'sale', whatsapp: 'tenant', groups: 'tenant', inbox: 'sale', wanted: 'buyer', jodi: 'rent', import: 'invest', investors: 'invest', review: 'check', alerts: 'rent', profiles: 'invest', calculators: 'buyer', people: 'rent', add: 'sale' };
/** These sit in the phone's bottom bar, the rest under More. Connect WhatsApp is always there, and fixed at the foot of the menu on a computer. */
const onPhone = () => ['overview', 'inbox', can(WA) ? 'whatsapp' : 'wanted', 'alerts'];

function buildShell() {
  const nav = h('nav', { 'aria-label': 'Main' });
  const notice = h('div', { class: 'notice', role: 'alert', hidden: true });
  const main = h('main', { id: 'main' });
  const out = () => h('button', { type: 'button', class: 'nav-item', onclick: async () => { sheet.close(); try { await api('/auth/logout', { method: 'POST' }); } catch (e) { toast(`You are still logged in. ${e.message}`, { error: true }); return; } forget(); me = null; window.history.replaceState(null, '', '#/overview'); start(); } }, icon('logout'), 'Log out');
  const bottom = h('nav', { class: 'bottom', 'aria-label': 'Main' });
  const rest = h('div', { class: 'sheet-links' }); const links = [h('div'), h('div')];
  const sheet = h('dialog', { class: 'sheet', 'aria-label': 'More' }, h('header', { class: 'sheet-head' }, h('h2', {}, me.user.name), h('button', { type: 'button', class: 'plain-icon', 'aria-label': 'Close', onclick: () => sheet.close() }, icon('close'))), links[0], themePicker(), rest, out(), h('p', { class: 'sheet-brand' }, mark(), 'PlusOneDeal'));
  sheet.addEventListener('click', (e) => { if (e.target === sheet || e.target.closest('a')) sheet.close(); });
  const el = h('div', { class: 'shell' }, h('aside', {}, h('a', { class: 'brand', href: '#/overview' }, mark(), 'PlusOneDeal'), nav, h('div', { class: 'who' }, links[1], themePicker(), h('span', {}, me.user.name), out())), h('div', { class: 'content' }, notice, main), bottom, sheet);
  return { el, nav, notice, main, bottom, rest, sheet, links };
}

function drawChrome() {
  const here = route().name;
  const mine = NAV.filter((n) => can(n[3]));
  const at = PART_OF[here] ?? here; shell.main.dataset.hue = HUE[here === 'listing' ? lastList : at] ?? 'plain';
  const isHere = (key) => key === at || (here === 'listing' && key === lastList);
  const link = ([key, label, count, , i]) => {
    const n = count();
    return h('a', { class: 'nav-item', 'data-hue': HUE[key] ?? 'plain', href: `#/${key}`, 'aria-current': isHere(key) ? 'page' : null }, icon(i), h('span', {}, label), n > 0 && h('span', { class: 'count' }, n > 99 ? '99+' : n));
  };
  const bar = onPhone(); const rest = mine.filter(([key]) => !bar.includes(key)); const waiting = rest.reduce((n, [, , count]) => n + count(), 0);
  shell.nav.replaceChildren(...mine.filter(([key]) => key !== 'whatsapp').map(link));
  shell.rest.replaceChildren(...rest.map(link));
  shell.bottom.replaceChildren(...bar.map((key) => mine.find((n) => n[0] === key)).filter(Boolean).map((n) => link(n[0] === 'whatsapp' ? ['whatsapp', 'WhatsApp', ...n.slice(2)] : n)), h('button', { type: 'button', class: 'nav-item', 'aria-haspopup': 'dialog', 'aria-current': rest.some(([key]) => isHere(key)) ? 'page' : null, onclick: () => shell.sheet.showModal() }, icon('more'), h('span', {}, 'More'), waiting > 0 && h('span', { class: 'count' }, waiting > 99 ? '99+' : waiting)));
  const { server: b, accounts, linked, connected } = me.whatsapp; const opens = can(WA);
  const lost = accounts.filter((a) => a.linked && !a.unlinking && ['logged_out', 'not_paired', 'blocked'].includes(a.state)); const first = lost.find((a) => a.mine) ?? lost[0];
  // [short state, tone, banner]. No banner while things are fine or repairing themselves.
  const [label, tone, wa] = !b ? ['not set up', 'off', 'WhatsApp is not set up yet. Posts will arrive once the server is ready and a number is linked.']
    : !b.online ? ['server quiet', 'bad', `New posts are not arriving. The WhatsApp server last answered ${ago(b.lastSeenAt)}.`]
      : !linked ? ['not linked', 'off', 'No WhatsApp is linked yet, so no posts can arrive.']
        : [linked === 1 ? (connected ? 'connected' : first ? 'logged out' : 'reconnecting') : `${connected} of ${linked} connected`, first ? 'bad' : connected === linked ? 'good' : 'wait',
          !first ? null : lost.length > 1 ? `${lost.length} WhatsApp numbers are logged out, so their new posts are not arriving.` : first.state === 'blocked' ? `WhatsApp refused the connection of ${first.mine ? 'your number' : first.label}. Check the phone for a message from WhatsApp.` : first.mine ? 'Your WhatsApp is logged out, so its new posts are not arriving. Kindly connect it again.' : `${first.label}'s WhatsApp is logged out, so its new posts are not arriving.`];
  const dead = accounts.reduce((n, a) => n + a.deadLetters, 0);
  const problem = (tone === 'off' && here === 'overview' ? null : wa) ?? (dead > 0 && can('users') ? `${dead} messages could not be delivered and are kept on the server. Ask the operator to look.` : null)
    ?? (me.failedAlerts > 0 ? 'Some of your alerts could not be sent. Check Telegram and email under Alerts.' : null);
  shell.bottom.querySelector('a[href="#/whatsapp"]')?.append(h('span', { class: `dot dot-${tone}` }), h('span', { class: 'sr' }, label));
  for (const slot of shell.links) slot.replaceChildren(h(opens ? 'a' : 'span', { class: 'connect-item', 'data-hue': 'tenant', ...(opens ? { href: '#/whatsapp', 'aria-current': here === 'whatsapp' ? 'page' : null } : {}) }, h('span', { class: 'connect-icon' }, icon('phone'), h('span', { class: `dot dot-${tone}` })), h('span', { class: 'connect-text' }, h('b', {}, opens ? 'Connect WhatsApp' : 'WhatsApp'), h('span', {}, label[0].toUpperCase() + label.slice(1)))), me.newest && h('span', { class: 'last-post', title: fullTime(me.newest.at) }, h('span', { class: 'live-dot', 'aria-hidden': 'true' }), `Last post ${ago(me.newest.at)}`));
  shell.notice.hidden = !problem;
  shell.notice.replaceChildren(h('span', {}, problem ?? ''), ...(wa && opens && here !== 'whatsapp' ? [h('a', { href: '#/whatsapp' }, b?.online ? 'Connect WhatsApp' : 'See details')] : []));
}

function route() {
  const [, name = 'overview', id, search = ''] = /^#\/([a-z-]+)(?:\/([\w-]+))?(?:\?(.*))?/.exec(window.location.hash) ?? [];
  return { name, id, query: new URLSearchParams(search) };
}

function render() {
  if (!me) return;
  if (shell.sheet.open) shell.sheet.close(); // also when the phone's Back button changes the screen
  const { name, id, query } = route();
  const ctx = { user: me.user, refresh, query, unread: me.unread, whatsapp: me.whatsapp };
  const allowed = NAV.find((n) => n[0] === name);
  if (split?.listOnly) keepPlace(split.mode);
  let view;
  if ((LISTS[name] && can(allowed[3])) || (name === 'listing' && id)) {
    const open = name === 'listing';
    if (!open) lastList = name;
    const wanted = lastList === 'review' || (open && split?.mode === lastList) ? undefined : ['board', 'list', 'favourites'].includes(id) ? id : lastView();
    const pane = inbox({ mode: lastList, view: wanted, preset: !open && query.size ? query : null, ...ctx });
    if (query.size) window.history.replaceState(null, '', `#/${name}${id ? `/${id}` : ''}`); // the filters now live on the screen, so Back and reload do not bring them back
    if (split?.el.firstChild !== pane || !split.el.isConnected) split = { mode: lastList, el: h('div', { class: 'split' }, pane) };
    while (split.el.children.length > 1) split.el.lastChild.remove();
    if (open) split.el.append(listing({ id, back: `#/${lastList}`, backLabel: LISTS[lastList].title, ...ctx }));
    split.listOnly = !open;
    split.el.classList.toggle('has-detail', open);
    shell.el.classList.toggle('board-on', !open && pane.dataset.view === 'board');
    if (shell.main.firstChild !== split.el) shell.main.replaceChildren(split.el);
    drawChrome();
    return;
  }
  if (split) split.listOnly = false;
  shell.el.classList.remove('board-on');
  if (name === 'add' && can('edit')) view = addListing(ctx);
  else if (name === 'poster' && id && can('listings')) view = poster({ id, ...ctx });
  else if (name === 'group' && id && can('listings')) view = group({ id, ...ctx });
  else if (allowed && !LISTS[name] && can(allowed[3])) view = { activity, tracking, jodi, import: importer, overview, calculators, alerts, profiles, whatsapp, groups, people, deleted, 'set-aside': setAside }[name]({ id, ...ctx });
  else view = empty('Page not found', 'Choose a screen from the menu.');
  shell.main.replaceChildren(view);
  shell.main.scrollTop = 0; window.scrollTo(0, 0);
  drawChrome();
}

/** An open tab would go on running the screens it was opened with. After an update it loads the new ones, but only when the person changes screen, so nothing they typed is lost. */
let update = false;
/** GitHub lets a browser keep the old page for ten minutes. The team site therefore asks for the page itself and compares. Once for each new version, so it can never go round in circles. */
async function loadNewest() {
  if (!API) { window.location.reload(); return; }
  try {
    const page = await (await fetch(window.location.pathname, { cache: 'reload' })).text(); const theirs = /"([0-9a-f]{12})\/app\.js"/.exec(page)?.[1];
    if (!theirs || import.meta.url.includes(`/${theirs}/`) || sessionStorage.getItem('plusonedeal-version') === theirs) return;
    sessionStorage.setItem('plusonedeal-version', theirs); window.location.reload();
  } catch { /* offline, or storage is blocked: stay on this one */ }
}
async function refresh() {
  if (!me) return;
  try {
    const before = me.unread; const newest = me.newest?.id; const could = String(me.user.can);
    const { version } = me; me = await api('/me');
    if (version && me.version !== version) update = true;
    if (String(me.user.can) !== could) { forgetLists(); split = null; shell = buildShell(); app.replaceChildren(shell.el); render(); toast('An admin changed what you can do here. The menu is up to date.'); return; }
    drawChrome();
    if (me.newest && me.newest.id !== newest) window.dispatchEvent(new Event('newest')); // the open screen brings itself up to date
    if (me.unread > before) toast(me.unread - before === 1 ? 'A new post matches one of your profiles' : `${me.unread - before} new matches`, { href: '#/alerts' });
  } catch { /* shown when the person next does something */ }
}

async function start() {
  forgetLists(); split = null;
  const link = /^#\/login\/([0-9a-f]{64})$/.exec(window.location.hash);
  if (link) {
    window.history.replaceState(null, '', '#/overview'); // keep the one-time link out of the browser history
    try { await api('/auth/link', { method: 'POST', body: { token: link[1] } }); } catch (e) { toast(e.message, { error: true }); }
  }
  try { me = await api('/me'); } catch (e) {
    me = null;
    if (e.status === 401) app.replaceChildren(login(start));
    else app.replaceChildren(empty('PlusOneDeal did not open', e.message, h('button', { onclick: start }, 'Try again')));
    return;
  }
  if (window.theme.picked) saveTheme(); else if (me.user.theme !== window.theme.choice) window.theme.set(me.user.theme); // a choice made on the login page wins
  shell = buildShell();
  app.replaceChildren(shell.el);
  render();
}

window.addEventListener('hashchange', () => { if (update) { loadNewest(); if (!API) return; } if (window.location.hash.startsWith('#/login/')) { start(); return; } render(); refresh(); });
window.addEventListener('signed-out', () => { if (me) { me = null; app.replaceChildren(login(start)); } });
document.addEventListener('keydown', (e) => { // Escape closes the open listing
  if (e.key === 'Escape' && me && route().name === 'listing' && !document.querySelector('dialog[open]') && !e.target.closest?.('input, textarea, select')) window.location.hash = `#/${lastList}`;
});
document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
setInterval(() => { if (!document.hidden) refresh(); }, 15000);
start();
if (API) loadNewest();
