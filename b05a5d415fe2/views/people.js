// The team: inviting people, what each may see and do, and the record of who did what.
import { act, api, empty, field, h, page, select, time, toast } from '../lib.js';
import { ACTIONS, PERMISSIONS, ROLES, SCREENS, exceptionsOf, outranks, permissionsOf, roleName } from '../access.js';
import { FIELD } from '../fields.js';
import { body } from './manage.js';
import { valueText } from './details.js';

/** Tick boxes for every screen and action, starting from the role. .values gives what is ticked. */
function accessPicker(me, role, can) {
  let boxes = [];
  const el = h('div', { class: 'access' });
  const note = h('p', { class: 'hint', role: 'status' });
  const draw = (on) => {
    const all = role.value === 'superadmin';
    const list = (items) => h('ul', {}, items.map(([key, label]) => {
      const mine = me.can.includes(key);
      const box = h('input', { type: 'checkbox', checked: on.includes(key), disabled: all || (!mine && !on.includes(key)) }); boxes.push([key, box]);
      return h('li', {}, h('label', {}, box, h('span', {}, label)));
    }));
    boxes = [];
    el.replaceChildren(h('fieldset', {}, h('legend', {}, 'Can open'), list(SCREENS)), h('fieldset', {}, h('legend', {}, 'Can do'), list(ACTIONS)), note);
    tell();
  };
  const values = () => boxes.filter(([, b]) => b.checked).map(([k]) => k);
  const tell = () => {
    if (role.value === 'superadmin') { note.textContent = 'A superadmin can always do everything.'; return; }
    const n = Object.keys(exceptionsOf(role.value, values())).length;
    note.textContent = n ? `${n} ${n === 1 ? 'choice differs' : 'choices differ'} from what ${roleName(role.value)} normally gets.` : `This is what ${roleName(role.value)} normally gets.`;
  };
  el.addEventListener('change', tell);
  role.addEventListener('change', () => draw(permissionsOf(role.value)));
  draw(can);
  Object.defineProperty(el, 'values', { get: values });
  return el;
}

const FACE = { superadmin: 'buyer', admin: 'sale', manager: 'rent', team: 'tenant', viewer: 'plain' };

/** Asks once, because the person needs a new code on every device afterwards. */
function logOut(u) {
  let sure = false;
  const b = h('button', { type: 'button', onclick: async () => {
    if (!sure) { sure = true; b.textContent = 'Yes, log out everywhere'; setTimeout(() => { sure = false; b.textContent = 'Log out'; }, 8000); return; }
    if (await act(b, () => api(`/users/${u.id}/logout`, { method: 'POST' }), `${u.name} is logged out on every device`)) { sure = false; b.textContent = 'Log out'; }
  } }, 'Log out');
  return b;
}

