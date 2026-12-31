// Small helpers shared by every screen.
import { API } from './config.js';
import { mark } from './icons.js';
import { orb } from './views/skyline.js';
import { CHECKS, INTERNAL, fieldsFor, isOffer } from './fields.js';

/** Build DOM nodes. Text is always inserted as text, so a WhatsApp post can never run as HTML. */
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k in el && !['list', 'form', 'type'].includes(k)) el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...children.flat(Infinity).filter((c) => c != null && c !== false).map((c) => (c instanceof Node ? c : String(c))));
  return el;
}

export class ApiError extends Error { constructor(status, message, data) { super(message); this.status = status; this.data = data; } }

// On the ERP's own address the session is a cookie that scripts cannot read. On the team link the browser treats the ERP as
// another site and may block such cookies, so the session is kept here and sent with each request instead.
const KEY = 'plusonedeal-session';
const saved = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
export const forget = () => { try { localStorage.removeItem(KEY); } catch { /* nothing was kept */ } };
const call = (path, options = {}) => fetch(`${API}/api${path}`, API ? { ...options, credentials: 'omit', headers: { ...options.headers, ...(saved() ? { authorization: `Bearer ${saved()}` } : {}) } } : options);

export async function api(path, { method = 'GET', body } = {}) {
  let res;
  try {
    res = await call(path, { method, headers: method === 'GET' ? {} : { 'content-type': 'application/json', 'x-requested-with': 'erp' }, body: method === 'GET' ? undefined : JSON.stringify(body ?? {}) });
  } catch { throw new ApiError(0, 'No connection. Check your internet and try again.'); }
  const data = await res.json().catch(() => ({}));
  if (res.ok) {
    if (API && data.session) try { localStorage.setItem(KEY, data.session); } catch { throw new ApiError(0, 'This browser blocks storage for this site, so you cannot stay logged in. Allow it, or open the ERP outside private browsing.'); }
    return data;
  }
  if (res.status === 401 && !path.startsWith('/auth/')) forget();
  if (res.status === 401 && !path.startsWith('/auth/')) window.dispatchEvent(new Event('signed-out'));
  throw new ApiError(res.status, data.error ?? 'Something went wrong. Try again.', data);
}

/** Fetches an export part by part and saves it as one file. Nothing is saved unless every part arrived. */
export async function downloadCsv(query, filename, path = '/listings/export') {
  const parts = [];
  let cursor = '';
  do {
    let res;
    try { res = await call(`${path}?${query}${cursor && `&cursor=${cursor}`}`); } catch { throw new ApiError(0, 'The connection dropped, so nothing was downloaded. Try again.'); }
    if (!res.ok) throw new ApiError(res.status, (await res.json().catch(() => ({}))).error ?? 'The export failed, so nothing was downloaded. Try again.');
    parts.push(await res.blob());
    cursor = res.headers.get('x-next-cursor');
  } while (cursor);
  const link = h('a', { href: URL.createObjectURL(new Blob(parts, { type: 'text/csv;charset=utf-8' })), download: filename });
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
}

/** A short message. A new one with the same key takes the place of the old one. */
export function toast(message, { error = false, href, action, onAction, key } = {}) {
  const box = document.getElementById('toasts');
  if (key) box.querySelectorAll(`[data-key="${key}"]`).forEach((t) => t.remove());
  const el = h(href ? 'a' : 'div', { class: `toast${error ? ' toast-error' : ''}`, 'data-key': key, ...(href ? { href } : {}) }, h('span', {}, message),
    action && h('button', { type: 'button', onclick: () => { el.remove(); onAction(); } }, action));
  box.append(el);
  let timer;
  const start = () => { clearTimeout(timer); timer = setTimeout(() => el.remove(), action ? 8000 : error ? 7000 : 4500); };
  el.addEventListener('pointerenter', () => clearTimeout(timer)); el.addEventListener('pointerleave', start);
  el.addEventListener('focusin', () => clearTimeout(timer)); el.addEventListener('focusout', start); // Undo must not vanish under someone's hands
  start();
}

/** Run a save from a button: lock it, report the result, unlock it. */
export async function act(button, work, done) {
  if (button) button.disabled = true;
  try { const r = await work(); if (done) toast(done); return r ?? true; }
  catch (e) { toast(e.message, { error: true }); return null; }
  finally { if (button) button.disabled = false; }
}

// ---------------------------------------------------------------------- choices

