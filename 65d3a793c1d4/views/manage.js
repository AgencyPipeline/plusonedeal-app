import { BHKS, INTENTS, TYPES, act, api, bhkText, empty, field, group, h, intentTag, labelOf, loading, moneyInput, multiSelect, page, priceText, rupees, select, time, toast, what, where } from '../lib.js';
import { MUST_HAVES, QUALIFY, openQuestions } from '../fields.js';
import { refreshLists } from '../pipeline.js';

/** Load data into a page body, with a retry if it fails. */
function body(load) {
  const el = h('div', {}, loading());
  const go = async () => { try { el.replaceChildren(...[await load(go)].flat().filter(Boolean)); } catch (e) { el.replaceChildren(empty('This did not load', e.message, h('button', { onclick: go }, 'Try again'))); } };
  go();
  return el;
}

// --------------------------------------------------------------------- profiles
const LOOKING = [['sale', 'Property to buy'], ['rent', 'Property to rent'], ['buy_requirement', 'Buyers for my property'], ['rent_requirement', 'Tenants for my property']];
const SCORES = [[50, '50% or better: more alerts'], [60, '60% or better'], [70, '70% or better: recommended'], [80, '80% or better'], [90, '90% or better: only close fits']];
const range = (a, b, f) => (a && b ? `${f(a)} to ${f(b)}` : a ? `from ${f(a)}` : b ? `up to ${f(b)}` : null);

function profileForm(r, done) {
  const name = h('input', { type: 'text', required: true, maxLength: 80, value: r?.name ?? '', placeholder: 'For example: 2 BHK in Baner' });
  const looking = select(LOOKING, r?.lookingFor ?? 'sale');
  const types = multiSelect(TYPES, r?.propertyTypes ?? [], 'Any property'); const bhk = multiSelect(BHKS, r?.bhk ?? [], 'Any BHK');
  const min = moneyInput(r?.budgetMin, 'Lowest budget'); const max = moneyInput(r?.budgetMax, 'Highest budget');
  const areaMin = h('input', { type: 'text', inputMode: 'numeric', value: r?.areaMin ?? '' }); const areaMax = h('input', { type: 'text', inputMode: 'numeric', value: r?.areaMax ?? '' });
  const places = h('input', { type: 'text', value: (r?.locations ?? []).join(', '), placeholder: 'Baner, Aundh, Balewadi' });
  const score = select(SCORES, SCORES.some(([v]) => v === r?.minScore) ? r.minScore : 70);
  const active = select([['yes', 'On'], ['no', 'Off']], r?.active === false ? 'no' : 'yes');
  const q = r?.qualify ?? {};
  const answers = Object.entries(QUALIFY).map(([key, [label, options]]) => [key, label, select(options, q[key], {}, 'Not asked yet')]);
  const must = multiSelect([['none', 'Nothing special'], ...MUST_HAVES], q.noMustHaves ? ['none'] : q.mustHaves ?? [], 'Not asked yet'); const notes = h('textarea', { rows: 2, maxLength: 1000, value: q.notes ?? '' });
  const asked = h('details', { class: 'fold', open: Object.keys(q).length > 0 }, h('summary', {}, 'About the customer'), h('div', { class: 'form-grid' }, answers.map(([, label, el]) => field(label, el)), group('Must-haves', must, 'A listing without one never alerts')), field('Notes', notes, 'Deal breakers, visit times, anything they said'));
  const forCustomer = () => { asked.hidden = looking.value.endsWith('_requirement'); }; looking.addEventListener('change', forCustomer); forCustomer();
  const save = h('button', { class: 'primary' }, r ? 'Save changes' : 'Create profile');
  return h('form', { class: 'panel', onsubmit: async (e) => {
    e.preventDefault();
    if ([min.rupees, max.rupees].some(Number.isNaN)) { toast('Budgets must be numbers, for example 85 lakh.', { error: true }); return; }
    const data = { name: name.value, lookingFor: looking.value, propertyTypes: types.values, bhk: bhk.values, budgetMin: min.rupees, budgetMax: max.rupees, areaMin: areaMin.value.replace(/,/g, ''), areaMax: areaMax.value.replace(/,/g, ''), locations: places.value.split(',').map((s) => s.trim()).filter(Boolean), minScore: Number(score.value), active: active.value === 'yes',
      qualify: { ...Object.fromEntries(answers.map(([key, , el]) => [key, el.value])), mustHaves: must.values.filter((v) => v !== 'none'), noMustHaves: must.values.includes('none'), notes: notes.value } };
    if (await act(save, () => api(r ? `/requirements/${r.id}` : '/requirements', { method: r ? 'PUT' : 'POST', body: data }), r ? 'Changes saved' : 'Profile created')) { refreshLists(); done(); }
  } }, h('h2', {}, r ? `Edit ${r.name}` : 'New profile'),
  h('div', { class: 'form-grid' }, field('Name', name), field('Looking for', looking), group('Property', types), group('BHK', bhk), group('Lowest budget', min), group('Highest budget', max, 'Monthly amount for rentals'),
    field('Smallest area, sq ft', areaMin), field('Largest area, sq ft', areaMax), field('Locations', places, 'Separate with commas'), field('Alert me at', score), field('Alerts for this profile', active)), asked,
  h('div', { class: 'actions' }, save, h('button', { type: 'button', onclick: done }, 'Cancel')));
}

