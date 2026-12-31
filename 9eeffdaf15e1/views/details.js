// The forms and lists for deal details, shared by "Add a listing", the review form and the open listing.
import { BHKS, INTENTS, TYPES, act, api, field, group, h, moneyInput, multiSelect, rupees, select, time, toast, what, where, priceText } from '../lib.js';
import { CHECKS, FIELD, GROUPS, METHODS, STALE_DAYS, fieldsFor, grossYield, isOffer, isStale, lastConfirmed, loading, methodsFor } from '../fields.js';
import { intentTag } from '../lib.js';

const SMALL = ['maintenance', 'rentalIncome', 'transfer'];
export class FormError extends Error {}
const money = (el, label) => { if (Number.isNaN(el.rupees)) throw new FormError(`${label} must be a number, for example 85 lakh.`); return el.rupees; };

/** The facts every listing has. read() gives the values or throws a FormError a person can act on. */
export function coreForm(l = {}, { onIntent } = {}) {
  const intent = select(INTENTS, l.intent, { required: true, onchange: () => onIntent?.(intent.value) }, 'Choose');
  const type = select(TYPES, l.propertyType, { required: true }, 'Choose');
  const bhk = multiSelect(BHKS, l.bhk ?? [], 'Not given');
  const min = moneyInput(l.priceMin, 'Price'); const max = moneyInput(l.priceMax > l.priceMin ? l.priceMax : null, 'Highest price');
  const text = (value, maxLength, more = {}) => h('input', { type: 'text', value: value ?? '', maxLength, ...more });
  const area = text(l.areaSqftMin, 12, { inputMode: 'numeric' }); const building = text(l.building, 80); const locality = text(l.locality, 100); const city = text(l.city, 60);
  return {
    el: h('div', { class: 'form-grid' }, field('Post type', intent), field('Property', type), group('BHK', bhk), group('Price or lowest price', min, 'Monthly amount for rentals'), group('Highest price, if a range', max), field('Area in sq ft', area), field('Building or society', building), field('Locality', locality), field('City', city)),
    read: () => ({ intent: intent.value, propertyType: type.value, bhk: bhk.values, priceMin: money(min, 'The price'), priceMax: money(max, 'The highest price'), areaSqftMin: area.value.replace(/,/g, ''), building: building.value, locality: locality.value, city: city.value }),
  };
}

/** Every playbook detail, folded into its groups. A group with answers starts open. */
export function detailsForm(details, intent) {
  const inputs = [];
  const control = (f) => {
    const v = details[f.key];
    if (f.kind === 'choice') { const el = select(f.options, v, {}, 'Not known'); return [el, () => el.value]; }
    if (f.kind === 'money') { const el = moneyInput(v, f.label, SMALL.includes(f.key) ? 1000 : 100000); return [el, () => money(el, f.label)]; }
    const el = h('input', { type: 'text', value: v ?? '', ...(f.kind === 'num' ? { inputMode: 'decimal' } : { maxLength: f.max }) });
    return [el, () => (f.kind === 'num' ? el.value.replace(/,/g, '').trim() : el.value.trim())];
  };
  const groups = GROUPS.map(([key, label]) => {
    const mine = fieldsFor(intent).filter((f) => f.group === key);
    if (!mine.length) return null;
    return h('details', { class: 'fold', open: mine.some((f) => details[f.key] != null) }, h('summary', {}, label), h('div', { class: 'form-grid' }, mine.map((f) => {
      const [el, read] = control(f); inputs.push([f.key, read]);
      const name = f.unit ? `${f.label}, ${f.unit}` : f.label;
      return f.kind === 'money' ? group(name, el, f.hint) : field(name, el, f.hint);
    })));
  }).filter(Boolean);
  return { el: h('div', { class: 'detail-groups' }, groups), read: () => Object.fromEntries(inputs.map(([k, read]) => [k, read()]).filter(([, v]) => v !== '' && v != null)) };
}

/** Run a save that reads a form first. */
export function submit(button, read, send, done) {
  let data;
  try { data = read(); } catch (e) { if (e instanceof FormError) { toast(e.message, { error: true }); return null; } throw e; }
  return act(button, () => send(data), done);
}

