// Every deal detail from the playbook, in one place. The parser, the server's checks, the form, the filters, the listing
// page and the CSV all read this list, so a field added here appears everywhere.

const YES_NO = [['yes', 'Yes'], ['no', 'No']];
export const GROUPS = [['area', 'Area and layout'], ['status', 'Status and papers'], ['deal', 'Deal'], ['charges', 'Price and charges'], ['rent', 'Rent terms and income']];

/** [key, label, group, kind, options or unit, hint]. Kinds: choice, num, money, text. */
const LIST = [
  ['carpet', 'Carpet area', 'area', 'num', 'sq ft'],
  ['builtup', 'Built-up area', 'area', 'num', 'sq ft'],
  ['superArea', 'Super built-up area', 'area', 'num', 'sq ft'],
  ['floor', 'Floor', 'area', 'num', '', '0 for the ground floor'],
  ['totalFloors', 'Floors in the building', 'area', 'num', ''],
  ['floorLevel', 'Floor level', 'area', 'choice', [['lower', 'Lower'], ['middle', 'Middle'], ['higher', 'Higher']]],
  ['facing', 'Facing', 'area', 'choice', [['east', 'East'], ['west', 'West'], ['north', 'North'], ['south', 'South'], ['north_east', 'North-east'], ['north_west', 'North-west'], ['south_east', 'South-east'], ['south_west', 'South-west']]],
  ['view', 'View', 'area', 'text', 60, 'For example garden, road or sea'],
  ['landmark', 'Near', 'area', 'text', 60, 'For example the station or a school'],
  ['societies', 'Societies asked for', 'area', 'text', 200],
  ['furnishing', 'Furnishing', 'area', 'choice', [['unfurnished', 'Unfurnished'], ['semi', 'Semi-furnished'], ['full', 'Fully furnished']]],
  ['modularKitchen', 'Modular kitchen', 'area', 'choice', YES_NO],
  ['terrace', 'Terrace', 'area', 'choice', YES_NO],
  ['units', 'Units available', 'area', 'text', 20],
  ['parking', 'Parking spots', 'area', 'num', ''],
  ['parkingKind', 'Kind of parking', 'area', 'choice', [['covered', 'Covered'], ['open', 'Open'], ['stilt', 'Stilt'], ['mechanical', 'Mechanical'], ['basement', 'Basement']]],

  ['readiness', 'Stage', 'status', 'choice', [['ready', 'Ready to move'], ['construction', 'Under construction']]],
  ['possession', 'Possession', 'status', 'text', 40, 'For example immediate or Dec 2027'],
  ['oc', 'Occupancy certificate (OC)', 'status', 'choice', YES_NO],
  ['cc', 'Commencement certificate (CC)', 'status', 'choice', YES_NO],
  ['rera', 'RERA number', 'status', 'text', 40],
  ['titleClear', 'Title said to be clear', 'status', 'choice', YES_NO, 'Only a lawyer can verify this'],
  ['loanOn', 'Loan on the property', 'status', 'choice', YES_NO],
  ['fsi', 'FSI or FAR', 'status', 'num', ''],

  ['availability', 'Availability', 'deal', 'choice', [['open', 'Open'], ['negotiation', 'Under negotiation'], ['token', 'Token done'], ['gone', 'Sold or rented']]],
  ['market', 'Market', 'deal', 'choice', [['primary', 'New, from the developer'], ['resale', 'Resale']]],
  ['postedBy', 'Offered by', 'deal', 'choice', [['owner', 'Direct owner'], ['broker', 'Broker'], ['developer', 'Developer']]],
  ['agency', 'Broker or agency', 'deal', 'text', 60],
  ['urgent', 'Urgent', 'deal', 'choice', YES_NO],
  ['mandate', 'Mandate', 'deal', 'choice', [['exclusive', 'Exclusive'], ['open', 'Open'], ['none', 'None yet']]],
  ['mandateUntil', 'Mandate until', 'deal', 'text', 40],
  ['cobroke', 'Co-broking welcome', 'deal', 'choice', YES_NO],
  ['brokerage', 'Brokerage', 'deal', 'text', 60, 'For example 1% from the buyer'],
  ['negotiable', 'Negotiable', 'deal', 'choice', YES_NO],
  ['distress', 'Distress sale', 'deal', 'choice', YES_NO, 'Urgent does not mean below market'],

  ['bottomPrice', 'Lowest the owner will take', 'charges', 'money', '', 'Kept inside PlusOneDeal, never shared'],
  ['allIn', 'All-in price quoted', 'charges', 'money'],
  ['token', 'Token amount', 'charges', 'money'],
  ['booking', 'Booking amount', 'charges', 'money'],
  ['parkingCharge', 'Parking charges', 'charges', 'money'],
  ['plc', 'Preferential location charge (PLC)', 'charges', 'money'],
  ['floorRise', 'Floor rise', 'charges', 'num', '₹ per sq ft per floor'],
  ['maintDeposit', 'Maintenance deposit', 'charges', 'money'],
  ['corpus', 'Corpus fund', 'charges', 'money'],
  ['transfer', 'Transfer charges', 'charges', 'money'],
  ['maintenance', 'Maintenance a month', 'charges', 'money'],

  ['deposit', 'Deposit', 'rent', 'money'],
  ['heavyDeposit', 'Heavy deposit', 'rent', 'choice', YES_NO, 'A large deposit instead of all or part of the rent'],
  ['tenants', 'Tenants, in the poster\'s words', 'rent', 'text', 80, 'Kept exactly as written. PlusOneDeal never filters or matches by it'],
  ['lockIn', 'Lock-in', 'rent', 'num', 'months'],
  ['notice', 'Notice', 'rent', 'num', 'months'],
  ['tenanted', 'Already rented out', 'rent', 'choice', YES_NO],
  ['rentalIncome', 'Rent it earns a month', 'rent', 'money'],
  ['statedYield', 'Yield said in the post', 'rent', 'num', '%'],
];
export const FIELDS = LIST.map(([key, label, group, kind, extra, hint]) => ({
  key, label, group, kind, hint, ...(kind === 'choice' ? { options: extra } : kind === 'text' ? { max: extra } : kind === 'num' ? { unit: extra } : {}),
}));
export const FIELD = Object.fromEntries(FIELDS.map((f) => [f.key, f]));
export const INTERNAL = ['bottomPrice', 'brokerage', 'mandate', 'mandateUntil', 'loanOn', 'cobroke', 'agency', 'tenants']; // never in a shared message

