// Groups and personal chats of each linked WhatsApp: found by themselves, switched on one by one, kept up to date while the screen is open.
import { act, ago, api, empty, field, fullTime, h, loading, page, select, time, toast } from '../lib.js';
import { icon } from '../icons.js';
import { body } from './manage.js';

const DAY = 86400000;
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const FAILED = {
  limited: 'WhatsApp asked for a pause, so the last try did not work. The server tries again by itself.', failed: 'WhatsApp did not answer the last try. The server tries again by itself.',
  empty: 'WhatsApp gave an empty list the last time, so nothing was changed. The server tries again by itself.', offline: 'This WhatsApp was not connected at the last try. The list is brought up to date as soon as it connects.',
};

export function groups({ query, user }) {
  return page('Groups & Chats', 'Only what is on is read and saved. Everything else is dropped on the server and never reaches PlusOneDeal.', body(async () => {
    const { accounts } = await api('/whatsapp'); const some = accounts.filter((a) => a.linked || a.sources.found);
    if (!some.length) return empty('Nothing here yet', 'Groups appear a minute after a WhatsApp number is linked. A personal chat appears when it gets its next message.', h('a', { class: 'button', href: '#/whatsapp' }, 'Open WhatsApp'));
    const wanted = some.find((a) => a.id === query.get('wa')) ?? some[0]; // your own come first
    const place = h('div'); const open = async (id) => { place.replaceChildren(loading()); try { const d = await api(`/whatsapp/${id}/groups`); if (which.value === id) place.replaceChildren(...sources(d, user)); } catch (e) { place.replaceChildren(h('p', {}, e.message)); } };
    const which = select(some.map((a) => [a.id, a.mine ? `${a.label} (yours)` : a.label]), wanted.id, { onchange: () => open(which.value) });
    await open(wanted.id);
    return [some.length > 1 && h('div', { class: 'which-wa' }, field('Whose WhatsApp', which)), place];
  }));
}

/** Why a source that is on has, or has not, brought anything: [tone, text]. */
export function reading(g, account) {
  const since = `On since ${fullTime(g.onSince)}.`;
  if (!g.stillMember) return ['off', `This number left the group${g.leftAt ? ` ${ago(g.leftAt)}` : ''}, so nothing more can arrive.`];
  if (!account.online) return ['bad', `${since} The WhatsApp server is not answering, so nothing arrives right now.`];
  if (account.state !== 'connected') return ['bad', `${since} This WhatsApp is not connected, so nothing arrives right now.`];
  if (g.saved > 0) return ['good', [since, ` ${plural(g.saved, 'message')} saved${g.listings ? `, ${plural(g.listings, 'listing')}` : ''}, the last one `, time(g.savedAt), '.']];
  const place = g.kind === 'chat' ? 'chat' : 'group';
  if (g.lastActivityAt >= g.onSince) return ['idle', `${since} ${g.kind === 'chat' ? 'Messages came, but none was a property post, so none was kept.' : 'Something was sent, but no text or photo from another person. Messages from this number itself are not read.'}`];
  return ['idle', [since, ' Nothing has been sent in this ', place, g.lastActivityAt ? ' since then. The last message came ' : ' since the number was linked. ', g.lastActivityAt ? [time(g.lastActivityAt), ', before it was switched on. '] : null, 'The next post is saved.']];
}