export function people({ user }) {
  const roles = ROLES.filter(([k]) => outranks(user.role, k)); const names = roles.map(([k, l]) => [k, l]);
  return page('People', 'Everyone shares the same listings. What each person sees and does depends on their role. There are no passwords.', body(async (reload) => {
    const { users } = await api('/users');
    const slot = h('div');
    const showLink = (u, r) => {
      const box = h('input', { type: 'text', readOnly: true, value: r.url, 'aria-label': `Login link for ${u.name}` });
      slot.replaceChildren(h('div', { class: 'panel' }, h('h2', {}, `Login link for ${u.name}`), h('p', {}, r.emailed ? `Emailed to ${u.email}. You can also send it yourself.` : `Email could not reach ${u.email}, so send this link yourself, for example on WhatsApp.`), box,
        h('p', { class: 'hint' }, `Only for ${u.name}: whoever opens it first is logged in as them. It works once, for ${r.days === 1 ? '24 hours' : `${r.days} days`}, and replaces any earlier link.`),
        h('div', { class: 'actions' }, h('button', { type: 'button', class: 'primary', onclick: async () => { try { await navigator.clipboard.writeText(r.url); toast('Copied'); } catch { box.select(); toast('Press Ctrl+C to copy the selected link.', { error: true }); } } }, 'Copy link'), h('button', { type: 'button', onclick: () => { slot.replaceChildren(); reload(); } }, 'Done'))));
      slot.scrollIntoView({ block: 'center' });
    };
    const about = h('span', { class: 'hint' });
    const inviteForm = () => {
      const name = h('input', { type: 'text', required: true, maxLength: 80, autocomplete: 'off' }); const email = h('input', { type: 'email', required: true, autocomplete: 'off' });
      const role = select(names, 'team'); const say = () => { about.textContent = roles.find(([k]) => k === role.value)[2]; }; role.addEventListener('change', say); say();
      const access = accessPicker(user, role, permissionsOf('team')); const send = h('button', { class: 'primary' }, 'Invite');
      return h('form', { class: 'panel', onsubmit: async (e) => {
        e.preventDefault();
        const r = await act(send, () => api('/users', { method: 'POST', body: { name: name.value, email: email.value, role: role.value, can: access.values } }), `${name.value} is invited`);
        if (r) showLink({ name: name.value, email: email.value }, r);
      } }, h('h2', {}, 'Invite someone'), h('div', { class: 'form-grid' }, field('Name', name), field('Email', email), field('Role', role)), about, h('details', { class: 'fold' }, h('summary', {}, 'Choose exactly what they can do'), access), h('div', { class: 'actions' }, send));
    };
    const card = (u) => {
      const me = u.id === user.id; const base = permissionsOf(u.role); const n = PERMISSIONS.filter((p) => base.includes(p) !== u.can.includes(p)).length;
      const state = !u.active ? 'Switched off' : u.joinedAt ? ['Joined ', time(u.joinedAt)] : ['Invited, not joined yet', u.invitedBy && ` (by ${u.invitedBy})`];
      const editor = h('div', { hidden: true });
      const open = () => {
        const role = select(names, u.role); const active = select([['yes', 'Can log in'], ['no', 'Switched off']], u.active ? 'yes' : 'no'); const access = accessPicker(user, role, u.can); const save = h('button', { class: 'primary' }, 'Save access');
        editor.replaceChildren(h('form', { class: 'access-form', onsubmit: async (e) => { e.preventDefault(); if (await act(save, () => api(`/users/${u.id}`, { method: 'PUT', body: { role: role.value, active: active.value === 'yes', can: access.values } }), `${u.name} updated`)) reload(); } },
          h('div', { class: 'form-grid' }, field('Role', role), field('Login', active)), access, h('div', { class: 'actions' }, save, h('button', { type: 'button', onclick: () => { editor.hidden = true; edit.focus(); } }, 'Cancel'))));
        editor.hidden = false; role.focus();
      };
      const edit = h('button', { type: 'button', onclick: open }, 'Access');
      return h('li', { class: u.active ? 'person' : 'person off' }, h('div', { class: 'person-line' }, h('span', { class: 'face', 'data-hue': FACE[u.role], 'aria-hidden': 'true' }, u.name.split(/\s+/).map((w) => [...w][0]).slice(0, 2).join('').toUpperCase()), h('div', { class: 'card-main' }, h('h2', {}, u.name, me && ' (you)', ' ', h('span', { class: `role role-${u.role}` }, roleName(u.role))), h('p', { class: 'hint' }, u.email), h('p', { class: 'hint' }, state, n > 0 && u.role !== 'superadmin' && `, ${n} own ${n === 1 ? 'permission' : 'permissions'}`)),
        u.mine && h('div', { class: 'actions' }, edit, u.active && h('button', { type: 'button', onclick: async (e) => { const r = await act(e.target, () => api(`/users/${u.id}/login-link`, { method: 'POST' })); if (r) showLink(u, r); } }, u.joinedAt ? 'Login link' : 'Invite again'), u.active && u.joinedAt && logOut(u))), editor);
    };
    return [slot, inviteForm(), h('ul', { class: 'cards people' }, users.map(card))];
  }));
}

