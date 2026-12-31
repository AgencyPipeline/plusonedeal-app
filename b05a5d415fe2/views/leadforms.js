// The small forms around a lead: when something happens, what a customer wants, moving a stage, a talk, a visit, a new lead.
import { BHKS, TYPES, act, api, bhkText, field, group, h, labelOf, loading, moneyInput, multiSelect, page, rupees, select, toast, what, where } from '../lib.js';
import { MUST_HAVES, QUALIFY } from '../fields.js';
import { ACTIONS, DROP_REASONS, SIDES, SOURCES, STAGES, TALKS, VISIT_STATES, isOpen, owns } from '../leads.js';

const HOUR = 3600000; const DAY = 24 * HOUR;
const DUE = new Intl.DateTimeFormat('en-IN', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
export const dayStart = (t) => new Date(t).setHours(0, 0, 0, 0);
/** "Today, 6:00 pm", "Tomorrow, 11:00 am" or the full day. */
export function dueText(t, now = Date.now()) {
  const days = Math.round((dayStart(t) - dayStart(now)) / DAY); const clock = new Date(t).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
  return days === 0 ? `Today, ${clock}` : days === 1 ? `Tomorrow, ${clock}` : days === -1 ? `Yesterday, ${clock}` : DUE.format(new Date(t));
}
/** One line about what a customer wants, or what an owner offers. */
export const wantsText = (l) => [[bhkText(l.bhk), l.propertyTypes.map((t) => labelOf(TYPES, t)).join(' or ')].filter(Boolean).join(' '), l.locations.join(' or '), l.budgetMin && l.budgetMax ? `${rupees(l.budgetMin)} to ${rupees(l.budgetMax)}` : l.budgetMax ? `up to ${rupees(l.budgetMax)}` : l.budgetMin ? `from ${rupees(l.budgetMin)}` : null].filter(Boolean).join(', ');

const at = (days, hour) => { const d = new Date(); d.setDate(d.getDate() + days); d.setHours(hour, 0, 0, 0); return d.getTime(); };
const local = (t) => { const d = new Date(t); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };
/** A dropdown of likely moments, and a clock for any other. Read the moment from .time */
export function whenInput(label, first = 'tomorrow') {
  const options = [['hour', 'In 1 hour', Date.now() + HOUR], ['evening', 'Today, 6:00 pm', at(0, 18)], ['tomorrow', 'Tomorrow, 11:00 am', at(1, 11)], ['evening2', 'Tomorrow, 6:00 pm', at(1, 18)], ['three', 'In 3 days, 11:00 am', at(3, 11)], ['week', 'In a week, 11:00 am', at(7, 11)], ['month', 'In a month, 11:00 am', at(30, 11)]].filter(([, , t]) => t > Date.now());
  const exact = h('input', { type: 'datetime-local', value: local(at(1, 11)), 'aria-label': `${label}: day and time`, hidden: true });
  const pick = select([...options.map(([k, l]) => [k, l]), ['other', 'Another day or time']], first, { 'aria-label': label, onchange: () => { exact.hidden = pick.value !== 'other'; if (!exact.hidden) exact.focus(); } });
  const el = h('div', { class: 'when' }, pick, exact);
  Object.defineProperty(el, 'time', { get: () => (pick.value === 'other' ? new Date(exact.value).getTime() || null : options.find(([k]) => k === pick.value)[2]) });
  return el;
}
/** What happens next: a likely action or the person's own words, and when. */
function nextInput(action = 'Call') {
  const own = h('input', { type: 'text', maxLength: 120, 'aria-label': 'Your own next action', hidden: true });
  const pick = select([...ACTIONS.map((a) => [a, a]), ['', 'Something else']], ACTIONS.includes(action) ? action : 'Call', { onchange: () => { own.hidden = pick.value !== ''; if (!own.hidden) own.focus(); } });
  const when = whenInput('When');
  return { el: h('div', { class: 'form-grid' }, h('div', { class: 'when' }, field('Next action', pick), own), group('When', when)), read: () => ({ nextAction: pick.value || own.value.trim(), nextAt: when.time }) };
}

/** A question over the page. `fields` is what it shows; `send` saves and may throw. Resolves when it is saved or closed. */
export function ask(title, fields, label, send, { danger = false } = {}) {
  return new Promise((done) => {
    let saved = null;
    const go = h('button', { class: danger ? 'danger' : 'primary', type: 'submit' }, label); const close = () => box.close();
    const box = h('dialog', { class: 'ask', 'aria-label': title }, h('form', { onsubmit: async (e) => { e.preventDefault(); saved = await act(go, send); if (saved) box.close(); } }, h('h2', {}, title), fields, h('div', { class: 'actions' }, go, h('button', { type: 'button', onclick: close }, 'Cancel'))));
    box.addEventListener('close', () => { box.remove(); done(saved); });
    document.body.append(box); box.showModal();
  });
}

/** Which property a visit is for: one from the shortlist, or in words. */
function visitInput(shortlist) {
  const words = h('input', { type: 'text', maxLength: 160, 'aria-label': 'Which property, in words', placeholder: 'Building and flat number' }); const name = (l) => [what(l), where(l)].filter(Boolean).join(' in ').slice(0, 160);
  const pick = shortlist.length > 0 && select([...shortlist.map((l) => [l.id, name(l)]), ['', 'Another property']], shortlist[0].id, { onchange: () => { words.hidden = pick.value !== ''; } }); words.hidden = Boolean(pick);
  const when = whenInput('When is the visit');
  return { el: h('div', { class: 'form-grid' }, h('div', { class: 'when' }, pick ? [field('Which property', pick), words] : field('Which property', words)), group('When is the visit', when)),
    read: () => { const l = pick && shortlist.find((x) => x.id === pick.value); return { listingId: l ? l.id : null, place: l ? name(l) : words.value.trim(), at: when.time }; } };
}

/** Moves a lead. Each stage asks only for what it needs. Resolves to the moved lead, or null. */
export async function moveLead(lead, to) {
  if (to === lead.stage) return null;
  const send = (more) => api(`/leads/${lead.id}/stage`, { method: 'PUT', body: { stage: to, from: lead.stage, ...more } }); let r;
  if (to === 'Drop') {
    const why = select(DROP_REASONS, '', { required: true }, 'Choose');
    r = await ask(`Drop ${lead.customer}?`, [field('Why', why), h('p', { class: 'hint' }, 'The lead leaves the board and stops matching posts. You can bring it back later.')], 'Drop the lead', () => send({ reason: why.value }), { danger: true });
  } else if (to === 'Closed') {
    r = await ask(`Deal closed with ${lead.customer}?`, h('p', {}, 'Well done. In three days you are reminded to ask who else they know. That is where the plus one deal comes from.'), 'Yes, it is closed', () => send({}));
  } else if (to === 'Site Visit') {
    const { shortlist } = await api(`/leads/${lead.id}`).catch((e) => { toast(e.message, { error: true }); return {}; }); if (!shortlist) return null;
    const v = visitInput(shortlist); r = await ask(`Plan a site visit for ${lead.customer}`, v.el, 'Plan the visit', () => send({ visit: v.read() }));
  } else {
    const n = nextInput(to === 'Booking' ? 'Collect documents' : to === 'Qualified' ? 'Send options' : 'Call'); r = await ask(`Move ${lead.customer} to ${to}`, [h('p', { class: 'hint' }, 'Every open lead has a next step, so nobody is forgotten.'), n.el], `Move to ${to}`, () => send(n.read()));
  }
  if (r?.lead) { toast(`${lead.customer} is now in ${to}`, { key: 'move' }); window.dispatchEvent(new Event('leads')); }
  return r?.lead ?? null;
}
/** The stage dropdown on a card and on the open lead. */
export function stageSelect(lead, user, done) {
  if (!user.can.includes('leads_edit')) return h('span', { class: 'hint' }, lead.stage);
  const el = select(STAGES.map((s) => [s, s]), lead.stage, { 'aria-label': `Stage of ${lead.customer}`, onchange: async () => { const to = el.value; el.value = lead.stage; const moved = await moveLead(lead, to); if (moved) done?.(moved); } });
  return el;
}

/** What was said, and what happens next. */
export async function logTalk(lead) {
  const kind = select(TALKS, 'call'); const text = h('textarea', { rows: 3, maxLength: 2000, required: true, placeholder: 'What did they say?' }); const n = isOpen(lead.stage) ? nextInput() : null;
  const r = await ask(`Follow up with ${lead.customer}`, [h('div', { class: 'form-grid' }, field('How', kind)), field('What happened', text), n && h('h3', {}, 'What happens next'), n?.el].filter(Boolean), 'Save', async () => {
    await api(`/leads/${lead.id}/log`, { method: 'POST', body: { kind: kind.value, body: text.value, ...n?.read() } }); if (!n && lead.nextAt) await api(`/leads/${lead.id}/next`, { method: 'DELETE' }); return true;
  });
  if (r) { toast('Saved'); window.dispatchEvent(new Event('leads')); }
  return r;
}
export async function planVisit(lead, shortlist) {
  const v = visitInput(shortlist); const r = await ask(`Plan a site visit for ${lead.customer}`, v.el, 'Plan the visit', () => api(`/leads/${lead.id}/visits`, { method: 'POST', body: v.read() })); if (r) toast('Visit planned'); return r;
}
export async function visitDone(lead, visit) {
  const state = select(VISIT_STATES.filter(([k]) => k !== 'planned'), '', { required: true }, 'Choose'); const said = h('textarea', { rows: 3, maxLength: 1000, placeholder: 'What they liked, and what stops them' });
  const r = await ask(`How did the visit go?`, [h('p', {}, visit.place), field('Result', state), field('What they said', said)], 'Save', () => api(`/leads/${lead.id}/visits/${visit.id}`, { method: 'PUT', body: { state: state.value, feedback: said.value } })); if (r) toast('Saved'); return r;
}

/** What a customer wants, or what an owner has. read() gives the values, or null after saying what is wrong. */
export function wantsFields(r = {}, side = () => 'buy') {
  const types = multiSelect(TYPES, r.propertyTypes ?? [], 'Any property'); const bhk = multiSelect(BHKS, r.bhk ?? [], 'Any BHK'); const min = moneyInput(r.budgetMin, 'Lowest amount'); const max = moneyInput(r.budgetMax, 'Highest amount');
  const places = h('input', { type: 'text', value: (r.locations ?? []).join(', '), placeholder: 'Naigaon, Vasai, Star City' }); const q = r.qualify ?? {};
  const answers = Object.entries(QUALIFY).map(([key, [label, options]]) => [key, label, select(options, q[key], {}, 'Not asked yet')]); const must = multiSelect([['none', 'Nothing special'], ...MUST_HAVES], q.noMustHaves ? ['none'] : q.mustHaves ?? [], 'Not asked yet'); const notes = h('textarea', { rows: 2, maxLength: 1000, value: q.notes ?? '' });
  const asked = h('details', { class: 'fold', open: Object.keys(q).length > 0 }, h('summary', {}, 'Questions to qualify them'), h('div', { class: 'form-grid' }, answers.map(([, label, el]) => field(label, el)), group('Must-haves', must)), field('Anything else they said', notes));
  const el = h('div', { class: 'stack' }, h('div', { class: 'form-grid' }, group('Property', types), group('BHK', bhk), group('Lowest amount', min), group('Highest amount', max, 'A month for rentals'), field('Areas or societies', places, 'Separate with commas')), asked);
  el.sync = () => { asked.hidden = owns(side()); }; el.sync();
  return { el, read: () => {
    if ([min.rupees, max.rupees].some(Number.isNaN)) { toast('Amounts must be numbers, for example 85 lakh.', { error: true }); return null; }
    return { propertyTypes: types.values, bhk: bhk.values, budgetMin: min.rupees, budgetMax: max.rupees, locations: places.value.split(',').map((s) => s.trim()).filter(Boolean),
      qualify: owns(side()) ? {} : { ...Object.fromEntries(answers.map(([key, , x]) => [key, x.value])), mustHaves: must.values.filter((v) => v !== 'none'), noMustHaves: must.values.includes('none'), notes: notes.value } };
  } };
}

const FROM_POST = { buy_requirement: 'buy', rent_requirement: 'rent', sale: 'sell', rent: 'let' };
/** A new lead: by hand, from a post, or as the plus one of an earlier deal. */
export function addLead({ user, query }) {
  const slot = h('div', {}, loading()); const postId = query.get('post'); const parentId = query.get('parent');
  (async () => {
    let post = null; let parent = null;
    try { if (postId) post = (await api(`/listings/${postId}`)).listing; if (parentId) parent = (await api(`/leads/${parentId}`)).lead; } catch (e) { toast(e.message, { error: true }); }
    const side = select(SIDES.map(([k, one]) => [k, one]), post ? FROM_POST[post.intent] ?? 'buy' : SIDES.some(([k]) => k === query.get('side')) ? query.get('side') : 'buy', { onchange: () => wants.el.sync() });
    const name = h('input', { type: 'text', required: true, maxLength: 80, autocomplete: 'off', value: post?.senderName ?? post?.contact ?? '' }); const phone = h('input', { type: 'tel', maxLength: 30, autocomplete: 'off', value: post ? (post.phones[0] ?? post.senderPhone ?? '') && `+${post.phones[0] ?? post.senderPhone}` : '' }); const email = h('input', { type: 'email', maxLength: 120, autocomplete: 'off' });
    const source = select(SOURCES, post ? 'whatsapp' : parent ? 'referral' : '', { required: true }, 'Choose');
    const wants = wantsFields(post ? { propertyTypes: post.propertyType ? [post.propertyType] : [], bhk: post.bhk, budgetMin: null, budgetMax: post.priceMax ?? post.priceMin, locations: [post.building ?? post.locality].filter(Boolean) } : {}, () => side.value);
    const note = h('textarea', { rows: 2, maxLength: 2000 }); const next = nextInput(); const save = h('button', { class: 'primary', type: 'submit' }, 'Add the lead');
    const who = user.can.includes('assign') && select([[user.id, `${user.name} (you)`]], user.id); if (who) api('/team').then((d) => who.append(...d.people.filter((p) => p.id !== user.id).map((p) => h('option', { value: p.id }, p.name))), () => {});
    const send = async (force) => {
      const w = wants.read(); if (!w) return; save.disabled = true;
      try {
        const r = await api('/leads', { method: 'POST', body: { side: side.value, name: name.value, phone: phone.value, email: email.value, source: source.value, note: note.value, listingId: post?.id, parentId: parent?.id, assignedTo: who ? who.value : undefined, force, ...w, ...next.read() } });
        toast(r.known ? 'Added. This customer was already known by their number.' : 'Lead added'); window.location.hash = `#/lead/${r.id}`;
      } catch (e) {
        if (e.data?.duplicateOf) { twin.hidden = false; twin.replaceChildren(h('p', {}, e.message), h('div', { class: 'actions' }, h('a', { class: 'button', href: `#/lead/${e.data.duplicateOf}` }, 'Open that lead'), h('button', { type: 'button', onclick: () => send(true) }, 'Add another anyway'))); twin.scrollIntoView({ block: 'center' }); } else toast(e.message, { error: true });
      } finally { save.disabled = false; }
    };
    const twin = h('div', { class: 'panel warn', role: 'alert', hidden: true });
    slot.replaceChildren(...[post && h('p', { class: 'hint' }, 'Taken from the post: ', h('a', { href: `#/listing/${post.id}` }, [what(post), where(post)].filter(Boolean).join(' in ')), '. Check every detail with the person.'), parent && h('p', { class: 'hint' }, 'A plus one from ', h('a', { href: `#/lead/${parent.id}` }, parent.customer), '.'),
      h('form', { class: 'panel', onsubmit: (e) => { e.preventDefault(); send(false); } }, h('h2', {}, 'Who'), h('div', { class: 'form-grid' }, field('They are a', side), field('Name', name), field('Phone', phone), field('Email', email), field('Where they came from', source), who && field('Who takes care of them', who)),
        h('h2', {}, 'What it is about'), wants.el, h('h2', {}, 'What happens next'), h('p', { class: 'hint' }, 'Required, so nobody is forgotten.'), next.el, field('Note', note), twin, h('div', { class: 'actions' }, save, h('a', { class: 'button', href: '#/leads' }, 'Cancel')))].filter(Boolean));
  })();
  return page(parentId ? 'Add a plus one' : 'Add a lead', 'One customer, one need. If they also want something else, add a second lead.', slot);
}
