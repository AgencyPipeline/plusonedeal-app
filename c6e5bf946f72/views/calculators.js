// Five small calculators. Every answer is an estimate; the sums are in public/calc.js and have their own tests.
import { field, group, h, moneyInput, page, select } from '../lib.js';
import { bars } from './charts.js';
import { allInCost, areaPrice, brokerage, emi, rentalYield, toSqft } from '../calc.js';

const pct = (n) => `${n.toFixed(2)}%`;
const full = (n) => `₹${new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(n)}`;

// [key, label, kind or options, starting value, hint]
const TOOLS = [
  ['price', 'Price from a rate', 'Compare a super built-up rate with what you really pay per carpet foot.', [
    ['area', 'Area the rate is quoted on', 'num'], ['unit', 'Area unit', [['sqft', 'sq ft'], ['sqyd', 'sq yd or gaj'], ['sqm', 'sq m']], 'sqft'], ['rate', 'Rate per unit, ₹', 'num'], ['carpet', 'Carpet area, same unit', 'num', '', 'Leave empty if you do not know it'],
  ], (v) => { const r = areaPrice(v); return r && [['Price', full(r.price), true], r.perCarpet && ['Rate on carpet area', `${full(r.perCarpet)} per ${{ sqft: 'sq ft', sqyd: 'sq yd', sqm: 'sq m' }[v.unit]}`], r.loading != null && ['Loading above carpet', pct(r.loading)], v.unit !== 'sqft' && ['Area in sq ft', new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(toSqft(v.area, v.unit))]]; }],
  ['yield', 'Rental yield', 'Gross yield compares rent with price. Net yield also counts empty months and costs.', [
    ['price', 'Price', 'money'], ['rent', 'Rent a month', 'money-k'], ['emptyMonths', 'Empty months a year', 'num', '0'], ['yearlyCosts', 'Costs a year', 'money-k', '', 'Maintenance, property tax, repairs'], ['buyingCosts', 'Costs of buying', 'money', '', 'Stamp duty, registration, brokerage'],
  ], (v) => { const r = rentalYield(v); return r && [['Gross yield', pct(r.gross), true], ['Net yield', pct(r.net)], ['Rent a year', full(r.yearlyRent)], ['Left after costs', full(r.yearlyNet)]]; }, (v) => { const r = rentalYield(v); return r && r.yearlyNet > 0 && r.yearlyNet < r.yearlyRent && ['Where a year of rent goes', [['Left for the owner', r.yearlyNet], ['Empty months and costs', r.yearlyRent - r.yearlyNet]]]; }],
  ['brokerage', 'Brokerage and split', 'Agree the split in writing before you introduce the parties.', [
    ['basis', 'Brokerage is', [['percent', 'A percentage of the price'], ['months', "Months of rent"], ['fixed', 'A fixed amount']], 'percent'], ['value', 'Percent or months', 'num', '1'], ['amount', 'Price, monthly rent or fixed amount', 'money'], ['sharePercent', 'Your share, %', 'num', '100'], ['taxPercent', 'GST on brokerage, %', 'num', '0', 'Only if the bill carries GST'],
  ], (v) => { const r = brokerage(v); return r && [['Brokerage', full(r.fee), true], ['Your part', full(r.mine)], r.partner > 0 && ['Partner’s part', full(r.partner)], r.tax > 0 && ['GST', full(r.tax)], r.tax > 0 && ['Client pays', full(r.total)]]; }, (v) => { const r = brokerage(v); return r && (r.partner > 0 || r.tax > 0) && ['Who gets what', [['Your part', r.mine], ['Partner’s part', r.partner], ['GST', r.tax]]]; }],
  ['cost', 'All-in cost for the buyer', 'Type the rates for your state and project. Stamp duty and GST differ by state, buyer and project, so none is filled in.', [
    ['price', 'Price', 'money'], ['parking', 'Parking', 'money'], ['plc', 'PLC', 'money'], ['floorRise', 'Floor rise, ₹ per sq ft per floor', 'num'], ['area', 'Area for floor rise, sq ft', 'num'], ['floorsUp', 'Floors charged', 'num'], ['stampPercent', 'Stamp duty, %', 'num'], ['registration', 'Registration', 'money-k'], ['gstPercent', 'GST, %', 'num', '', 'Usually none on a resale or once the OC is in'], ['brokeragePercent', 'Brokerage, %', 'num'], ['maintDeposit', 'Maintenance deposit', 'money'], ['corpus', 'Corpus fund', 'money'], ['transfer', 'Transfer charges', 'money-k'], ['legal', 'Legal and other', 'money-k'],
  ], (v) => { const r = allInCost(v); return r && [['All-in estimate', full(r.total), true], ...(r.lines.length > 1 ? [] : r.lines.map(([k, n]) => [k, full(n)]))]; }, (v) => { const r = allInCost(v); return r?.lines.length > 1 && ['What it is made of', r.lines]; }],
  ['emi', 'Loan instalment', 'The bank’s own figure can differ. Interest rates change.', [
    ['loan', 'Loan amount', 'money'], ['ratePercent', 'Interest a year, %', 'num'], ['years', 'Years', 'num', '20'], ['paidOutPercent', 'Paid out so far, %', 'num', '100', 'For a project under construction'],
  ], (v) => { const r = v.ratePercent == null ? null : emi(v); return r && [['Each month', full(r.monthly), true], v.paidOutPercent < 100 && ['Interest only, until the rest is paid out', full(r.preEmi)], ['Interest in total', full(r.interest)], ['Paid in total', full(r.total)]]; }, (v) => { const r = v.ratePercent == null ? null : emi(v); return r && ['What the bank gets back', [['Loan', v.loan], ['Interest', r.interest]]]; }],
];