export function profiles({ user }) {
  const canEdit = user.role !== 'team';
  return page('Profiles', 'Say what you are looking for. Every new post is scored against these, and a good match alerts you.', body(async (reload) => {
    const { requirements } = await api('/requirements');
    const slot = h('div');
    const open = (r) => { slot.replaceChildren(profileForm(r, reload)); slot.scrollIntoView({ block: 'start' }); slot.querySelector('input').focus(); };
    return [canEdit && h('p', {}, h('button', { class: 'primary', onclick: () => open(null) }, 'New profile')), slot,
      requirements.length ? h('ul', { class: 'cards' }, requirements.map((r) => h('li', { class: r.active ? '' : 'off' }, h('div', { class: 'card-main' }, h('h2', {}, r.name), h('p', {}, [labelOf(LOOKING, r.lookingFor), r.propertyTypes.map((t) => labelOf(TYPES, t)).join(' or '), bhkText(r.bhk), range(r.budgetMin, r.budgetMax, rupees), range(r.areaMin, r.areaMax, (n) => `${n} sq ft`), r.locations.join(', ')].filter(Boolean).join(' · ')), h('p', { class: 'hint' }, r.active ? `${r.matchCount} matching ${r.matchCount === 1 ? 'listing' : 'listings'}. Alerts at ${r.minScore}% or better.` : 'Off'), r.lookingFor.endsWith('_requirement') ? null : [r.qualify.temperature && h('span', { class: `flag flag-${{ hot: 'hot', warm: 'wait', cold: 'plain' }[r.qualify.temperature]}` }, { hot: 'Hot', warm: 'Warm', cold: 'Cold' }[r.qualify.temperature]), openQuestions(r).length > 0 ? h('p', { class: 'hint' }, `${8 - openQuestions(r).length} of 8 questions answered. Ask about ${openQuestions(r).slice(0, 3).join(', ')}.`) : h('p', { class: 'hint' }, 'All 8 questions answered.')]), canEdit && h('button', { onclick: () => open(r) }, 'Edit'))))
        : empty('No profiles yet', canEdit ? 'Create one to start getting alerts.' : 'The client or an admin can create one.')];
  }));
}

