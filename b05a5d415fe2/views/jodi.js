// The Jodi screen: every requirement with the flats that fit it, what is missing, and what the deals would bring.
import { act, ago, api, bhkText, empty, field, fullTime, h, loading, page, rupees, select, toast, what } from '../lib.js';
import { RULES, earning, flagsOf, match, median, societiesOf } from '../jodi.js';
import { bars, duo, ranges } from './charts.js';
import { icon } from '../icons.js';

const TOP = 3; const PAGE = 15;
const keep = { side: 'rent', tab: 'pairs', days: '30', show: 'all', society: '', bhk: '' }; // stays while moving between screens
const STAGE = { working: 'Working on it', visit: 'Visit booked', closed: 'Deal closed' };
const heavy = (l) => l.details.heavyDeposit === 'yes';
const when = (l) => h('span', { class: 'hint', title: fullTime(l.lastSeenAt) }, `Posted ${ago(l.lastSeenAt)}${l.timesSeen > 1 ? `, ${l.timesSeen} times` : ''}`);
const placeText = (l) => societiesOf(l).join(' or ') || [l.locality, l.city].filter(Boolean).join(', ') || 'Place not stated';
const kind = (l) => (l.type === 'flat' && l.bhk.length ? bhkText(l.bhk) : what({ ...l, propertyType: l.type }));
const price = (l) => (heavy(l) ? (l.details.deposit ? `${rupees(l.details.deposit)} heavy deposit` : 'Heavy deposit, amount not stated') : l.priceMin ? `${l.priceMax > l.priceMin ? `${rupees(l.priceMin)} to ` : ''}${rupees(l.priceMax)}${/rent/.test(l.intent) ? ' a month' : ''}` : /requirement/.test(l.intent) ? 'Budget not stated' : 'Price not stated');
const more = (l) => [!heavy(l) && l.details.deposit && `Deposit ${rupees(l.details.deposit)}`, l.details.floor != null ? `Floor ${l.details.floor}` : { higher: 'Higher floor', middle: 'Middle floor', lower: 'Lower floor' }[l.details.floorLevel], { full: 'Furnished', semi: 'Semi furnished' }[l.details.furnishing], l.details.modularKitchen && 'Modular kitchen', l.details.view, l.details.landmark && `Near ${l.details.landmark}`].filter(Boolean).join(', ');
const poster = (l) => h('p', { class: 'words' }, l.sender || l.details.agency || 'Poster not named', l.phones[0] && h('span', { class: 'hint' }, ` +${l.phones[0]}`));
const said = (l, label) => l.details.tenants && h('p', { class: 'hint words' }, `${label}: ${l.details.tenants}`);
const chat = (l, text, label) => l.phones[0] && h('a', { class: 'button', href: `https://wa.me/${l.phones[0]}?text=${encodeURIComponent(text)}`, target: '_blank', rel: 'noopener noreferrer' }, label);
const askWant = (l) => `Hello, are you still looking for ${kind(l)}${societiesOf(l).length ? ` in ${placeText(l)}` : ''}?`;
const askFlat = (l) => `Hello, is your ${kind(l)}${societiesOf(l).length ? ` in ${placeText(l)}` : ''} still available?`;