function tool([id, title, intro, fields, run, split], given) {
  const reads = {}; const out = h('div', { class: 'answer', 'aria-live': 'polite' });
  const inputs = fields.map(([key, label, kind, start = '', hint]) => {
    const v = given.get(key) ?? start;
    if (Array.isArray(kind)) { const el = select(kind, v); reads[key] = () => el.value; return field(label, el, hint); }
    if (kind.startsWith('money')) { const el = moneyInput(Number(v) || null, label, kind === 'money' ? 100000 : 1000); reads[key] = () => el.rupees ?? undefined; return group(label, el, hint); }
    const el = h('input', { type: 'text', inputMode: 'decimal', value: v }); reads[key] = () => { const s = el.value.replace(/[,%₹]/g, '').trim(); return s ? Number(s) : undefined; };
    return field(label, el, hint);
  });
  const show = () => {
    const v = Object.fromEntries(Object.entries(reads).map(([k, read]) => [k, read()]).filter(([, x]) => x !== undefined));
    const bad = Object.values(v).some((x) => typeof x === 'number' && (Number.isNaN(x) || x < 0));
    const rows = bad ? null : run(v)?.filter(Boolean); const parts = rows && split?.(v);
    out.replaceChildren(rows ? h('dl', { class: 'wide' }, rows.flatMap(([k, n, main]) => [h('dt', { class: main ? 'main' : '' }, k), h('dd', { class: main ? 'main' : '' }, n)])) : h('p', { class: 'hint' }, bad ? 'Use numbers only, for example 85 or 8.5.' : 'Fill in the first fields to see the answer.'), parts ? h('div', { class: 'parts' }, h('h3', {}, parts[0]), bars(parts[1].filter(([, n]) => n > 0).map(([name, n]) => ({ name, n })), { format: full })) : '', rows ? h('p', { class: 'hint' }, 'An estimate, not a quote.') : '');
  };
  const el = h('section', { class: 'panel calc', id: `calc-${id}` }, h('div', { class: 'calc-in' }, h('div', {}, h('h2', {}, title), h('p', { class: 'hint' }, intro)), h('div', { class: 'form-grid' }, inputs)), out);
  el.addEventListener('input', show); el.addEventListener('change', show); show();
  return el;
}

export function calculators({ query }) {
  const pick = select(TOOLS.map(([id, title]) => [id, title]), TOOLS.some(([id]) => id === query.get('tool')) ? query.get('tool') : 'price', { 'aria-label': 'Calculator', onchange: () => draw() });
  const slot = h('div'); const draw = () => slot.replaceChildren(tool(TOOLS.find(([id]) => id === pick.value), query));
  draw();
  return page('Calculators', 'Quick sums for a call or a site visit. Nothing here is saved.', h('div', { class: 'calc-pick' }, pick), slot);
}

/** Opens a calculator with a listing's own numbers. */
export function calcLink(l) {
  const d = l.details; const q = (o) => new URLSearchParams(Object.entries(o).filter(([, v]) => v != null)).toString();
  if (l.intent === 'rent') return l.priceMin ? `#/calculators?${q({ tool: 'brokerage', basis: 'months', amount: l.priceMin })}` : null;
  if (l.intent !== 'sale' || !l.priceMin) return null;
  return d.rentalIncome ? `#/calculators?${q({ tool: 'yield', price: l.priceMin, rent: d.rentalIncome })}`
    : `#/calculators?${q({ tool: 'cost', price: l.priceMin, parking: d.parkingCharge, plc: d.plc, floorRise: d.floorRise, area: d.floorRise && l.areaSqftMin, maintDeposit: d.maintDeposit, corpus: d.corpus, transfer: d.transfer })}`;
}