/** The groups and chats of one account. Its chats are there only for the person whose number it is. */
function sources(d, user) {
  let { account, groups: all } = d; let skew = d.now - Date.now(); let limit = 200; let timer; let asked = null; let checked = Date.now();
  const now = () => Date.now() + skew; const isNew = (g) => g.foundAt && g.stillMember && now() - g.foundAt < 7 * DAY && (g.kind === 'group' || !g.allowlisted);
  const mayToggle = user.can.includes('whatsapp') || account.mine;
  const share = h('span'); const list = h('ul', { class: 'groups' }); const count = h('p', { class: 'hint' }); const more = h('button', { class: 'more', hidden: true, onclick: () => { limit += 200; draw(); } }, 'Show more');
  const find = h('input', { type: 'search', placeholder: 'Find by name or last digits', 'aria-label': 'Find a group or chat' });
  const kind = select([['group', 'Groups'], ['chat', 'Personal chats']], 'group', { 'aria-label': 'Groups or personal chats', hidden: !account.mine });
  const show = select([['all', 'On and off'], ['on', 'On'], ['off', 'Off'], ['new', 'New this week'], ['quiet', 'On, nothing saved yet'], ['left', 'Left']], 'all', { 'aria-label': 'Show' });
  const sort = select([['on', 'On first'], ['found', 'Newest first'], ['recent', 'Last seen first'], ['busy', 'Most messages first'], ['name', 'By name']], 'on', { 'aria-label': 'Order' });
  const chatNote = h('p', { class: 'warn', hidden: true }, 'A personal chat stays off until you switch on that one chat. Only its property posts are saved, never the rest of the talk. Nobody else sees this list.');
  const panel = h('section', { class: 'sync', 'aria-label': 'Syncing with WhatsApp' }); const live = h('p', { class: 'sr', role: 'status' });

  const tally = () => { const of = all.filter((g) => g.kind === kind.value && g.stillMember); const on = of.filter((g) => g.allowlisted).length; share.style.width = `${of.length ? (on / of.length) * 100 : 0}%`; count.textContent = `${on} of ${of.length} ${kind.value === 'chat' ? 'personal chats' : 'groups'} are on.${account.sync.countsAt ? ` Message counts were updated ${ago(account.sync.countsAt)}.` : ''}`; };
  const byName = (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true });
  const orders = { on: (a, b) => b.allowlisted - a.allowlisted || b.stillMember - a.stillMember || (isNew(b) ? 1 : 0) - (isNew(a) ? 1 : 0) || byName(a, b), found: (a, b) => (b.foundAt ?? 0) - (a.foundAt ?? 0) || byName(a, b), recent: (a, b) => (b.lastActivityAt ?? 0) - (a.lastActivityAt ?? 0), busy: (a, b) => b.messages - a.messages, name: byName };
  const shows = { all: () => true, on: (g) => g.allowlisted, off: (g) => !g.allowlisted, new: isNew, quiet: (g) => g.allowlisted && !g.saved, left: (g) => !g.stillMember };

  // ---- syncing
  const half = (what, title, s, found, hint) => {
    const waiting = s.waiting || asked === what; const usable = account.online && account.canSync && account.state === 'connected';
    const button = h('button', { type: 'button', class: 'sync-now', 'data-what': what, disabled: waiting || !usable, 'aria-busy': String(waiting), onclick: async () => {
      if (await act(button, () => api(`/whatsapp/${account.id}/sync`, { method: 'POST', body: { what } }))) { asked = what; setTimeout(() => { if (asked === what) asked = null; }, 4000); drawSync(); again(1500); }
    } }, icon('sync'), waiting ? 'Syncing' : `Sync ${what === 'groups' ? 'groups' : 'personal chats'} now`);
    const result = what === 'groups' && s.changedAt ? [`Last change ${ago(s.changedAt)}: ${[s.fresh && `${s.fresh} new`, s.left && `${s.left} left`].filter(Boolean).join(', ')}.`] : [];
    return h('div', { class: 'sync-half' }, h('h2', {}, title), h('p', { class: 'sync-big' }, h('strong', {}, found), h('span', {}, s.at ? ['synced ', time(s.at)] : 'not synced yet')),
      h('p', { class: 'hint' }, s.late ? 'The server did not answer the last request in time. Try once more.' : s.error ? FAILED[s.error] : result[0] ?? hint), button);
  };
  function drawSync() {
    const s = account.sync; const why = !account.online ? 'The WhatsApp server is not answering, so nothing can be synced now.' : !account.canSync ? 'Sync now starts working once the operator has installed the server update. Until then new groups are found every 30 minutes.' : account.state !== 'connected' ? 'This WhatsApp is not connected, so nothing can be synced now.' : 'New groups are found within seconds of joining, and the full list is checked every 10 minutes. They start switched off.';
    const held = document.activeElement?.dataset?.what; // the button someone just pressed keeps the focus
    panel.replaceChildren(h('div', { class: 'sync-halves' }, half('groups', 'Groups', s.groups, all.filter((g) => g.kind === 'group' && g.stillMember).length, 'Nothing has changed since the number was linked.'),
      s.chats && half('chats', 'Your personal chats', s.chats, all.filter((g) => g.kind === 'chat').length, 'WhatsApp gives no list of chats. A chat appears with its next message.')), h('p', { class: 'hint' }, why));
    if (held) panel.querySelector(`[data-what=${held}]:not(:disabled)`)?.focus();
  }

  // ---- the list
  const row = (g) => {
    const locked = !mayToggle || (!g.allowlisted && !g.stillMember);
    const box = h('input', { type: 'checkbox', role: 'switch', checked: g.allowlisted, disabled: locked, 'aria-label': `Read ${g.name}` });
    box.addEventListener('change', async () => {
      const on = box.checked;
      if (await act(box, () => api(`/whatsapp/${account.id}/groups/${encodeURIComponent(g.jid)}`, { method: 'PUT', body: { allowlisted: on } }), on ? `${g.name} is on. Posts sent from now on are read, earlier ones are not.` : `${g.name} is off`)) { g.allowlisted = on; g.onSince = on ? now() : null; g.saved = 0; tally(); li.replaceWith(row(g)); } else box.checked = !on;
    });
    const [tone, text] = g.allowlisted ? reading(g, account) : [];
    const facts = [g.tail && `Number ending ${g.tail}`, g.members && `${g.members} members`, `${plural(g.messages, 'message')} seen`, !g.allowlisted && g.listings ? plural(g.listings, 'listing') : null, g.changedBy && `switched ${g.allowlisted ? 'on' : 'off'} by ${g.changedBy}`].filter(Boolean).join(', ');
    const li = h('li', { class: g.stillMember ? null : 'gone' }, h('label', {}, h('span', { class: 'src' }, h('span', { class: 'src-name' }, h('strong', { dir: 'auto' }, g.name), isNew(g) && h('span', { class: 'tag tag-new' }, 'New'), !g.stillMember && h('span', { class: 'tag tag-none' }, 'Left')),
      text && h('span', { class: 'src-why' }, h('span', { class: `dot dot-${tone}`, 'aria-hidden': 'true' }), h('span', {}, text)), h('span', { class: 'hint' }, facts, !g.allowlisted && g.lastActivityAt ? [', last seen ', time(g.lastActivityAt)] : null, !g.stillMember && g.leftAt ? [', left ', time(g.leftAt)] : null)), box));
    return li;
  };
  const draw = () => {
    const q = find.value.trim().toLowerCase(); const chats = kind.value === 'chat';
    const seen = all.filter((g) => g.kind === kind.value && (g.name.toLowerCase().includes(q) || g.tail?.includes(q)) && shows[show.value](g)).sort(orders[sort.value]);
    chatNote.hidden = !chats; tally(); more.hidden = seen.length <= limit;
    list.replaceChildren(...seen.slice(0, limit).map(row), ...(seen.length ? [] : [h('li', {}, q || show.value !== 'all' ? empty('Nothing found', q ? 'Try a shorter name.' : 'Nothing is in this list right now.') : empty(chats ? 'No personal chats yet' : 'No groups yet', chats ? 'A chat appears here when it gets its next message.' : 'Groups appear a minute after WhatsApp is linked.'))]));
  };

  // ---- staying up to date while the screen is open
  const again = (ms) => { clearTimeout(timer); timer = setTimeout(update, ms); };
  const shape = (x) => JSON.stringify([x.groups.map((g) => [g.jid, g.name, g.allowlisted, g.stillMember, g.messages, g.saved, g.listings, g.lastActivityAt]), x.account.state, x.account.online]);
  async function update() {
    if (!list.isConnected) return;
    if (document.hidden) { again(5000); return; }
    try {
      const before = shape({ groups: all, account }); const had = new Set(all.map((g) => g.jid)); const was = account.sync; const f = await api(`/whatsapp/${account.id}/groups`);
      const same = before === shape(f); skew = f.now - Date.now(); checked = Date.now(); ({ account, groups: all } = f); if (!account.sync.groups.waiting && !account.sync.chats?.waiting) asked = null;
      const found = all.filter((g) => !had.has(g.jid)); const done = ['groups', 'chats'].find((k) => was[k]?.waiting && !account.sync[k].waiting);
      if (found.length) toast(`${found.length === 1 ? `${found[0].name} is` : `${found.length} groups or chats are`} new here, switched off`); else if (done && !account.sync[done].late) toast(account.sync[done].error ? FAILED[account.sync[done].error] : `${done === 'groups' ? 'Groups' : 'Personal chats'} are up to date`, { error: Boolean(account.sync[done].error) });
      if (!same && !list.contains(document.activeElement)) draw(); else tally(); // never move the switch someone is on
      drawSync(); live.textContent = found.length ? `${found.length} new` : '';
    } catch { /* the next look will try again */ }
    again(account.sync.groups.waiting || account.sync.chats?.waiting ? 2500 : 30000);
  }
  document.addEventListener('visibilitychange', function back() { if (!list.isConnected) document.removeEventListener('visibilitychange', back); else if (!document.hidden && Date.now() - checked > 20000) again(0); });

  for (const c of [kind, show, sort]) c.addEventListener('change', () => { limit = 200; draw(); }); find.addEventListener('input', draw); drawSync(); draw(); again(account.sync.groups.waiting ? 2500 : 30000);
  const facts = ['Switching on starts at that moment. WhatsApp posts sent before it are never fetched, so a group is empty until somebody writes in it.', 'Posts by the linked number itself are not read. To test a group, let someone else write in it.', 'Reactions, stickers and polls are not kept.', 'Listings already saved stay when you switch a group off.'];
  return [panel, h('details', { class: 'fold why' }, h('summary', {}, 'Why is a group on, but shows no posts?'), h('ul', { class: 'plain' }, facts.map((t) => h('li', {}, t)))), h('div', { class: 'bar-picks source-picks' }, find, kind, show, sort), chatNote, h('div', { class: 'tally' }, count, h('span', { class: 'meter', 'aria-hidden': 'true' }, share)), list, more, live];
}