/** All a wanted post can say about the property it asks for. */
export const WANTED_KEYS = ['furnishing', 'readiness', 'market', 'parking', 'cobroke', 'brokerage', 'carpet', 'deposit', 'heavyDeposit', 'floorLevel', 'landmark', 'societies', 'tenants', 'agency', 'urgent'];
export const fieldsFor = (intent) => FIELDS.filter((f) => !String(intent).endsWith('_requirement') || WANTED_KEYS.includes(f.key));

/** Facts a post can claim and a person must check. Until then they are shown as "not verified". */
export const CHECKS = [
  ['availability', 'Still available', ['availability']], ['price', 'Price and charges', ['allIn', 'token', 'booking', 'parkingCharge', 'plc', 'floorRise', 'maintDeposit', 'corpus', 'transfer', 'maintenance', 'deposit']],
  ['area', 'Area', ['carpet', 'builtup', 'superArea']], ['title', 'Title and ownership', ['titleClear', 'loanOn']], ['approvals', 'OC, CC and RERA', ['oc', 'cc', 'rera', 'fsi']], ['possession', 'Possession', ['possession', 'readiness']],
];
export const METHODS = [['owner', 'Asked the owner'], ['visit', 'Seen at the property'], ['papers', 'Checked the papers'], ['developer', 'Developer confirmed'], ['lawyer', 'Lawyer confirmed']];
/** Asking someone does not verify a title or an approval. */
export const methodsFor = (check) => METHODS.filter(([m]) => (check === 'title' ? m === 'lawyer' : check === 'approvals' ? ['papers', 'lawyer'].includes(m) : check === 'area' ? m !== 'owner' : true));