export function valueText(key, v) {
  const f = FIELD[key];
  if (f.kind === 'choice') return f.options.find(([k]) => k === v)?.[1] ?? String(v);
  if (f.kind === 'money') return rupees(v);
  if (f.key === 'floor' && v === 0) return 'Ground';
  return f.unit?.startsWith('₹') ? `₹${v}${f.unit.slice(1)}` : f.unit === '%' ? `${v}%` : [f.kind === 'num' ? new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 }).format(v) : v, f.unit].filter(Boolean).join(' ');
}

const MARKS = Object.fromEntries(CHECKS.flatMap(([check, , keys]) => keys.map((k) => [k, check])));

function facts(l) {
  const extra = { area: loading(l) != null && ['Loading', `${loading(l)}% above carpet`], rent: grossYield(l) != null && ['Gross yield', `${grossYield(l)}% a year, estimate`] };
  const shown = GROUPS.map(([key, label]) => {
    const rows = fieldsFor(l.intent).filter((f) => f.group === key && l.details[f.key] != null)
      .map((f) => [f.label, valueText(f.key, l.details[f.key]), isOffer(l) && MARKS[f.key] && !l.checks[MARKS[f.key]]]);
    if (extra[key]) rows.push(extra[key]);
    return rows.length > 0 && h('div', {}, h('h3', {}, label), h('dl', { class: 'wide' }, rows.flatMap(([k, v, open]) => [h('dt', {}, k), h('dd', {}, v, open && h('span', { class: 'unverified' }, 'not verified'))])));
  }).filter(Boolean);
  return shown.length ? h('div', { class: 'fact-groups' }, shown) : h('p', { class: 'hint' }, 'Nothing beyond the basics yet. Add what you learn on the call.');
}

export function detailsSection(l, reload, may) {
  const form = detailsForm(l.details, l.intent); const save = h('button', { class: 'primary' }, 'Save details');
  const edit = h('details', { class: 'fold' }, h('summary', {}, 'Edit deal details'), h('form', { class: 'panel', onsubmit: async (e) => {
    e.preventDefault();
    if (await submit(save, form.read, (details) => api(`/listings/${l.id}/details`, { method: 'PUT', body: { details } }), 'Details saved')) reload();
  } }, form.el, h('div', { class: 'actions' }, save)));
  return h('section', {}, h('h2', {}, 'Deal details'), facts(l), may && edit);
}

const NEEDED = { sale: ['availability', 'price', 'area', 'title', 'approvals', 'possession'], rent: ['availability', 'price', 'area', 'possession'] };

/** What a person has confirmed. Everything else is only what the post claimed. */
export function checksSection(l, reload, may) {
  if (!isOffer(l)) return null;
  const save = (el, check, method, done) => act(el, () => api(`/listings/${l.id}/checks`, { method: 'PUT', body: { check, method } }), done).then((ok) => { if (ok) reload(); else el.value = l.checks[check]?.method ?? 'none'; });
  const still = h('button', { type: 'button', onclick: () => save(still, 'availability', 'owner', 'Marked as still available') }, 'Still available');
  const rows = CHECKS.filter(([k]) => NEEDED[l.intent].includes(k)).map(([key, label]) => {
    const c = l.checks[key];
    const pick = select(methodsFor(key), c?.method ?? 'none', { 'aria-label': `${label}: how it was verified`, onchange: () => save(pick, key, pick.value, pick.value === 'none' ? `${label} is no longer verified` : `${label} verified`) });
    pick.prepend(h('option', { value: 'none' }, 'Not verified')); pick.value = c?.method ?? 'none';
    return h('li', { class: c ? 'checked' : '' }, h('div', {}, h('strong', {}, label), h('span', { class: 'hint' }, c ? [`${METHODS.find(([m]) => m === c.method)?.[1]}, ${c.by}, `, time(c.at)] : key === 'title' ? 'Not verified. Needs a lawyer.' : 'Not verified')), may && pick);
  });
  return h('section', {}, h('h2', {}, 'What is verified'),
    isStale(l) && h('div', { class: 'warn' }, h('span', {}, `Nobody has seen or confirmed this for more than ${STALE_DAYS[l.intent]} days. Last seen `, time(lastConfirmed(l)), '. Ask before you offer it.')),
    h('ul', { class: 'checks' }, rows), may && h('div', { class: 'actions' }, still), h('p', { class: 'hint' }, 'A post is only a claim. Changing a figure removes its verification.'));
}