// --------------------------------------------------------------- groups and chats
export function groups({ user }) {
  return page('Groups & Chats', 'Only what is on is read and saved. Everything else is dropped on the server and never reaches PlusOneDeal. Switching on starts from that moment, and switching off keeps the listings you already have.', body(async () => {
    const { groups: all } = await api('/groups');
    if (!all.length) return empty('Nothing here yet', 'Groups appear a minute after WhatsApp is linked. A personal chat appears when it gets its next message.', h('a', { class: 'button', href: '#/whatsapp' }, 'Open WhatsApp'));
    const list = h('ul', { class: 'groups' }); const count = h('p', { class: 'hint' }); const more = h('button', { class: 'more', hidden: true, onclick: () => { limit += 200; draw(); } }, 'Show more');
    const find = h('input', { type: 'search', placeholder: 'Find by name or last digits', 'aria-label': 'Find a group or chat' });
    const kind = select([['group', 'Groups'], ['chat', 'Personal chats']], 'group', { 'aria-label': 'Groups or personal chats' });
    const show = select([['all', 'On and off'], ['on', 'On'], ['off', 'Off']], 'all', { 'aria-label': 'Show' });
    const sort = select([['on', 'On first'], ['recent', 'Last seen first'], ['busy', 'Most messages first'], ['name', 'By name']], 'on', { 'aria-label': 'Order' });
    const chatNote = h('p', { class: 'warn', hidden: true }, user.role === 'client' ? 'A personal chat stays off until you switch on that one chat. Only its property posts are saved, never the rest of the talk.' : 'Only the client, who owns the number, can switch on a personal chat. You can switch one off.');
    let limit = 200;
    const tally = () => { const of = all.filter((g) => g.kind === kind.value); count.textContent = `${of.filter((g) => g.allowlisted).length} of ${of.length} ${kind.value === 'chat' ? 'personal chats' : 'groups'} are on`; };
    const byName = (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true });
    const orders = { on: (a, b) => b.allowlisted - a.allowlisted || byName(a, b), recent: (a, b) => (b.lastActivityAt ?? 0) - (a.lastActivityAt ?? 0), busy: (a, b) => b.messages - a.messages, name: (a, b) => byName(a, b) };
    const row = (g) => {
      const locked = !g.allowlisted && (!g.stillMember || (g.kind === 'chat' && user.role !== 'client'));
      const box = h('input', { type: 'checkbox', role: 'switch', checked: g.allowlisted, disabled: locked, 'aria-label': `Read ${g.name}` });
      box.addEventListener('change', async () => {
        const on = box.checked;
        if (await act(box, () => api(`/groups/${encodeURIComponent(g.jid)}`, { method: 'PUT', body: { allowlisted: on } }), on ? `${g.name} is on. New posts start within a minute.` : `${g.name} is off`)) { g.allowlisted = on; tally(); } else box.checked = !on;
      });
      const facts = [!g.stillMember && 'No longer a member', g.tail && `Number ending ${g.tail}`, g.members && `${g.members} members`, `${g.messages} ${g.messages === 1 ? 'message' : 'messages'} seen`, g.listings ? `${g.listings} ${g.listings === 1 ? 'listing' : 'listings'}` : null, g.changedBy && `switched ${g.allowlisted ? 'on' : 'off'} by ${g.changedBy}`].filter(Boolean).join(', ');
      return h('li', {}, h('label', {}, h('span', {}, h('strong', { dir: 'auto' }, g.name), h('span', { class: 'hint' }, facts, g.lastActivityAt ? [', last seen ', time(g.lastActivityAt)] : null)), box));
    };
    const draw = () => {
      const q = find.value.trim().toLowerCase(); const chats = kind.value === 'chat';
      const seen = all.filter((g) => g.kind === kind.value && (g.name.toLowerCase().includes(q) || g.tail?.includes(q)) && (show.value === 'all' || g.allowlisted === (show.value === 'on'))).sort(orders[sort.value]);
      chatNote.hidden = !chats; tally(); more.hidden = seen.length <= limit;
      list.replaceChildren(...seen.slice(0, limit).map(row), ...(seen.length ? [] : [h('li', {}, q || show.value !== 'all' ? empty('Nothing found', 'Try a shorter name.') : empty(chats ? 'No personal chats yet' : 'No groups yet', chats ? 'A chat appears here when it gets its next message.' : 'Groups appear a minute after WhatsApp is linked.'))]));
    };
    for (const c of [kind, show, sort]) c.addEventListener('change', () => { limit = 200; draw(); }); find.addEventListener('input', draw); draw();
    return [h('div', { class: 'bar-picks source-picks' }, find, kind, show, sort), chatNote, count, list, more];
  }));
}