// -------------------------------------------------------------------- activity
const VERB = {
  'listing.add': 'added', 'listing.accept': 'checked and corrected', 'listing.dismiss': 'dismissed', 'listing.reopen': 'put back to check', 'listing.note': 'wrote a note on', 'listing.details': 'changed details of', 'listing.delete': 'deleted', 'listing.restore': 'restored', 'listing.erase': 'erased a listing for good', 'message.promote': 'moved a message to check:',
  'listings.export': 'downloaded a CSV', 'listing.posts_export': 'downloaded the post history of', 'listings.import': 'brought in a file of listings', 'listings.import_undo': 'took back an import', 'requirement.create': 'created the profile', 'requirement.update': 'changed the profile', 'user.login': 'logged in', 'user.invite': 'invited', 'user.create': 'added', 'user.update': 'changed the access of', 'user.login_link': 'made a login link for', 'user.logout_all': 'ended every login of',
  'jodi.working': 'started working on a Jodi with', 'jodi.visit': 'booked a visit for a Jodi with', 'jodi.closed': 'closed a Jodi with', 'jodi.dropped': 'marked as not a fit:', 'jodi.undo': 'put a Jodi back:', 'jodi.rules': 'changed the brokerage rules', 'group.allow': 'switched on', 'group.block': 'switched off', 'whatsapp.pair': 'started linking WhatsApp', 'whatsapp.pair_cancel': 'stopped linking WhatsApp', 'whatsapp.disconnect': 'disconnected WhatsApp',
};
const ALONE = ['jodi.rules', 'listings.import', 'listings.import_undo', 'user.login', 'listings.export', 'listing.erase', 'whatsapp.pair', 'whatsapp.pair_cancel', 'whatsapp.disconnect'];
const CORE = { intent: 'post type', propertyType: 'property', bhk: 'BHK', priceMin: 'price', priceMax: 'highest price', areaSqftMin: 'area', building: 'building', locality: 'locality', city: 'city' };
function changes(r) {
  const d = r.detail; if (!d) return null;
  if (r.action === 'listing.details') return Object.entries(d).filter(([k]) => FIELD[k]).map(([k, [a, b]]) => `${FIELD[k].label}: ${a == null ? 'not known' : valueText(k, a)} to ${b == null ? 'not known' : valueText(k, b)}`).join('. ');
  if (r.action === 'listing.accept' && d.before) { const c = Object.keys(CORE).filter((k) => k in d.before && String(d.before[k] ?? '') !== String(d.after?.[k] ?? '')); return c.length ? `Changed ${c.map((k) => `${CORE[k]} from ${d.before[k] || 'not given'} to ${d.after[k] || 'not given'}`).join(', ')}` : null; }
  if (r.action === 'user.update' && Array.isArray(d.role)) return [d.role[0] !== d.role[1] && `${roleName(d.role[0])} to ${roleName(d.role[1])}`, d.active[0] !== d.active[1] && (d.active[1] ? 'Switched on' : 'Switched off'), Object.keys(d.can ?? {}).length > 0 && `${Object.keys(d.can).length} own permissions`].filter(Boolean).join(', ');
  return null;
}
function sentence(r) {
  const thing = r.listingId ? h('a', { href: `#/listing/${r.listingId}` }, r.about) : r.about ?? 'something no longer here'; const who = h('strong', {}, r.who ?? 'Someone'); const d = r.detail ?? {};
  if (r.action === 'listing.status') return [who, ' moved ', thing, ` from ${d.from ?? '?'} to ${d.to ?? '?'}`];
  if (r.action === 'listing.assign') return d.assignedTo ? (d.assignedTo === r.who ? [who, ' took ', thing] : [who, ' gave ', thing, ` to ${d.assignedTo}`]) : d.assignedFrom === r.who ? [who, ' handed back ', thing] : [who, ' took ', thing, ` back from ${d.assignedFrom ?? 'someone'}`];
  if (r.action === 'listing.check') return [who, d.method === 'none' ? ' removed a verification from ' : ` verified the ${d.check ?? 'details'} of `, thing];
  return [who, ` ${VERB[r.action] ?? r.action} `, !ALONE.includes(r.action) && thing];
}

export function activity() {
  return page('Activity', 'Who did what, and when. Nothing here can be changed or removed.', body(async () => {
    const { people: team } = await api('/team');
    const list = h('ul', { class: 'cards log' }); const more = h('button', { type: 'button', class: 'more', hidden: true }, 'Show older'); let next = null; let run = 0;
    const who = select(team.map((p) => [p.id, p.name]), '', { 'aria-label': 'Who' }, 'Everyone'); const kind = select([['listings', 'Listings'], ['profiles', 'Profiles'], ['people', 'People and logins'], ['whatsapp', 'WhatsApp and groups'], ['exports', 'Downloads']], '', { 'aria-label': 'What' }, 'Everything');
    const load = async (append) => {
      const mine = ++run; const d = await api(`/activity?${new URLSearchParams({ who: who.value, kind: kind.value, ...(append ? { before: next } : {}) })}`); if (mine !== run) return;
      next = d.next; more.hidden = !next; if (!append) list.replaceChildren();
      list.append(...d.rows.map((r) => h('li', {}, h('div', { class: 'card-main' }, h('p', {}, sentence(r)), changes(r) && h('p', { class: 'hint' }, changes(r))), h('span', { class: 'hint' }, time(r.at)))));
      if (!list.children.length) list.append(h('li', {}, empty('Nothing here yet', 'Changes people make show up here.')));
    };
    const again = (append) => load(append).catch((e) => toast(e.message, { error: true }));
    who.addEventListener('change', () => again()); kind.addEventListener('change', () => again()); more.addEventListener('click', () => again(true));
    await load();
    return [h('div', { class: 'bar-picks source-picks' }, who, kind), list, more];
  }));
}
