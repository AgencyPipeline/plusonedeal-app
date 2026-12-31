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

export function whatsapp({ refresh }) {
  const state = h('div', { class: 'wa' }); const past = h('section', { hidden: true }); const live = h('p', { class: 'visually-hidden', role: 'status' });
  const el = page('WhatsApp', 'Link the number whose groups you want to follow. PlusOneDeal reads and never sends.', live, state, past);
  const form = { country: '91', number: '', method: 'code', agree: false }; // kept while this screen is open, so a new code takes one tap
  let shown = ''; let skew = 0; let timer; let tick; let d; let wasLinking = false; let lastState; let lastHead;

  const load = async () => {
    clearTimeout(timer);
    try { d = await api('/whatsapp'); skew = d.now - Date.now(); draw(); } catch (e) { if (!d) { state.replaceChildren(h('p', {}, e.message, ' ', h('button', { onclick: load }, 'Try again'))); return; } }
    timer = setTimeout(() => { if (el.isConnected) load(); }, document.hidden ? 15000 : linking() || d.server?.unlinking ? 2000 : 8000);
  };
  const linking = () => d?.pairing && ['requested', 'waiting'].includes(d.pairing.state);

  async function start(button) {
    const digits = form.number.replace(/\D/g, '').replace(/^0+/, '');
    const phone = digits.startsWith(form.country) && digits.length > 10 ? digits : `${form.country}${digits}`;
    if (await act(button, () => api('/whatsapp/pair', { method: 'POST', body: { method: form.method, phone, agree: form.agree, wording: d.consent.wording } }))) load();
  }
  const again = () => (form.agree && (form.method === 'qr' || form.number) ? h('button', { class: 'primary', onclick: (e) => start(e.target) }, form.method === 'qr' ? 'Get a new QR code' : 'Get a new code') : null);

  function linkForm() {
    const country = select(COUNTRIES, form.country, { onchange: () => { form.country = country.value; } });
    const number = h('input', { type: 'tel', inputMode: 'tel', autocomplete: 'off', required: true, value: form.number, placeholder: '98765 43210', oninput: () => { form.number = number.value; } });
    const numbers = h('div', { class: 'form-grid' }, field('Country', country), field('WhatsApp number', number)); numbers.hidden = form.method === 'qr';
    const method = select(METHODS, form.method, { onchange: () => { form.method = method.value; numbers.hidden = form.method === 'qr'; number.required = !numbers.hidden; go.textContent = label(); } }); number.required = !numbers.hidden;
    const label = () => (form.method === 'qr' ? 'Show the QR code' : 'Get the code');
    const box = h('input', { type: 'checkbox', checked: form.agree, onchange: () => { form.agree = box.checked; go.disabled = !box.checked; } });
    const go = h('button', { class: 'primary', disabled: !form.agree }, label());
    return h('form', { class: 'panel', onsubmit: (e) => { e.preventDefault(); start(go); } }, h('h2', {}, 'Link a number'), field('How to link', method), numbers,
      h('label', { class: 'agree' }, box, h('span', {}, d.consent.statement)), h('div', { class: 'actions' }, go));
  }

  function waiting() {
    const p = d.pairing; if (!p.mine) return box('wait', 'Someone is linking WhatsApp now', 'The code is shown only to the person who asked for it.', h('div', { class: 'actions' }, h('button', { onclick: async (e) => { if (await act(e.target, () => api('/whatsapp/cancel', { method: 'POST' }), 'Linking cancelled')) load(); } }, 'Cancel it')));
    const left = h('span', { class: 'left' }); const end = p.shownUntil;
    const cancel = h('button', { onclick: async () => { if (await act(cancel, () => api('/whatsapp/cancel', { method: 'POST' }), 'Linking cancelled')) load(); } }, 'Cancel');
    const code = p.code && `${p.code.slice(0, 4)}-${p.code.slice(4)}`;
    clearInterval(tick);
    if (end) { const run = () => { const ms = end - (Date.now() + skew); left.textContent = ms > 0 ? `A fresh one replaces it in ${clock(ms)}` : 'Getting a fresh one'; if (!left.isConnected && tick) clearInterval(tick); }; run(); tick = setInterval(run, 1000); }
    return h('div', { class: 'panel link-now' }, h('h2', {}, p.method === 'qr' ? 'Scan this with the phone' : `Type this code on the phone${p.tail ? ` ending ${p.tail}` : ''}`),
      h('ol', { class: 'steps' }, STEPS[p.method].map((s) => h('li', {}, s))),
      code ? h('div', { class: 'code-row' }, h('strong', { class: 'pair-code', 'aria-label': `Code ${p.code.split('').join(' ')}` }, code), h('button', { onclick: (e) => act(e.target, () => navigator.clipboard.writeText(p.code), 'Code copied') }, 'Copy')) : p.qr ? qrSvg(p.qr) : h('p', { class: 'getting' }, 'Asking WhatsApp for a code. This takes a few seconds.'),
      (code || p.qr) && h('p', { class: 'hint' }, left, `. Linking stays open until ${fullTime(p.expiresAt).split(', ').at(-1)}.`), h('div', { class: 'actions' }, cancel));
  }

  function connected() {
    let sure = false; const s = d.sources;
    const off = h('button', { class: 'danger', onclick: async () => {
      if (!sure) { sure = true; off.textContent = 'Yes, disconnect WhatsApp'; ask.hidden = false; setTimeout(() => { sure = false; off.textContent = 'Disconnect'; ask.hidden = true; }, 10000); return; }
      if (await act(off, () => api('/whatsapp/disconnect', { method: 'POST' }), 'Disconnecting')) load();
    } }, 'Disconnect');
    const ask = h('p', { hidden: true }, 'New posts will stop, and every group and chat goes back to off. Saved listings stay. To start again someone must link the number again.');
    return { ask, off, text: `${s.groups ?? 0} groups and ${s.chats ?? 0} personal chats are on, out of ${s.found} found.` };
  }

  const box = (tone, title, text, ...rest) => h('div', { class: `panel wa-box` }, h('h2', {}, h('span', { class: `dot dot-${tone}` }), title), text && h('p', {}, text), ...rest);

  function draw() {
    const s = d.server; const p = d.pairing;
    const key = JSON.stringify([s && [s.online, s.state, s.linked, s.unlinking, !s.online && ago(s.lastSeenAt)], p && [p.id, p.state, p.code, p.qr], d.sources, d.history[0]]);
    past.hidden = !d.history.length;
    if (key === shown) return; shown = key; // do not disturb someone who is typing
    const lastUnlink = d.history[0]?.event === 'unlinked_check_phone' && h('p', { class: 'warn' }, 'The phone could not be told. On the phone, open WhatsApp, Settings, Linked devices, and log out the device yourself.');
    const failed = p && ['failed', 'expired'].includes(p.state) && FAILED[p.reason ?? 'expired'];
    let view;
    if (!s) view = [box('off', 'The bridge is not connected yet', 'Linking starts here once the operator has installed the bridge on the server. Nothing can be linked before that, so there is no code to show yet.', !d.secretSet && h('p', { class: 'hint' }, 'For the operator: the shared bridge secret has not been added to PlusOneDeal either. The runbook has the steps.'))];
    else if (!s.online) view = [box('bad', 'The server is not answering', `It last answered ${ago(s.lastSeenAt)}. Ask the operator to check it. You do not need to link WhatsApp again.`)];
    else if (s.unlinking) view = [box('wait', 'Disconnecting', 'This takes a few seconds.')];
    else if (s.state === 'connected') { const c = connected(); view = [box('good', 'WhatsApp is connected', c.text, h('div', { class: 'actions' }, h('a', { class: 'button primary', href: '#/groups' }, 'Choose groups and chats'), c.off), c.ask)]; }
    else if (linking()) view = [waiting()];
    else if (s.state === 'blocked') { const c = connected(); view = [box('bad', 'WhatsApp refused the connection', 'Open WhatsApp on the phone and read any message there. PlusOneDeal has stopped trying, to protect the number.', s.linked && h('div', { class: 'actions' }, c.off), c.ask)]; }
    else if (['connecting', 'starting'].includes(s.state)) view = [box('wait', 'Reconnecting', 'The server is connecting to WhatsApp by itself. You do not need to link again.')];
    else view = [failed ? box('bad', failed[0], failed[1], again() && h('div', { class: 'actions' }, again())) : s.linked ? box('bad', 'WhatsApp is logged out', 'The link was removed on the phone, so new posts are not arriving. Link the number again below.') : box('off', 'WhatsApp is not linked yet', null, lastUnlink), linkForm()];
    if (state.contains(document.activeElement) && document.activeElement.matches('input[type=tel]')) { shown = ''; if (view.length > 1) return; }
    state.replaceChildren(...view);
    const head = state.querySelector('h2')?.textContent ?? ''; live.textContent = head;
    if (lastHead !== undefined && head !== lastHead) el.scrollIntoView({ block: 'start' }); // the new step is at the top; a phone may be scrolled down
    lastHead = head;
    const now = s && [s.state, s.online, s.linked, s.unlinking].join(); if (lastState !== undefined && now !== lastState) refresh(); lastState = now;
    if (wasLinking && s?.state === 'connected') { toast('WhatsApp is connected. Now choose your groups.', { href: '#/groups' }); }
    wasLinking = Boolean(linking());
    past.replaceChildren(h('h2', {}, 'Connection history'), h('ul', { class: 'history' }, d.history.map((x) => h('li', {}, h('span', {}, EVENTS[x.event] ?? x.event, x.person && `, by ${x.person}`), time(x.at)))),
      h('p', { class: 'hint' }, `If the phone logs this link out, everyone who manages WhatsApp gets one email, and one reminder after a day.${d.emailMissing.length ? ` Email cannot reach ${d.emailMissing.join(' or ')} yet, so tell them yourself.` : ''}`));
  }
  state.append(h('p', { class: 'loading' }, 'Loading…')); setTimeout(load);
  return el;
}