// ----------------------------------------------------------------------- alerts
const TIMES = Array.from({ length: 48 }, (_, i) => { const m = i * 30; const hr = Math.floor(m / 60); return [m, `${hr % 12 || 12}:${m % 60 ? '30' : '00'} ${hr < 12 ? 'am' : 'pm'}`]; });
const ONOFF = [['yes', 'On'], ['no', 'Off']];

export function alerts({ user, refresh }) {
  return page('Alerts', null, body(async (reload) => {
    const [{ notifications }, s] = await Promise.all([api('/notifications'), api('/settings')]);
    if (notifications.some((n) => !n.readAt)) api('/notifications/read', { method: 'POST' }).then(refresh).catch(() => {});
    const v = s.settings; const yes = (b) => (b ? 'yes' : 'no');
    const f = { match: select(ONOFF, yes(v.matchAlerts)), tg: select(ONOFF, yes(v.telegramOn)), em: select(ONOFF, yes(v.emailOn)), mode: select([['instant', 'As soon as a match arrives'], ['digest', 'Once a day, all together']], v.mode), digest: select(TIMES, v.digestMinute), quiet: select(ONOFF, yes(v.quietOn)), from: select(TIMES, v.quietStart), to: select(TIMES, v.quietEnd), tz: select(s.timezones.map((t) => [t, t.replace('_', ' ')]), v.timezone) };
    const digestField = field('Send at', f.digest); const quietFields = [field('Quiet from', f.from), field('Quiet until', f.to)];
    const sync = () => { digestField.hidden = f.mode.value !== 'digest'; quietFields.forEach((q) => { q.hidden = f.quiet.value !== 'yes'; }); };
    f.mode.addEventListener('change', sync); f.quiet.addEventListener('change', sync); sync();
    const save = h('button', { class: 'primary' }, 'Save settings');
    const link = h('div');
    const connect = async (e) => { const r = await act(e.target, () => api('/telegram/link', { method: 'POST' })); if (r) link.replaceChildren(h('p', {}, h('a', { class: 'button primary', href: r.url, target: '_blank', rel: 'noopener noreferrer' }, 'Open Telegram and press Start')), h('p', { class: 'hint' }, 'The link works for 15 minutes. Come back here afterwards.')); };
    const telegram = !s.telegramAvailable ? h('p', { class: 'hint' }, 'The Telegram bot is not set up yet.')
      : s.telegramConnected ? h('p', {}, 'Telegram is connected. ', h('button', { class: 'link', type: 'button', onclick: async (e) => { if (await act(e.target, () => api('/telegram/unlink', { method: 'POST' }), 'Telegram disconnected')) reload(); } }, 'Disconnect'))
        : h('div', {}, h('p', {}, 'Telegram is not connected yet. ', h('button', { type: 'button', onclick: connect }, 'Connect Telegram')), link);
    return [
      h('section', {}, h('h2', {}, 'Recent'), notifications.length ? h('ul', { class: 'alerts' }, notifications.map((n) => { const p = n.payload; const inner = [h('strong', {}, p.title ?? `${p.headline}, ${p.price}`), h('span', {}, p.body ?? `${p.score}% match with ${p.profiles.join(', ')}. From ${p.group}`), p.note && h('span', {}, p.note), time(n.createdAt)]; return h('li', { class: n.readAt ? '' : 'unread' }, n.listingId || p.link ? h('a', { href: n.listingId ? `#/listing/${n.listingId}` : `#/${p.link}` }, inner) : h('div', {}, inner)); })) : empty('No alerts yet', 'You will see one here when a post matches a profile.')),
      h('section', {}, h('h2', {}, 'How to alert me'), telegram, !s.emailAvailable && h('p', { class: 'hint' }, 'Email alerts cannot reach your address on the free setup. Use Telegram.'),
        h('form', { class: 'panel', onsubmit: async (e) => { e.preventDefault(); if (await act(save, () => api('/settings', { method: 'PUT', body: { matchAlerts: f.match.value === 'yes', telegramOn: f.tg.value === 'yes', emailOn: f.em.value === 'yes', mode: f.mode.value, digestMinute: Number(f.digest.value), quietOn: f.quiet.value === 'yes', quietStart: Number(f.from.value), quietEnd: Number(f.to.value), timezone: f.tz.value } }), 'Settings saved')) reload(); } },
          h('div', { class: 'form-grid' }, field('Match alerts', f.match), field('Telegram', f.tg), field('Email', f.em), field('When', f.mode), digestField, field('Quiet hours', f.quiet, 'Matches wait until quiet hours end'), ...quietFields, field('Time zone', f.tz)), h('div', { class: 'actions' }, save)),
        user.role === 'admin' && s.telegramAvailable && h('p', { class: 'hint' }, 'First time setup: ', h('button', { class: 'link', onclick: (e) => act(e.target, () => api('/telegram/setup', { method: 'POST' }), 'The Telegram bot now reports to this ERP') }, 'point the Telegram bot at this ERP')))];
  }));
}