export const INTENTS = [['sale', 'For sale'], ['rent', 'For rent'], ['buy_requirement', 'Buyer looking'], ['rent_requirement', 'Tenant looking']];
export const TYPES = [['flat', 'Flat'], ['plot', 'Plot'], ['villa', 'Villa'], ['office', 'Office'], ['shop', 'Shop'], ['warehouse', 'Warehouse']];
export const BHKS = [[0.5, 'Studio or 1 RK'], [1, '1 BHK'], [1.5, '1.5 BHK'], [2, '2 BHK'], [2.5, '2.5 BHK'], [3, '3 BHK'], [3.5, '3.5 BHK'], [4, '4 BHK'], [5, '5 BHK']];
export const STATUSES = ['New', 'Shortlisted', 'Contacted', 'Visit Scheduled', 'Closed', 'Rejected'].map((s) => [s, s]);
export const labelOf = (list, value) => list.find(([v]) => String(v) === String(value))?.[1] ?? '';

export function select(options, value, props = {}, placeholder) {
  const el = h('select', props, placeholder != null && h('option', { value: '' }, placeholder), options.map(([v, l]) => h('option', { value: v }, l)));
  el.value = value ?? '';
  return el;
}

/** A dropdown that takes several answers. Read the result from .values */
export function multiSelect(options, selected, emptyLabel) {
  const boxes = options.map(([v, l]) => {
    const box = h('input', { type: 'checkbox', checked: selected.map(String).includes(String(v)) });
    return { v, l, box };
  });
  const summary = h('summary');
  const show = () => { const on = boxes.filter((b) => b.box.checked); summary.textContent = on.length ? on.map((b) => b.l).join(', ') : emptyLabel; };
  const el = h('details', { class: 'multi' }, summary, h('div', { class: 'multi-list' }, boxes.map((b) => h('label', {}, b.box, b.l))));
  el.addEventListener('change', show);
  document.addEventListener('click', function close(e) { if (!el.isConnected) document.removeEventListener('click', close); else if (!el.contains(e.target)) el.open = false; });
  el.addEventListener('keydown', (e) => { if (e.key === 'Escape') { el.open = false; summary.focus(); } });
  show();
  Object.defineProperty(el, 'values', { get: () => boxes.filter((b) => b.box.checked).map((b) => b.v) });
  return el;
}

const MONEY_UNITS = [[1000, 'thousand'], [100000, 'lakh'], [10000000, 'crore']];
/** Amount plus a unit dropdown. Read the result in rupees from .rupees */
export function moneyInput(rupees, label, defaultUnit = 100000) {
  const unitValue = rupees ? (rupees >= 1e7 ? 1e7 : rupees >= 1e5 ? 1e5 : 1000) : defaultUnit;
  const amount = h('input', { type: 'text', inputMode: 'decimal', value: rupees ? String(Number((rupees / unitValue).toFixed(4))) : '', 'aria-label': label, autocomplete: 'off' });
  const unit = select(MONEY_UNITS, unitValue, { 'aria-label': `${label} unit` });
  const el = h('span', { class: 'money' }, amount, unit);
  Object.defineProperty(el, 'rupees', { get: () => { const s = amount.value.replace(/,/g, '').trim(); if (!s) return null; const n = Number(s); return Number.isFinite(n) ? Math.round(n * Number(unit.value)) : NaN; } });
  el.set = (n) => { const u = !n ? defaultUnit : n >= 1e7 ? 1e7 : n >= 1e5 ? 1e5 : 1000; unit.value = u; amount.value = n ? String(Number((n / u).toFixed(4))) : ''; };
  return el;
}

export const field = (label, control, hint) => h('label', { class: 'field' }, h('span', { class: 'field-label' }, label), control, hint && h('span', { class: 'hint' }, hint));
/** For controls made of several inputs, where a single <label> would point at the wrong one. */
export const group = (label, control, hint) => h('div', { class: 'field', role: 'group', 'aria-label': label }, h('span', { class: 'field-label' }, label), control, hint && h('span', { class: 'hint' }, hint));

// ------------------------------------------------------------------- formatting

