// Jodi: puts a requirement and a flat together. Pure functions, used by the Jodi screen and by the tests.

export const RULES = { rentMonths: 1, salePercent: 1, share: 20 };
const DAY = 86400000;
const squash = (s) => String(s ?? '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
const placeOf = (s) => { const [, town = '', side = ''] = /^(.*?)\s*\b(east|west)?$/i.exec(String(s ?? '').trim().toLowerCase()) ?? []; return { town: squash(town), side }; };
/** "Sunteck" alone means any Sunteck tower. */
const sameSociety = (a, b) => { const x = squash(a); const y = squash(b); return Boolean(x && y) && (x === y || (Math.min(x.length, y.length) >= 6 && (x.startsWith(y) || y.startsWith(x)))); };
export const societiesOf = (l) => (l.details.societies ? l.details.societies.split(', ') : l.building ? [l.building] : []);
const isHeavy = (l) => l.details.heavyDeposit === 'yes';
const levelOf = (d) => d.floorLevel ?? (d.floor == null ? null : d.floor >= 8 ? 'higher' : d.floor <= 3 ? 'lower' : 'middle');
const lakhs = (n) => (n >= 1e7 ? `₹${+(n / 1e7).toFixed(2)} cr` : n >= 1e5 ? `₹${+(n / 1e5).toFixed(2)} lakh` : `₹${n.toLocaleString('en-IN')}`);

/**
 * Can this flat answer this requirement?
 * Strong: type, society and budget are stated on both sides and agree. Possible: it fits, but something still has to be asked.
 * What either side writes about religion or community is shown to the person and never decides anything here.
 * @returns {null | {strong: boolean, ask: string[], notes: string[], over: number}} null when they do not fit
 */
export function pair(want, flat) {
  if (flat.type !== want.type || isHeavy(want) !== isHeavy(flat)) return null;
  const ask = []; const notes = []; let over = 0;

  if (want.bhk.length && flat.bhk.length) { if (!want.bhk.some((b) => flat.bhk.includes(b))) return null; }
  else if (want.type === 'flat') ask.push(want.bhk.length ? 'BHK of the flat not stated' : 'BHK wanted not stated');

  const named = societiesOf(want); const at = societiesOf(flat);
  if (named.length && at.length) {
    if (!at.some((a) => named.some((n) => sameSociety(a, n)))) return null;
    if (at.length > 1) ask.push('Which building exactly');
  } else {
    const a = placeOf(want.locality); const b = placeOf(flat.locality);
    if (a.town && b.town && a.town !== b.town) return null;
    if (a.side && b.side && a.side !== b.side) return null;
    if (!a.town && !b.town && want.city && flat.city && want.city !== flat.city) return null;
    ask.push(named.length ? 'Society of the flat not stated' : 'No society named in the requirement');
  }
  if (want.details.landmark && want.details.landmark !== flat.details.landmark) ask.push(`How far from ${want.details.landmark}`);

  const heavy = isHeavy(want); const budget = heavy ? want.details.deposit : want.priceMax; const price = heavy ? flat.details.deposit : flat.priceMin;
  if (budget && price) {
    over = (price - budget) / budget; if (over > 0.1) return null;
    if (over > 0) notes.push(`${lakhs(price - budget)} above budget, negotiate`);
  } else ask.push(!budget && !price ? 'Budget and price not stated' : budget ? 'Price not stated' : 'Budget not stated');
  if (!heavy && want.intent === 'rent_requirement' && want.details.deposit) {
    if (!flat.details.deposit) ask.push('Deposit not stated'); else if (flat.details.deposit > want.details.deposit) notes.push(`Deposit ${lakhs(flat.details.deposit - want.details.deposit)} above what they offer`);
  }

  if (want.areaSqftMin && flat.areaSqftMin && (flat.areaSqftMax ?? flat.areaSqftMin) < want.areaSqftMin * 0.9) return null;
  const level = levelOf(want.details); const has = levelOf(flat.details);
  if (level && has && level !== has && (level !== 'middle' && has !== 'middle')) return null;
  if (level && !has) ask.push('Floor not stated');
  if (want.details.furnishing === 'full' && flat.details.furnishing !== 'full') { if (flat.details.furnishing === 'unfurnished') return null; ask.push('Is it furnished'); }

  if (/bachelor/i.test(want.details.tenants ?? '')) {
    const t = flat.details.tenants ?? '';
    if (/\b(?:no|not)\s+bachelors?|bachelors?\s+not|famil(?:y|ies)\s+only|only\s+(?:\S+\s+)?famil/i.test(t)) return null;
    if (!/bachelor|\ball\b|any/i.test(t)) ask.push('Are bachelors allowed');
  }
  return { strong: !ask.length, ask, notes, over };
}

const KEY = (l, b) => `${l.type}|${b ?? ''}`;
const byFit = (a, b) => b.strong - a.strong || a.ask.length - b.ask.length || Math.max(0, a.over) - Math.max(0, b.over) || b.flat.lastSeenAt - a.flat.lastSeenAt;

/** Every requirement with the flats that fit it, best first. Those without any are the gaps. */
export function match(wants, flats, dropped = new Set()) {
  const shelf = new Map(); // by type and BHK, so a big list is not compared with everything
  for (const f of flats) for (const b of f.bhk.length ? f.bhk : [null]) { const k = KEY(f, b); if (!shelf.has(k)) shelf.set(k, []); shelf.get(k).push(f); }
  return wants.map((want) => {
    const near = want.bhk.length ? [...want.bhk.map((b) => KEY(want, b)), KEY(want)] : [...shelf.keys()].filter((k) => k.startsWith(`${want.type}|`));
    const fits = [...new Set(near.flatMap((k) => shelf.get(k) ?? []))].filter((f) => !dropped.has(`${want.id} ${f.id}`)).map((flat) => { const p = pair(want, flat); return p && { ...p, flat }; }).filter(Boolean).sort(byFit);
    return { want, fits, strong: fits.filter((f) => f.strong).length };
  });
}

/** What a deal is worth to the two brokers and to us. No estimate for a heavy deposit, or without a price. */
export function earning(flat, rules = RULES) {
  const value = isHeavy(flat) ? null : flat.priceMin; if (!value) return null;
  const side = Math.round(flat.intent === 'rent' ? value * rules.rentMonths : (value * rules.salePercent) / 100);
  return { value, side, ours: Math.round((side * 2 * rules.share) / 100) };
}

/** What to check before ringing anyone. */
export function flagsOf(flat, now = Date.now()) {
  const days = Math.floor((now - flat.lastSeenAt) / DAY);
  return [days >= 7 && `Last posted ${days} days ago, check it is still free`, flat.timesSeen >= 10 && `Posted ${flat.timesSeen} times`, !flat.phones.length && 'No phone number'].filter(Boolean);
}
/** Middle value of a list of numbers. */
export const median = (n) => { const s = [...n].sort((a, b) => a - b); const i = s.length >> 1; return s.length % 2 ? s[i] : (s[i - 1] + s[i]) / 2; };