// ----------------------------------------------------------------------- people
const ROLES = [['client', 'Client: everything except people'], ['team', 'Team: works on listings'], ['admin', 'Admin: everything']];
export function people({ user }) {
  return page('People', 'Make a login link and send it to the person yourself. It works once, for 24 hours. They then stay logged in on that device for 30 days. There are no passwords.', body(async (reload) => {
    const { users } = await api('/users');
    const name = h('input', { type: 'text', required: true, maxLength: 80 }); const email = h('input', { type: 'email', required: true }); const role = select(ROLES, 'team'); const add = h('button', { class: 'primary' }, 'Add person');
    const slot = h('div');
    const showLink = (u, url) => {
      const box = h('input', { type: 'text', readOnly: true, value: url, 'aria-label': `Login link for ${u.name}` });
      slot.replaceChildren(h('div', { class: 'panel' }, h('h2', {}, `Login link for ${u.name}`), box, h('p', { class: 'hint' }, `Send it only to ${u.name}: whoever opens it first is logged in as them. It works once, for 24 hours, and replaces any earlier link.`),
        h('div', { class: 'actions' }, h('button', { type: 'button', class: 'primary', onclick: async () => { try { await navigator.clipboard.writeText(url); toast('Copied'); } catch { box.select(); toast('Press Ctrl+C to copy the selected link.', { error: true }); } } }, 'Copy link'), h('button', { type: 'button', onclick: () => slot.replaceChildren() }, 'Done'))));
      slot.scrollIntoView({ block: 'center' });
    };
    return [slot, h('form', { class: 'panel', onsubmit: async (e) => { e.preventDefault(); if (await act(add, () => api('/users', { method: 'POST', body: { name: name.value, email: email.value, role: role.value } }), `${name.value} is added. Now make their login link`)) reload(); } }, h('div', { class: 'form-grid' }, field('Name', name), field('Email', email), field('Role', role)), h('div', { class: 'actions' }, add)),
      h('ul', { class: 'cards' }, users.map((u) => {
        const me = u.id === user.id; const r = select([['client', 'Client'], ['team', 'Team'], ['admin', 'Admin']], u.role, { disabled: me, 'aria-label': `Role of ${u.name}` }); const a = select([['yes', 'Can log in'], ['no', 'Switched off']], u.active ? 'yes' : 'no', { disabled: me, 'aria-label': `Access of ${u.name}` });
        const save = async (e) => { if (!await act(e.target, () => api(`/users/${u.id}`, { method: 'PUT', body: { role: r.value, active: a.value === 'yes' } }), `${u.name} updated`)) reload(); };
        r.addEventListener('change', save); a.addEventListener('change', save);
        return h('li', {}, h('div', { class: 'card-main' }, h('h2', {}, u.name, me && ' (you)'), h('p', { class: 'hint' }, u.email)), h('div', { class: 'card-picks' }, r, a, !me && u.active && h('button', { type: 'button', onclick: async (e) => { const made = await act(e.target, () => api(`/users/${u.id}/login-link`, { method: 'POST' })); if (made) showLink(u, made.url); } }, 'Login link')));
      }))];
  }));
}

