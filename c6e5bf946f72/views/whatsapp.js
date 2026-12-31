import { act, ago, api, field, fullTime, h, page, select, time, toast } from '../lib.js';
import { qrSvg } from '../qr.js';

const COUNTRIES = [['91', 'India +91'], ['971', 'UAE +971'], ['1', 'USA, Canada +1'], ['44', 'UK +44'], ['65', 'Singapore +65'], ['61', 'Australia +61'], ['966', 'Saudi Arabia +966'], ['974', 'Qatar +974'], ['968', 'Oman +968'], ['965', 'Kuwait +965'], ['973', 'Bahrain +973'], ['60', 'Malaysia +60'], ['49', 'Germany +49'], ['977', 'Nepal +977'], ['94', 'Sri Lanka +94'], ['880', 'Bangladesh +880'], ['', 'Other: type it in full']];
const METHODS = [['code', 'With a code: best on this phone'], ['qr', 'With a QR code: this screen and a second phone']];
const EVENTS = {
  connected: 'Connected', logged_out: 'Logged out of WhatsApp', blocked: 'WhatsApp refused the connection', dropped: 'Lost the connection to WhatsApp', silent: 'The server stopped answering',
  server_back: 'The server is answering again', unlinked: 'Disconnected in PlusOneDeal', unlinked_check_phone: 'Disconnected in PlusOneDeal while the phone could not be told',
};
const FAILED = {
  refused: ['WhatsApp did not accept that number', 'Check the number, and that it is registered on WhatsApp. Then try again.'], blocked: ['WhatsApp refused the link', 'Open WhatsApp on the phone and read any message there before you try again.'],
  failed: ['Linking did not finish', 'WhatsApp could not be reached. Try again in a few minutes.'], expired: ['The time ran out', 'Nothing was linked. Get a new code when the phone is in your hand.'],
};
const STEPS = {
  code: ['Open WhatsApp on the phone with this number.', 'Go to Settings, then Linked devices.', 'Tap Link a device, then Link with phone number instead.', 'Type the code below.'],
  qr: ['Open WhatsApp on the phone with this number.', 'Go to Settings, then Linked devices.', 'Tap Link a device.', 'Point the phone at the code below.'],
};
const clock = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