/** How many days a post is trusted before it should be confirmed again. */
export const STALE_DAYS = { sale: 30, rent: 14 };
export const isOffer = (l) => l.intent === 'sale' || l.intent === 'rent';
export const lastConfirmed = (l) => Math.max(l.lastSeenAt ?? 0, l.confirmedAt ?? 0);
export const isStale = (l, now = Date.now()) => isOffer(l) && !['Closed', 'Rejected'].includes(l.status) && now - lastConfirmed(l) > STALE_DAYS[l.intent] * 86400000;

/** Gross yearly rent as a percentage of the price. */
export function grossYield(l) {
  if (l.intent !== 'sale') return null;
  const d = l.details ?? {};
  if (d.rentalIncome && l.priceMin) return Math.round((d.rentalIncome * 12 / l.priceMin) * 1000) / 10;
  return d.statedYield ?? null;
}
/** What the larger quoted area adds on top of carpet, in percent of carpet. */
export function loading(l) {
  const d = l.details ?? {}; const big = d.superArea ?? d.builtup;
  return d.carpet && big > d.carpet ? Math.round(((big - d.carpet) / d.carpet) * 100) : null;
}

// ---------------------------------------------------------------- qualification

export const QUALIFY = {
  purpose: ['Purpose', [['end_user', 'To live in or use'], ['investor', 'Investment'], ['first_time', 'First home'], ['upgrader', 'Upgrading'], ['tenant', 'To rent']]],
  timeline: ['Timeline', [['now', 'Right away'], ['1m', 'Within a month'], ['3m', 'Within 3 months'], ['6m', 'Within 6 months'], ['later', 'Just exploring']]],
  funding: ['Money', [['own', 'Own funds ready'], ['sanctioned', 'Loan sanctioned'], ['applied', 'Loan applied for'], ['needed', 'Loan needed, not applied'], ['unsure', 'Not sure yet']]],
  decision: ['Who decides', [['self', 'This person'], ['spouse', 'With the spouse'], ['family', 'With the family'], ['company', 'A company'], ['other', 'Someone else']]],
  temperature: ['How serious', [['hot', 'Hot: strong intent and ready'], ['warm', 'Warm: some interest'], ['cold', 'Cold: little intent so far']]],
};
export const MUST_HAVES = [['parking', 'Parking'], ['ready', 'Ready to move'], ['oc', 'OC received'], ['furnished', 'Furnished'], ['owner', 'Direct owner'], ['new', 'New, from the developer'], ['resale', 'Resale only'], ['cobroke', 'Co-broking welcome']];

/** Does a listing have it? true, false, or null when the post does not say. */
export function hasMustHave(key, l) {
  const d = l.details ?? {}; const is = (v, want) => (v == null ? null : [].concat(want).includes(v));
  return { parking: d.parking != null ? d.parking > 0 : d.parkingKind ? true : null, ready: is(d.readiness, 'ready'), oc: is(d.oc, 'yes'), furnished: is(d.furnishing, ['semi', 'full']), owner: is(d.postedBy, 'owner'), new: is(d.market, 'primary'), resale: is(d.market, 'resale'), cobroke: is(d.cobroke, 'yes') }[key] ?? null;
}

/** The playbook's eight questions. Says which are still open. */
export function openQuestions(r) {
  const q = r.qualify ?? {};
  return [['budget', r.budgetMin || r.budgetMax], ['preferred locations', r.locations?.length], ['configuration', r.bhk?.length || (r.propertyTypes ?? []).some((t) => !['flat', 'villa'].includes(t))], ['purpose', q.purpose], ['timeline', q.timeline], ['loan readiness', q.funding], ['must-haves', q.mustHaves?.length || q.noMustHaves], ['who decides', q.decision]].filter(([, ok]) => !ok).map(([label]) => label);
}