export function jodi(ctx) {
  const may = (p) => ctx.user.can.includes(p);
  const out = h('div', {}, loading()); let data = null; let shown = PAGE; const open = new Set();

  const load = async () => {
    try { data = await api(`/jodi?side=${keep.side}&days=${keep.days}`); draw(); } catch (e) { out.replaceChildren(empty('Jodi did not load', e.message, h('button', { type: 'button', onclick: load }, 'Try again'))); }
  };
  const mark = async (btn, want, flat, state) => {
    if (!await act(btn, () => api('/jodi', { method: 'POST', body: { want: want.id, flat: flat.id, state } }))) return;
    toast({ working: 'Moved to Working on', visit: 'Visit booked', closed: 'Deal closed. Well done.', dropped: 'Not suggested again' }[state] ?? 'Back among the suggestions');
    load();
  };

  const fitCard = (want, { flat, strong, ask, notes }, picked) => {
    const e = earning(flat, data.rules); const flags = flagsOf(flat);
    return h('article', { class: `fit${strong ? ' strong' : ''}` },
      h('span', { class: 'strength' }, picked ? STAGE[picked.state] : strong ? 'Strong: everything stated agrees' : 'Possible'),
      h('h4', {}, h('a', { href: `#/listing/${flat.id}` }, `${kind(flat)}, ${placeText(flat)}`)), h('p', { class: 'jodi-money' }, price(flat)), more(flat) && h('p', { class: 'words' }, more(flat)),
      poster(flat), said(flat, 'The poster wrote about tenants'),
      (ask.length > 0 || notes.length > 0 || flags.length > 0) && h('ul', {}, ask.map((a) => h('li', {}, icon('wanted'), a)), notes.map((n) => h('li', { class: 'note' }, icon('target'), n)), flags.map((f) => h('li', { class: 'note' }, icon('clock'), f))),
      h('p', { class: 'earn' }, e ? ['We would earn about ', h('strong', {}, rupees(e.ours)), h('span', { class: 'hint' }, ` (each broker ${rupees(e.side)})`)] : h('span', { class: 'hint' }, heavy(flat) ? 'No estimate for a heavy deposit' : 'No estimate without a price')), when(flat),
      h('div', { class: 'fit-foot' }, chat(flat, askFlat(flat), 'Chat with poster'), may('edit') && (picked
        ? [picked.state === 'working' && h('button', { type: 'button', onclick: (ev) => mark(ev.currentTarget, want, flat, 'visit') }, 'Visit booked'), picked.state !== 'closed' && h('button', { type: 'button', class: 'primary', onclick: (ev) => mark(ev.currentTarget, want, flat, 'closed') }, 'Deal closed'), h('button', { type: 'button', onclick: (ev) => mark(ev.currentTarget, want, flat, null) }, 'Put back')]
        : [h('button', { type: 'button', class: 'primary', onclick: (ev) => mark(ev.currentTarget, want, flat, 'working') }, 'Work on this'), h('button', { type: 'button', onclick: (ev) => mark(ev.currentTarget, want, flat, 'dropped') }, 'Not a fit')])));
  };
  const wantCard = (want) => h('div', { class: 'want', 'data-hue': keep.side === 'rent' ? 'tenant' : 'buyer' },
    h('span', { class: 'strength' }, want.intent === 'rent_requirement' ? 'Tenant wants' : 'Buyer wants'), h('h3', {}, h('a', { href: `#/listing/${want.id}` }, `${kind(want)}, ${placeText(want)}`)), h('p', { class: 'jodi-money' }, price(want)), more(want) && h('p', { class: 'words' }, more(want)),
    poster(want), said(want, 'The poster wrote'), h('p', { class: 'words quote' }, want.text), when(want), h('div', { class: 'fit-foot' }, chat(want, askWant(want), 'Chat with poster')));
  const couple = (r) => {
    const all = open.has(r.want.id); const list = all ? r.fits.slice(0, 30) : r.fits.slice(0, TOP); const others = r.fits.length - TOP;
    return h('section', { class: 'jodi' }, wantCard(r.want), h('div', {}, h('div', { class: 'flats' }, list.map((f) => fitCard(r.want, f))),
      others > 0 && h('button', { type: 'button', class: 'more', onclick: () => { if (all) open.delete(r.want.id); else open.add(r.want.id); draw(); } }, all ? 'Show only the best three' : others === 1 ? '1 other flat fits too' : `${others} other flats fit too`)));
  };

  const tabs = {
    pairs: (rows) => {
      const list = rows.filter((r) => (keep.show === 'strong' ? r.strong : r.fits.length)).sort((a, b) => (b.strong > 0) - (a.strong > 0) || b.want.lastSeenAt - a.want.lastSeenAt);
      if (!list.length) return empty('No Jodi here yet', data.wants.length && data.flats.length ? 'Nothing fits with these filters. Choose a longer time or another society.' : 'A Jodi needs both a requirement and a flat. They appear by themselves as posts arrive from your groups, or import a sheet.');
      return [h('div', { class: 'jodis' }, list.slice(0, shown).map(couple)), list.length > shown && h('button', { type: 'button', class: 'more', onclick: () => { shown += PAGE; draw(); } }, `Show more, ${list.length - shown} left`)];
    },
    working: () => {
      const by = new Map([...data.kept, ...data.wants, ...data.flats].map((l) => [l.id, l])); const picked = data.picked.filter((p) => p.state !== 'dropped' && by.has(p.want) && by.has(p.flat));
      if (!picked.length) return empty('Nothing here yet', 'Press Work on this beside a Jodi. It then stays here until the deal closes.');
      return Object.entries(STAGE).map(([state, label]) => { const list = picked.filter((p) => p.state === state); return list.length > 0 && h('section', {}, h('h2', {}, `${label} (${list.length})`), h('div', { class: 'jodis' }, list.map((p) => h('section', { class: 'jodi' }, wantCard(by.get(p.want)), h('div', {}, h('div', { class: 'flats' }, fitCard(by.get(p.want), { flat: by.get(p.flat), ask: [], notes: [], strong: state === 'closed' }, p)), h('p', { class: 'hint' }, `${p.by ?? 'Someone'}, ${ago(p.at)}`)))))); });
    },
    gaps: (rows) => {
      const gaps = rows.filter((r) => !r.fits.length); const count = new Map();
      for (const [list, k] of [[data.wants, 'a'], [data.flats, 'b']]) for (const l of list) for (const s of societiesOf(l)) { const c = count.get(s) ?? { name: s, a: 0, b: 0 }; c[k]++; count.set(s, c); }
      const both = [...count.values()].sort((x, y) => y.a - x.a || y.b - x.b).slice(0, 12);
      return [h('section', { class: 'chart' }, h('h2', {}, 'Wanted against available, by society'), both.length ? duo(both, [[keep.side === 'rent' ? 'tenant' : 'buyer', 'Requirements'], [keep.side === 'rent' ? 'rent' : 'sale', 'Flats']]) : h('p', { class: 'chart-none' }, 'No society has been named yet.')),
        h('section', {}, h('h2', {}, `No supply (${gaps.length})`), h('p', { class: 'hint' }, 'Nothing posted fits these. Ask your broker network for them.'), gaps.length ? h('div', { class: 'cats' }, gaps.slice(0, 60).map((r) => wantCard(r.want))) : h('p', {}, 'Every requirement has at least one flat that fits.'))];
    },
    money: (rows) => {
      const best = rows.map((r) => { const f = r.fits.find((x) => earning(x.flat, data.rules)); return f && { want: r.want, f, e: earning(f.flat, data.rules) }; }).filter(Boolean); const per = new Map();
      for (const b of best) { const s = b.f.flat.building ?? b.f.flat.locality ?? 'Not named'; per.set(s, (per.get(s) ?? 0) + b.e.ours); }
      const sum = (l) => l.reduce((n, b) => n + b.e.ours, 0); const closed = data.picked.filter((p) => p.state === 'closed');
      const inputs = [['rentMonths', 'Brokerage on rent, from each side', 'Months of rent'], ['salePercent', 'Brokerage on a sale, from each side', 'Percent of the price'], ['share', 'PlusOneDeal share', 'Percent of each broker\'s brokerage']].map(([k, label, hint]) => [k, label, hint, h('input', { type: 'text', inputMode: 'decimal', value: String(data.rules[k] ?? RULES[k]), disabled: !may('money') })]);
      return [h('div', { class: 'sums' }, [[rupees(sum(best.filter((b) => b.f.strong))), 'from strong Jodi', 'good'], [rupees(sum(best)), 'if every requirement closed'], [rupees(closed.reduce((n, p) => n + (p.earning ?? 0), 0)), closed.length === 1 ? 'from 1 closed deal' : `from ${closed.length} closed deals`]].map(([n, label, c]) => h('div', { class: c ?? '' }, h('strong', {}, n), h('span', {}, label)))),
        h('p', { class: 'hint' }, 'Estimates only. Each requirement counts once, with its best flat. Heavy deposits and posts without a price are left out.'),
        h('section', { class: 'chart', 'data-hue': 'invest' }, h('h2', {}, 'What we could earn, by society'), per.size ? bars([...per].map(([name, n]) => ({ name, n })).sort((a, b) => b.n - a.n).slice(0, 12), { format: rupees }) : h('p', { class: 'chart-none' }, 'No Jodi has a price yet.')),
        h('form', { class: 'panel', onsubmit: async (ev) => { ev.preventDefault(); const body = Object.fromEntries(inputs.map(([k, , , el]) => [k, el.value.trim()])); if (await act(ev.submitter, () => api('/jodi/rules', { method: 'PUT', body }))) { toast('Every estimate now uses these figures'); load(); } } },
          h('h2', {}, 'How we estimate'), h('div', { class: 'rules' }, inputs.map(([, label, hint, el]) => field(label, el, hint))), may('money') ? h('div', { class: 'actions' }, h('button', { class: 'primary', type: 'submit' }, 'Save')) : h('p', { class: 'hint' }, 'A manager can change these.'))];
    },
    prices: () => {
      const seen = new Map(); for (const l of data.flats) { if (!l.priceMin || heavy(l) || !societiesOf(l).length || l.type !== 'flat' || l.bhk.length !== 1) continue; const name = `${l.building}, ${bhkText(l.bhk)}`; if (!seen.has(name)) seen.set(name, []); seen.get(name).push(l.priceMin); }
      const rows = [...seen].map(([name, n]) => ({ name, n: n.length, sub: n.length === 1 ? '1 post' : `${n.length} posts`, lo: Math.min(...n), hi: Math.max(...n), mid: median(n) })).sort((a, b) => b.n - a.n || a.mid - b.mid).slice(0, 24).sort((a, b) => a.name.localeCompare(b.name));
      return h('section', { class: 'chart', 'data-hue': keep.side }, h('h2', {}, keep.side === 'rent' ? 'Rent asked a month, by society' : 'Price asked, by society'), rows.length ? ranges(rows, rupees) : h('p', { class: 'chart-none' }, 'No flat with both a society and a price yet.'));
    },
  };

  const set = (k, v, fetch) => { keep[k] = v; shown = PAGE; if (fetch) load(); else draw(); };
  function draw() {
    const inside = (l) => (!keep.society || societiesOf(l).includes(keep.society)) && (!keep.bhk || l.bhk.includes(Number(keep.bhk)));
    const rows = match(data.wants, data.flats, new Set(data.picked.map((p) => `${p.want} ${p.flat}`))).filter((r) => inside(r.want));
    const societies = [...new Set([...data.wants, ...data.flats].flatMap(societiesOf))].sort(); const bhks = [...new Set([...data.wants, ...data.flats].flatMap((l) => l.bhk))].sort((a, b) => a - b);
    const strong = rows.filter((r) => r.strong).length; const none = rows.filter((r) => !r.fits.length).length; const working = data.picked.filter((p) => p.state !== 'dropped').length;
    const pick = (key, options, label, first, fetch) => field(label, select(options, keep[key], { onchange: (e) => set(key, e.target.value, fetch) }, first));
    const tab = (key, label, n) => h('button', { type: 'button', 'aria-pressed': String(keep.tab === key), onclick: () => set('tab', key) }, label, n != null && h('span', { class: 'n' }, ` ${n}`));
    out.replaceChildren(
      h('div', { class: 'segments', role: 'group', 'aria-label': 'Rent or sale' }, [['rent', 'Rent'], ['sale', 'Buy and sell']].map(([k, label]) => h('button', { type: 'button', 'aria-pressed': String(keep.side === k), onclick: () => set('side', k, true) }, label))),
      h('div', { class: 'sums' }, [[rows.length, 'requirements'], [strong, 'with a strong Jodi', 'good'], [rows.length - strong - none, 'with a possible Jodi'], [none, 'with no supply', 'bad'], [data.flats.length, 'flats available']].map(([n, label, c]) => h('div', { class: c ?? '' }, h('strong', {}, n), h('span', {}, label)))),
      h('div', { class: 'jodi-tools' }, pick('days', [['7', 'Last 7 days'], ['15', 'Last 15 days'], ['30', 'Last 30 days'], ['60', 'Last 60 days'], ['120', 'Last 4 months']], 'Posted', undefined, true), pick('society', societies.map((s) => [s, s]), 'Society wanted', 'Any society'), pick('bhk', bhks.map((b) => [b, bhkText([b])]), 'BHK wanted', 'Any BHK'), pick('show', [['all', 'Strong and possible'], ['strong', 'Strong only']], 'Jodi')),
      h('div', { class: 'segments jodi-tabs', role: 'group', 'aria-label': 'View' }, tab('pairs', 'Jodi', rows.length - none), tab('working', 'Working on', working), tab('gaps', 'No supply', none), tab('money', 'Earnings'), tab('prices', 'Prices')),
      h('div', { class: 'jodi-view' }, tabs[keep.tab](rows)),
      h('details', { class: 'fold' }, h('summary', {}, 'How PlusOneDeal pairs them'), h('ul', { class: 'plain' }, ['Strong means the type, society and budget are stated on both sides and agree.', 'Possible means it fits, but something still has to be asked. The questions are on the card.', 'A price up to 10% above the budget is shown with the difference. Further above is left out.', 'What a poster writes about tenants is shown word for word. Religion or community never decides a Jodi; check with the poster yourself.', data.wants.length >= data.most || data.flats.length >= data.most ? `Only the newest ${data.most} posts on each side are compared.` : null].filter(Boolean).map((t) => h('li', {}, t)))));
  }
  load();
  window.addEventListener('newest', function fresh() { if (!out.isConnected) window.removeEventListener('newest', fresh); else if (data && !out.contains(document.activeElement)) load(); });
  return page('Jodi', 'Each requirement beside the flats that fit it, strongest first. New posts are paired by themselves.', out);
}