/** Posts on the other side that fit this one. */
export function counterpartsSection(l) {
  const title = { sale: 'Buyers who may want this', rent: 'Tenants who may want this', buy_requirement: 'Properties that may fit', rent_requirement: 'Properties that may fit' }[l.intent];
  const el = h('section', { hidden: true }, h('h2', {}, title ?? ''));
  if (title) api(`/listings/${l.id}/counterparts`).then(({ listings }) => {
    if (!listings.length) return;
    el.hidden = false;
    el.append(h('ul', { class: 'fits' }, listings.map((x) => h('li', {}, h('a', { href: `#/listing/${x.id}` }, h('span', { class: 'kcard-top' }, intentTag(x.intent), h('span', { class: 'score' }, `${x.score}% fit`)), h('strong', {}, [what(x), where(x)].filter(Boolean).join(' in ')), h('span', { class: 'hint' }, [priceText(x) ?? 'Price not stated', ...x.reasons.filter((r) => r.result !== 'yes').map((r) => r.note)].join(' · ')))))));
  }).catch(() => {}); // an extra: the listing itself is already on screen
  return el;
}

/** Add a listing by hand: an owner on the phone, a walk-in, a developer's unit. */
export function addListing({ user }) {
  let details = {}; let form;
  const slot = h('div');
  const draw = (intent) => { form = detailsForm(details, intent); slot.replaceChildren(form.el); };
  const core = coreForm({}, { onIntent: (v) => { try { details = { ...details, ...form.read() }; } catch { /* keep what was readable before */ } draw(v); } });
  draw('sale');
  const contactName = h('input', { type: 'text', maxLength: 80, autocomplete: 'off' }); const contactPhone = h('input', { type: 'tel', maxLength: 30, autocomplete: 'off' });
  const text = h('textarea', { rows: 3, maxLength: 4000, placeholder: 'Anything worth remembering about it' });
  const save = h('button', { class: 'primary' }, 'Add listing'); const twin = h('div', { class: 'warn', hidden: true, role: 'alert' });
  const send = async (button, force) => {
    let body;
    try { body = { ...core.read(), details: form.read(), contactName: contactName.value, contactPhone: contactPhone.value, text: text.value, force }; } catch (e) { toast(e.message, { error: true }); return; }
    twin.hidden = true; button.disabled = true;
    try {
      const r = await api('/listings', { method: 'POST', body });
      window.dispatchEvent(new CustomEvent('listing', { detail: { reload: true } }));
      toast(r.matches ? `Added. It matches ${r.matches === 1 ? 'one profile' : `${r.matches} profiles`}` : 'Listing added'); window.location.hash = `#/listing/${r.id}`;
    } catch (e) {
      if (!e.data?.duplicateOf) toast(e.message, { error: true });
      else {
        const anyway = h('button', { type: 'button', onclick: () => send(anyway, true) }, 'Add it anyway');
        twin.replaceChildren(h('span', {}, e.message), h('a', { class: 'button', href: `#/listing/${e.data.duplicateOf}` }, 'Open that one'), anyway); twin.hidden = false; twin.scrollIntoView({ block: 'nearest' });
      }
    } finally { button.disabled = false; }
  };
  return h('div', { class: 'page' }, h('header', { class: 'page-head' }, h('h1', {}, 'Add a listing'), h('p', {}, 'For a property or a requirement that did not come from WhatsApp. It is matched with profiles like any other post.')),
    h('form', { class: 'panel', onsubmit: (e) => { e.preventDefault(); send(save, false); } }, core.el, h('div', { class: 'form-grid' }, field('Contact name', contactName), field('Contact number', contactPhone)), field('Description', text), slot, twin,
      h('div', { class: 'actions' }, save, h('a', { class: 'button', href: '#/inbox' }, 'Cancel'))));
}