// ------------------------------------------------------------------- set aside
export function setAside() {
  return page('Set aside', 'Messages from your groups that did not look like property. Cleared after 30 days. If something here is a listing, send it to be checked.', body(async () => {
    const list = h('ul', { class: 'cards' }); const more = h('button', { class: 'more', hidden: true }, 'Show older messages'); let next = null;
    const load = async () => {
      const d = await api(`/set-aside${next ? `?before=${next}` : ''}`); next = d.next; more.hidden = !next;
      list.append(...d.messages.map((m) => { const li = h('li', {}, h('div', { class: 'card-main' }, h('p', { class: 'wrap', dir: 'auto' }, m.text || `(${m.mediaType ?? 'media'} without any text)`), h('p', { class: 'hint' }, `${m.group}, ${m.sender ?? 'unknown sender'}, `, time(m.sentAt))), m.outcome === 'not_property' && h('button', { onclick: async (e) => { if (await act(e.target, () => api(`/set-aside/${m.id}/promote`, { method: 'POST' }), 'Moved to To check')) { li.remove(); refreshLists(); } } }, 'This is a listing')); return li; }));
    };
    more.addEventListener('click', () => load().catch((e) => toast(e.message, { error: true })));
    await load();
    return list.children.length ? [list, more] : empty('Nothing set aside', 'Ordinary group chat will show up here.');
  }));
}

// -------------------------------------------------------------------- deleted
export function deleted({ user }) {
  return page('Deleted', user.role === 'admin' ? 'Restore a listing, or erase it for good. Nothing here is erased until you do it.' : 'Restore a listing if it was deleted by mistake. Only an admin can erase one for good.', body(async (reload) => {
    const { listings } = await api('/deleted');
    if (!listings.length) return empty('Nothing deleted', 'Listings that someone deletes wait here.');
    return h('ul', { class: 'cards' }, listings.map((l) => {
      const restore = h('button', { onclick: async () => { if (await act(restore, () => api(`/listings/${l.id}/restore`, { method: 'POST' }), 'The listing is back')) { refreshLists(); reload(); } } }, 'Restore');
      let sure = false;
      const erase = user.role === 'admin' && h('button', { class: 'danger', onclick: async () => {
        if (!sure) { sure = true; erase.textContent = 'Erase for good?'; setTimeout(() => { sure = false; erase.textContent = 'Erase'; }, 5000); return; }
        if (await act(erase, () => api(`/deleted/${l.id}`, { method: 'DELETE' }), 'Erased')) reload();
      } }, 'Erase');
      return h('li', {}, h('div', { class: 'card-main' }, h('p', {}, intentTag(l.intent), ' ', h('strong', {}, [[what(l), where(l)].filter(Boolean).join(' in '), priceText(l)].filter(Boolean).join(', '))), h('p', { class: 'hint' }, `Deleted by ${l.deletedBy ?? 'someone'}, `, time(l.deletedAt))), h('div', { class: 'actions' }, restore, erase));
    }));
  }));
}