const trim = (n) => String(Number(n.toFixed(2)));
export function rupees(n) {
  if (n == null) return '';
  if (n >= 1e7) return `₹${trim(n / 1e7)} Cr`;
  if (n >= 1e5) return `₹${trim(n / 1e5)} L`;
  return `₹${new Intl.NumberFormat('en-IN').format(n)}`;
}
export const priceText = (l) => (!l.priceMin ? null : l.priceMax > l.priceMin ? `${rupees(l.priceMin)} to ${rupees(l.priceMax)}` : rupees(l.priceMin));
export function bhkText(bhk) {
  const nums = bhk.filter((b) => b !== 0.5);
  return [bhk.includes(0.5) && 'Studio or 1 RK', nums.length && `${nums.join('/')} BHK`].filter(Boolean).join(' / ');
}
export const what = (l) => [bhkText(l.bhk), labelOf(TYPES, l.propertyType)].filter(Boolean).join(' ') || 'Property';
export const where = (l) => [l.building, l.locality, l.city].filter(Boolean).join(', ');
const UNIT = { sqft: 'sq ft', sqyd: 'sq yd', sqm: 'sq m', guntha: 'guntha', acre: 'acre', cent: 'cent', ground: 'ground', kanal: 'kanal', marla: 'marla', bigha: 'bigha', katha: 'katha' };
const BASIS = { carpet: ' carpet', builtup: ' built-up', super: ' super built-up' };
const inNum = (n) => new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 }).format(n);
export function areaText(l) {
  if (!l.areaValue) return '';
  const own = `${inNum(l.areaValue)} ${UNIT[l.areaUnit] ?? l.areaUnit}${BASIS[l.areaBasis] ?? ''}`;
  return l.areaUnit !== 'sqft' && l.areaSqftMin ? `${own} (${inNum(l.areaSqftMin)} sq ft)` : own;
}
export const rateText = (l) => (l.rateValue ? `${rupees(l.rateValue)} per ${UNIT[l.rateUnit]}` : '');

/** Details a customer asks about, never the internal ones, and a plain line about what nobody has verified. */
function sharedDetails(l) {
  const d = l.details ?? {};
  const say = fieldsFor(l.intent).filter((f) => ['furnishing', 'facing', 'readiness', 'market'].includes(f.key) && !INTERNAL.includes(f.key) && d[f.key]).map((f) => (f.key === 'facing' ? `${f.options.find(([k]) => k === d.facing)[1]} facing` : f.options.find(([k]) => k === d[f.key])[1]));
  const more = isOffer(l) ? [d.floor != null && `Floor ${d.floor}${d.totalFloors ? ` of ${d.totalFloors}` : ''}`, d.parking > 0 && `${d.parking} parking`, d.possession && `Possession: ${d.possession}`] : [];
  const open = isOffer(l) ? CHECKS.filter(([k, , keys]) => !l.checks?.[k] && (k === 'availability' || (k === 'price' ? l.priceMin : k === 'area' ? l.areaSqftMin : keys.some((x) => d[x] != null)))).map(([, name]) => name.toLowerCase()) : [];
  return [[...say, ...more].filter(Boolean).join(', '), open.length > 0 && `To be confirmed: ${open.join(', ')}`].filter(Boolean);
}

/** The message sent when someone shares a listing. Built from the checked details, never the raw post or who posted it. */
export function shareText(l, phone) {
  const price = priceText(l);
  const kind = { sale: 'for sale', rent: 'for rent', buy_requirement: 'wanted to buy', rent_requirement: 'wanted on rent' }[l.intent] ?? '';
  return [`${what(l)} ${kind}`.trim(), where(l), price && `${price}${l.pricePeriod === 'month' ? ' per month' : ''}`, areaText(l), ...sharedDetails(l), phone && `Contact: +${phone}`].filter(Boolean).join('\n');
}

const DAY = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short' });
const FULL = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
export const fullTime = (t) => FULL.format(new Date(t));
export function ago(t) {
  const s = Math.max(0, Date.now() - t) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  if (s < 172800) return 'yesterday';
  return DAY.format(new Date(t));
}
export const time = (t) => h('time', { dateTime: new Date(t).toISOString(), title: fullTime(t) }, ago(t));

export const intentTag = (intent) => h('span', { class: `tag tag-${intent ?? 'none'}` }, labelOf(INTENTS, intent) || 'Unclear');
export const empty = (title, text, action) => h('div', { class: 'empty' }, h('h2', {}, title), h('p', {}, text), action);
export const loading = () => h('p', { class: 'loading' }, 'Loading…');
export const page = (title, intro, ...rest) => h('div', { class: 'page' }, h('header', { class: 'page-head' }, h('div', { class: 'title-row' }, mark(), h('h1', {}, title), orb()), intro && h('p', {}, intro)), ...rest);