export function whatsapp({ refresh }) {
  const top = h('div', { class: 'wa' }); const list = h('div', { class: 'wa' }); const add = h('div', { class: 'wa' }); const foot = h('p', { class: 'hint', hidden: true }); const live = h('p', { class: 'visually-hidden', role: 'status' });
  const el = page('Connect WhatsApp', 'Everyone links their own number here. PlusOneDeal reads the groups you switch on and never sends.', live, top, list, add, foot);
  const form = { country: '91', number: '', method: 'code', agree: false, account: null }; // kept while this screen is open, so a new code takes one tap
  let opened = false; let drawn = {}; let skew = 0; let timer; let tick; let d; let before; const busy = new Set();

  const load = async () => {
    clearTimeout(timer);
    try { d = await api('/whatsapp'); skew = d.now - Date.now(); draw(); } catch (e) { if (!d) { top.replaceChildren(h('p', {}, e.message, ' ', h('button', { onclick: load }, 'Try again'))); return; } }
    timer = setTimeout(() => { if (el.isConnected) load(); }, document.hidden ? 15000 : d?.accounts.some((a) => linking(a) || a.unlinking) ? 2000 : 8000);
  };
  const linking = (a) => a.pairing && ['requested', 'waiting'].includes(a.pairing.state);
  const post = (a, what, done) => async (e) => { if (await act(e.target, () => api(`/whatsapp/${a.id}${what}`, { method: what ? 'POST' : 'DELETE' }), done)) load(); };

  async function start(button) {
    const digits = form.number.replace(/\D/g, '').replace(/^0+/, '');
    const phone = digits.startsWith(form.country) && digits.length > 10 ? digits : `${form.country}${digits}`;
    if (await act(button, () => api('/whatsapp/pair', { method: 'POST', body: { method: form.method, phone, account: form.account, agree: form.agree, wording: d.consent.wording } }))) { opened = false; drawn = {}; load(); }
  }
  const link = (a) => () => { form.account = a?.id ?? null; opened = true; draw(); add.scrollIntoView({ block: 'start' }); add.querySelector('select')?.focus({ preventScroll: true }); };

  function linkForm(again) {
    const country = select(COUNTRIES, form.country, { onchange: () => { form.country = country.value; } });
    const number = h('input', { type: 'tel', inputMode: 'tel', autocomplete: 'off', value: form.number, placeholder: '98765 43210', oninput: () => { form.number = number.value; } });
    const numbers = h('div', { class: 'form-grid' }, field('Country', country), field('WhatsApp number', number));
    const method = select(METHODS, form.method, { onchange: () => { form.method = method.value; show(); } });
    const box = h('input', { type: 'checkbox', checked: form.agree, onchange: () => { form.agree = box.checked; go.disabled = !box.checked; } });
    const go = h('button', { class: 'primary', disabled: !form.agree });
    const show = () => { numbers.hidden = form.method === 'qr'; number.required = !numbers.hidden; go.textContent = form.method === 'qr' ? 'Show the QR code' : 'Get the code'; }; show();
    const form_ = h('form', { class: 'panel', onsubmit: (e) => { e.preventDefault(); start(go); } }, h('h2', {}, again ? `Link ${again.label} again` : 'Link your WhatsApp'), field('How to link', method), numbers,
      h('label', { class: 'agree' }, box, h('span', {}, d.consent.statement)), h('div', { class: 'actions' }, go, d.accounts.length > 0 && h('button', { type: 'button', onclick: () => { opened = false; form.account = null; draw(); } }, 'Not now')));
    return [form_, h('div', { class: 'panel how' }, h('h2', {}, 'What happens next'), h('ol', { class: 'steps' }, ['Get the code or the QR code here.', 'On your phone open WhatsApp, Settings, Linked devices, Link a device.', 'Type the code or scan the QR code.', 'Come back and switch on the groups to read.'].map((t) => h('li', {}, t))))];
  }

  function code(a) {
    const p = a.pairing; const left = h('span', { class: 'left' }); const end = p.shownUntil; const text = p.code && `${p.code.slice(0, 4)}-${p.code.slice(4)}`;
    clearInterval(tick);
    if (end) { const run = () => { const ms = end - (Date.now() + skew); left.textContent = ms > 0 ? `A fresh one replaces it in ${clock(ms)}` : 'Getting a fresh one'; if (!left.isConnected && tick) clearInterval(tick); }; run(); tick = setInterval(run, 1000); }
    return h('div', { class: 'panel link-now' }, h('h2', {}, p.method === 'qr' ? 'Scan this with the phone' : `Type this code on the phone${p.tail ? ` ending ${p.tail}` : ''}`),
      h('ol', { class: 'steps' }, STEPS[p.method].map((s) => h('li', {}, s))),
      text ? h('div', { class: 'code-row' }, h('strong', { class: 'pair-code', 'aria-label': `Code ${p.code.split('').join(' ')}` }, text), h('button', { onclick: (e) => act(e.target, () => navigator.clipboard.writeText(p.code), 'Code copied') }, 'Copy')) : p.qr ? qrSvg(p.qr) : h('p', { class: 'getting' }, 'Asking WhatsApp for a code. This takes a few seconds.'),
      (text || p.qr) && h('p', { class: 'hint' }, left, `. Linking stays open until ${fullTime(p.expiresAt).split(', ').at(-1)}.`), h('div', { class: 'actions' }, h('button', { onclick: post(a, '/cancel', 'Linking cancelled') }, 'Cancel')));
  }

  /** What to say about one account: [dot, state, text]. While the server is silent nothing newer is known. */
  function standing(a) {
    const mine = a.mine; const on = `${plural(a.sources.groups, 'group is', 'groups are')} on${mine && a.sources.chats ? `, and ${plural(a.sources.chats, 'personal chat', 'personal chats')}` : ''}, out of ${a.sources.found} found.`;
    const failed = a.pairing && ['failed', 'expired'].includes(a.pairing.state) && FAILED[a.pairing.reason ?? 'expired'];
    if (!d.server?.online) return ['off', a.linked ? 'Not known right now' : 'Not linked', a.linked ? `The server is not answering. It last reported on this number ${a.lastSeenAt ? ago(a.lastSeenAt) : 'a while ago'}.` : null];
    if (a.unlinking) return ['wait', 'Disconnecting', 'This takes a few seconds.'];
    if (linking(a)) return ['wait', 'Being linked', mine ? null : 'The code is shown only to the person linking it.'];
    if (a.state === 'connected') return ['good', 'Connected', a.sources.groups + (a.sources.chats ?? 0) ? on : `${on} ${mine ? 'Choose which ones to read.' : ''}`];
    if (a.state === 'blocked') return ['bad', 'Refused by WhatsApp', 'Open WhatsApp on the phone and read any message there. PlusOneDeal has stopped trying, to protect the number.'];
    if (a.linked && ['connecting', 'starting'].includes(a.state)) return ['wait', 'Reconnecting', 'The server is connecting to WhatsApp by itself. Nobody needs to link again.'];
    if (failed) return ['bad', failed[0], failed[1]];
    if (a.linked) return ['bad', 'Logged out', `The link was removed on the phone, so new posts are not arriving. ${mine ? 'Link the number again.' : `${a.owner ?? 'The person who linked it'} has to link it again.`}`];
    return ['off', 'Not linked', a.history[0]?.event === 'unlinked_check_phone' ? 'The phone could not be told. On the phone, open WhatsApp, Settings, Linked devices, and log out the device yourself.' : null];
  }

  function card(a) {
    const [tone, state, text] = standing(a); const online = d.server?.online; let sure = false;
    const ask = h('p', { hidden: true }, 'New posts will stop, and every group and chat of this number goes back to off. Saved listings stay. To start again the number must be linked again.');
    const off = h('button', { class: 'danger', onclick: async () => {
      if (!sure) { sure = true; off.textContent = 'Yes, disconnect it'; ask.hidden = false; setTimeout(() => { sure = false; off.textContent = 'Disconnect'; ask.hidden = true; }, 10000); return; }
      if (await act(off, () => api(`/whatsapp/${a.id}/disconnect`, { method: 'POST' }), online ? 'Disconnecting' : 'It will be disconnected as soon as the server answers')) load();
    } }, 'Disconnect');
    const name = h('h2', {}, a.label);
    const rename = h('button', { class: 'quiet', onclick: () => {
      busy.add(a.id); const input = h('input', { value: a.label, maxLength: 60, required: true, 'aria-label': 'Name of this WhatsApp' }); const save = h('button', {}, 'Save'); const close = () => { busy.delete(a.id); drawn = {}; load(); };
      head.replaceChildren(h('form', { class: 'rename', onsubmit: async (e) => { e.preventDefault(); if (await act(save, () => api(`/whatsapp/${a.id}`, { method: 'PUT', body: { label: input.value } }), 'Name saved')) close(); } }, input, save, h('button', { type: 'button', onclick: close }, 'Cancel'))); input.select();
    } }, 'Rename');
    const head = h('div', { class: 'wa-head' }, name, rename);
    const canLink = a.mine && online && !a.unlinking && !linking(a) && ['not_paired', 'logged_out'].includes(a.state);
    return h('article', { class: 'panel wa-box' }, head, h('p', { class: 'wa-state' }, h('span', { class: `dot dot-${tone}` }), h('strong', {}, state), !a.mine && a.owner && h('span', { class: 'hint' }, `Linked by ${a.owner}`)), text && h('p', {}, text), a.waiting > 0 && online && h('p', { class: 'hint' }, `${plural(a.waiting, 'post is', 'posts are')} waiting on the server to be sent here.`),
      h('div', { class: 'actions' }, canLink && h('button', { class: 'primary', onclick: link(a) }, a.linked ? 'Link again' : 'Link this number'), a.linked && !a.unlinking && a.sources.found > 0 && h('a', { class: `button${a.state === 'connected' ? ' primary' : ''}`, href: `#/groups?wa=${a.id}` }, a.mine ? 'Choose groups and chats' : 'Choose groups'),
        !a.mine && linking(a) && h('button', { onclick: post(a, '/cancel', 'Linking cancelled') }, 'Cancel linking'), a.linked && !a.unlinking && off, !a.linked && !linking(a) && a.state !== 'connected' && h('button', { onclick: post(a, '', 'Removed from the list') }, 'Remove')), ask,
      a.history.length > 0 && h('details', { class: 'fold' }, h('summary', {}, 'Connection history'), h('ul', { class: 'history' }, a.history.map((x) => h('li', {}, h('span', {}, EVENTS[x.event] ?? x.event, x.person && `, by ${x.person}`), time(x.at))))));
  }

  const box = (tone, title, text, ...rest) => h('div', { class: 'panel wa-box' }, h('h2', {}, h('span', { class: `dot dot-${tone}` }), title), text && h('p', {}, text), ...rest);
  /** Draws a part only when it changed, so nobody is disturbed while typing or reading. */
  const part = (name, place, key, make) => { const k = JSON.stringify(key); if (drawn[name] === k) return; drawn[name] = k; place.replaceChildren(...[make()].flat().filter(Boolean)); };

  function draw() {
    const s = d.server; const mine = d.accounts.filter((a) => a.mine); const active = mine.find(linking);
    part('top', top, [s && [s.online, !s.online && ago(s.lastSeenAt)], d.secretSet, d.manage], () => (!s
      ? box('off', 'The WhatsApp server is not connected yet', 'It has never called PlusOneDeal. Linking starts here once the operator has installed the bridge on the server. Until then there is no code to show.', h('p', {}, 'When it is ready, this is all you do:'), h('ol', { class: 'steps' }, ['Press Get the code, or choose the QR code.', 'On your phone open WhatsApp, Settings, Linked devices, Link a device.', 'Type the code or scan the QR code.', 'Switch on the groups to read.'].map((t) => h('li', {}, t))), d.manage && h('p', { class: 'hint' }, d.secretSet ? 'The shared secret is saved in PlusOneDeal. The bridge on the server has to start and use the same one.' : 'The shared secret has not been added to PlusOneDeal yet. The runbook has the steps.'))
      : !s.online ? box('bad', 'The server is not answering', `It last answered ${ago(s.lastSeenAt)}. Ask the operator to check it. Nobody needs to link WhatsApp again.`)
        : h('p', { class: 'server-ok' }, h('span', { class: 'dot dot-good' }), 'The WhatsApp server is connected and answering.')));
    if (active) { opened = false; part('add', add, [active.id, active.pairing.id, active.pairing.code, active.pairing.qr], () => code(active)); }
    else {
      const again = d.accounts.find((a) => a.id === form.account); const open = d.mayLink && s?.online && (opened || !mine.length);
      part('add', add, [open, form.account, d.mayLink, Boolean(s?.online), mine.length], () => (open ? linkForm(again) : d.mayLink && s?.online && h('div', { class: 'actions' }, h('button', { onclick: link(null) }, 'Link another number'))));
    }
    if (add.previousElementSibling !== (active ? top : list)) (active ? top : list).after(add); // a code to type comes first
    if (!busy.size) part('list', list, [d.accounts.map((a) => ({ ...a, lastSeenAt: null, pairing: a.pairing && [a.pairing.id, a.pairing.state] })), s?.online], () => d.accounts.map(card));
    foot.hidden = !d.accounts.length;
    foot.textContent = `If a phone logs out, its owner and everyone who manages WhatsApp get one email, and one reminder after a day.${d.emailMissing.length ? ` Email cannot reach ${d.emailMissing.join(' or ')} yet, so tell them yourself.` : ''}`;
    const now = Object.fromEntries(d.accounts.map((a) => [a.id, linking(a) && a.mine ? 'linking' : a.state])); const key = JSON.stringify([now, s?.online]);
    if (before) {
      const done = mine.find((a) => before.now[a.id] === 'linking' && a.state === 'connected');
      if (done) toast('WhatsApp is connected. Now choose your groups.', { href: `#/groups?wa=${done.id}` });
      if (key !== before.key) { refresh(); live.textContent = d.accounts.map((a) => `${a.label}: ${standing(a)[1]}`).join('. '); }
      if (active && before.now[active.id] !== 'linking') el.scrollIntoView({ block: 'start' }); // the code is at the top; a phone may be scrolled down
    }
    before = { now, key };
  }
  top.append(h('p', { class: 'loading' }, 'Loading…')); setTimeout(load);
  return el;
}
