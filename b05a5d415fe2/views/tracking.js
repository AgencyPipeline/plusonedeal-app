// Post tracking: the full history of one listing, and the same seen from each poster and each group.
import { act, ago, api, downloadCsv, empty, fullTime, h, intentTag, loading, page, priceText, rupees, select, time, what, where } from '../lib.js';
import { columns } from './charts.js';
import { icon } from '../icons.js';

const DAY = 86400000; const n = (x, one, many = `${one}s`) => `${x} ${x === 1 ? one : many}`;
export const showPhone = (p) => (/^91\d{10}$/.test(p) ? `+91 ${p.slice(2, 7)} ${p.slice(7)}` : `+${p}`);
const EXACT = new Intl.DateTimeFormat('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
const nameOf = (p) => p.name ?? (p.phone ? showPhone(p.phone) : 'Unknown person');
const groupLink = (p, text = p.group ?? p.name) => (p.kind === 'chat' ? h('span', { dir: 'auto' }, text) : h('a', { href: `#/group/${p.gid}`, dir: 'auto' }, text));
const reach = (phone) => phone && h('div', { class: 'actions' }, h('a', { class: 'button', href: `tel:+${phone}` }, 'Call'), h('a', { class: 'button', href: `https://wa.me/${phone}`, target: '_blank', rel: 'noopener noreferrer' }, 'WhatsApp'));

/** The last `count` days, oldest first. */
function byDay(count, today, of) {
  const on = (day, o) => new Date(day * DAY).toLocaleDateString('en-IN', { timeZone: 'UTC', ...o });
  return Array.from({ length: count }, (_, i) => { const day = today - (count - 1 - i); return { label: on(day, { day: 'numeric', month: 'short' }), long: on(day, { weekday: 'long', day: 'numeric', month: 'long' }), parts: { sale: of(day) } }; });
}
const dayOf = (t) => Math.floor((t - new Date(t).getTimezoneOffset() * 60000) / DAY);

const token = (w) => w.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
const squash = (s) => s.split(/\s+/).map(token).join('');
/** The post's own words, with those the first post did not have marked. */
function marked(text, first) {
  if (first == null || squash(text) === squash(first)) return text;
  const had = new Set(first.split(/\s+/).map(token)); return text.split(/(\s+)/).map((w) => (token(w) && !had.has(token(w)) ? h('mark', {}, w) : w));
}
const priceOf = (p, l) => (p.priceMin ? priceText({ ...p, pricePeriod: l.pricePeriod }) : null);

/** Every time this property was posted. `mayExport`: whether the CSV button shows. */
export function postHistory(l, mayExport) {
  const el = h('section', { class: 'history' }, h('h2', {}, 'Post history'), loading());
  const load = () => api(`/listings/${l.id}/posts`).then((d) => draw(d), (e) => el.replaceChildren(h('h2', {}, 'Post history'), empty('The history did not load', e.message, h('button', { type: 'button', onclick: load }, 'Try again'))));
  function draw({ posts, total, similar }) {
    if (!posts.length) { el.remove(); return; }
    const first = posts.at(-1); const firstWords = first.said ?? first.text; const wordings = [...new Set([...posts].reverse().map((p) => squash(p.said ?? p.text)))];
    for (const [i, p] of posts.entries()) { p.nth = total - i; p.wording = wordings.indexOf(squash(p.said ?? p.text)) + 1; }
    const tally = (key) => { const m = new Map(); for (const p of posts) { const k = p[key]; if (!m.has(k)) m.set(k, { ...p, posts: [], groups: new Set(), people: new Set() }); const x = m.get(k); x.posts.push(p); x.groups.add(p.group); x.people.add(p.who); x.name ??= p.name; } return [...m.values()].sort((a, b) => b.posts.length - a.posts.length || b.at - a.at); };
    const places = tally('gid'); const people = tally('who'); let shown = 20;
    const find = h('input', { type: 'search', placeholder: 'Name, number, group or words', 'aria-label': 'Search this history', oninput: () => list() });
    const byWho = select(people.map((p) => [p.who, `${nameOf(p)} (${p.posts.length})`]), '', { 'aria-label': 'Poster', onchange: () => list() }, 'Every poster'); const byGroup = select(places.map((p) => [p.gid, `${p.group} (${p.posts.length})`]), '', { 'aria-label': 'Group', onchange: () => list() }, 'Every group');
    const byWords = wordings.length > 1 && select(wordings.map((_, i) => [i + 1, i ? `Wording ${i + 1} (${posts.filter((p) => p.wording === i + 1).length})` : `Same as the first (${posts.filter((p) => p.wording === 1).length})`]), '', { 'aria-label': 'Wording', onchange: () => list() }, `All ${wordings.length} wordings`);
    const sort = select([['new', 'Newest first'], ['old', 'Oldest first'], ['who', 'By poster'], ['group', 'By group']], 'new', { 'aria-label': 'Order', onchange: () => list() });
    const out = h('ol', { class: 'timeline' }); const more = h('button', { type: 'button', class: 'more', hidden: true, onclick: () => { shown += 40; list(true); } }, 'Show more'); const found = h('p', { class: 'hint', role: 'status' });
    const orders = { new: (a, b) => b.at - a.at, old: (a, b) => a.at - b.at, who: (a, b) => nameOf(a).localeCompare(nameOf(b)) || b.at - a.at, group: (a, b) => a.group.localeCompare(b.group) || b.at - a.at };
    const entry = (p) => { const words = p.said ?? p.text; const price = priceOf(p, l); const was = priceOf(first, l);
      return h('li', { class: p.nth === 1 ? 'first' : null }, h('div', { class: 'timeline-head' }, h('time', { dateTime: new Date(p.at).toISOString() }, EXACT.format(new Date(p.at))), h('span', { class: `flag flag-${p.nth === 1 ? 'good' : 'plain'}` }, p.nth === 1 ? 'First post' : `Repost ${p.nth - 1}`), p.wording > 1 && h('span', { class: 'flag flag-wait' }, 'Different words'), price && was && price !== was && p !== first && h('span', { class: 'flag flag-hot' }, `${price}, first ${was}`)),
        h('p', {}, h('a', { href: `#/poster/${p.id}`, dir: 'auto' }, nameOf(p)), p.name && p.phone && h('span', { class: 'hint' }, ` ${showPhone(p.phone)}`), !p.phone && h('span', { class: 'hint' }, ', number hidden by WhatsApp'), ' in ', groupLink(p)),
        h('pre', { class: 'raw', dir: 'auto' }, words ? marked(words, p === first ? null : firstWords) : p.media ? 'A photo or file without words' : ''),
        p.said && p.also > 0 && squash(p.said) !== squash(p.text) && h('details', {}, h('summary', {}, `Whole message, with ${n(p.also, 'other property', 'other properties')}`), h('pre', { class: 'raw', dir: 'auto' }, p.text)),
        h('p', { class: 'hint' }, [p.deposit && `Deposit ${rupees(p.deposit)}`, p.media && `With a ${({ image: 'photo', video: 'video', document: 'file' })[p.media] ?? p.media}`, p.via.length > 0 && `Read by the WhatsApp of ${p.via.join(' and ')}`, p.received - p.at > 120000 && `arrived ${fullTime(p.received)}`].filter(Boolean).join('. '))); };
    function list(keep) {
      if (!keep) shown = 20; const q = find.value.trim().toLowerCase(); const digits = q.replace(/\D/g, '');
      const rows = posts.filter((p) => (!byWho.value || p.who === byWho.value) && (!byGroup.value || String(p.gid) === byGroup.value) && (!byWords || !byWords.value || String(p.wording) === byWords.value) && (!q || [p.name, p.group, p.text].some((t) => t?.toLowerCase().includes(q)) || (digits.length > 2 && p.phone?.includes(digits)))).sort(orders[sort.value]);
      out.replaceChildren(...rows.slice(0, shown).map(entry)); more.hidden = rows.length <= shown; found.textContent = rows.length === posts.length ? '' : rows.length ? `${rows.length} of ${posts.length} posts` : 'No post fits. Change the search or the filters.';
    }
    const csv = mayExport && h('button', { type: 'button', onclick: () => act(csv, () => downloadCsv('', `post-history-${new Date().toISOString().slice(0, 10)}.csv`, `/listings/${l.id}/posts/export`).then(() => true), 'History downloaded') }, icon('download'), 'CSV');
    const days = Math.min(60, Math.max(14, dayOf(Date.now()) - dayOf(first.at) + 1)); const per = new Map(); for (const p of posts) per.set(dayOf(p.at), (per.get(dayOf(p.at)) ?? 0) + 1);
    const fromFile = Math.max(0, l.timesSeen - total); const choose = (sel, v) => { sel.value = v; list(); found.scrollIntoView({ block: 'center' }); };
    el.replaceChildren(...[h('h2', {}, total === 1 ? 'Posted once' : `Posted ${total} times`),
      h('dl', { class: 'spread-facts' }, [['First seen', fullTime(first.at)], ['Last seen', fullTime(posts[0].at)], ['Reposts', total - 1], ['Groups', places.length], ['Posters', people.length], ['Wordings', wordings.length]].map(([k, v]) => h('div', {}, h('dt', {}, k), h('dd', {}, v)))),
      fromFile > 0 && l.origin !== 'whatsapp' && h('p', { class: 'hint' }, l.origin === 'import' ? `The imported file counted ${n(fromFile, 'more post')}, without dates or names.` : 'It was also added by hand.'),
      total > 1 && h('div', { class: 'history-chart', 'data-hue': 'sale' }, h('h3', {}, 'Posts a day'), columns(byDay(days, dayOf(Date.now()), (d) => per.get(d) ?? 0), [['sale', 'Posts']], { small: true })),
      h('div', { class: 'spread-cols' },
        h('div', {}, h('h3', {}, `Posted in ${n(places.length, 'group or chat', 'groups or chats')}`), h('ul', { class: 'tallies' }, places.map((p) => h('li', {}, h('div', {}, groupLink(p), h('span', { class: 'hint' }, `${n(p.people.size, 'poster')}, last `, time(p.posts[0].at))), h('button', { type: 'button', class: 'count-btn', 'aria-label': `Show the ${n(p.posts.length, 'post')} in ${p.group}`, onclick: () => choose(byGroup, p.gid) }, n(p.posts.length, 'post')))))),
        h('div', {}, h('h3', {}, `Posted by ${n(people.length, 'person', 'people')}`), h('ul', { class: 'tallies' }, people.map((p) => h('li', {}, h('div', {}, h('a', { href: `#/poster/${p.id}`, dir: 'auto' }, nameOf(p)), h('span', { class: 'hint' }, p.phone ? h('a', { href: `tel:+${p.phone}` }, showPhone(p.phone)) : 'Number hidden by WhatsApp', `, in ${[...p.groups].join(', ')}, last `, time(p.posts[0].at))), h('button', { type: 'button', class: 'count-btn', 'aria-label': `Show the ${n(p.posts.length, 'post')} by ${nameOf(p)}`, onclick: () => choose(byWho, p.who) }, n(p.posts.length, 'post'))))))),
      h('h3', {}, 'Every post'), h('div', { class: 'history-tools' }, posts.length > 1 && [h('div', { class: 'search' }, icon('search'), find), byWho, byGroup, byWords, sort], csv), found, out, more,
      total > posts.length && h('p', { class: 'hint' }, `The newest ${posts.length} of ${total} are shown. The CSV holds them all.`),
      similar.length > 0 && h('div', { class: 'similar' }, h('h3', {}, 'Similar listings, kept apart'), h('p', { class: 'hint' }, 'Same society and size, but the price, floor or another detail differs, so they may be other flats.'), h('ul', { class: 'fits' }, similar.map((x) => h('li', {}, h('a', { href: `#/listing/${x.id}` }, h('strong', {}, [what(x), where(x)].filter(Boolean).join(' in ')), h('span', { class: 'hint' }, `${priceText(x) ?? 'Price not stated'}, posted ${n(x.timesSeen, 'time')}, last ${ago(x.lastSeenAt)}`))))))].flat().filter(Boolean));
    list();
  }
  load();
  return el;
}

// ---------------------------------------------------------------- posters and groups
const keep = { days: '30', sort: 'posts', q: '' };
export function tracking({ id }) {
  const tab = id === 'groups' ? 'groups' : 'posters'; const out = h('div', {}, loading()); let run = 0; let timer;
  const load = async () => {
    const mine = ++run; const q = new URLSearchParams(Object.entries({ ...keep, tz: -new Date().getTimezoneOffset() }).filter(([, v]) => v));
    try {
      const d = await api(`/tracking/${tab}?${q}`); if (mine !== run) return; const rows = d[tab]; const most = Math.max(1, ...rows.map((r) => r.n.posts));
      out.replaceChildren(rows.length ? h('ul', { class: 'trackers' }, rows.map((r) => { const bar = h('span'); bar.style.width = `${(r.n.posts / most) * 100}%`; return h('li', {}, h('a', { href: tab === 'groups' ? `#/group/${r.gid}` : `#/poster/${r.ref}` }, h('span', { class: 'tracker-name' }, h('strong', { dir: 'auto' }, tab === 'groups' ? r.name : nameOf(r)), h('span', { class: 'hint' }, tab === 'groups' ? n(r.n.posters, 'poster') : r.phone ? (r.name ? showPhone(r.phone) : '') : 'Number hidden by WhatsApp')),
        h('span', { class: 'tracker-n' }, h('b', {}, r.n.posts), ` ${r.n.posts === 1 ? 'post' : 'posts'}`), h('span', { class: 'bars-track', 'aria-hidden': 'true' }, bar), h('span', { class: 'hint tracker-more' }, [n(r.n.listings, 'listing'), n(r.n.reposts, 'repost'), tab === 'posters' && n(r.n.groups, 'group'), `last ${ago(r.last)}`].filter(Boolean).join(', ')))); }))
        : empty(keep.q ? 'Nobody found' : 'Nothing posted in this time', keep.q ? 'Try a shorter name or number.' : 'Posters and groups appear with the first property post.'));
    } catch (e) { if (mine === run) out.replaceChildren(empty('This did not load', e.message, h('button', { type: 'button', onclick: load }, 'Try again'))); }
  };
  const find = h('input', { type: 'search', value: keep.q, placeholder: tab === 'groups' ? 'Group name' : 'Name or number', 'aria-label': 'Search', oninput: () => { clearTimeout(timer); timer = setTimeout(() => { keep.q = find.value.trim(); load(); }, 300); } });
  const pick = (key, options, label) => { const s = select(options, keep[key], { 'aria-label': label, onchange: () => { keep[key] = s.value; load(); } }); return s; };
  load();
  window.addEventListener('newest', function fresh() { if (!out.isConnected) window.removeEventListener('newest', fresh); else if (!out.contains(document.activeElement)) load(); });
  return page('Post tracking', 'Who posts what, where, and how often. Open a poster or a group for every post.', h('nav', { class: 'tabs', 'aria-label': 'Post tracking' }, [['posters', 'Posters'], ['groups', 'Groups']].map(([k, label]) => h('a', { href: `#/tracking/${k}`, 'aria-current': k === tab ? 'page' : null, onclick: () => { keep.q = ''; } }, label))),
    h('div', { class: 'lead-filter' }, h('div', { class: 'search' }, icon('search'), find), pick('days', [['7', 'Last 7 days'], ['30', 'Last 30 days'], ['90', 'Last 90 days'], ['365', 'Last year']], 'Time'), pick('sort', [['posts', 'Most posts first'], ['reposts', 'Most reposts first'], ['listings', 'Most listings first'], ['recent', 'Newest first']], 'Order')), out);
}

/** The page of one poster or one group. */
function trail(kind, id) {
  const out = h('div', { class: 'trail' }, loading()); const head = page(kind === 'poster' ? 'Poster' : 'Group', null, h('a', { class: 'back', href: `#/tracking/${kind}s` }, icon('back'), h('span', {}, kind === 'poster' ? 'All posters' : 'All groups')), out);
  const load = async () => {
    let d; try { d = await api(`/tracking/${kind}/${id}?tz=${-new Date().getTimezoneOffset()}`); } catch (e) { out.replaceChildren(empty('This did not open', e.message, h('a', { class: 'button', href: '#/tracking' }, 'Back to post tracking'))); return; }
    const title = kind === 'group' ? d.name : d.names[0] ?? (d.phone ? showPhone(d.phone) : 'Unknown person'); head.querySelector('h1').textContent = title; const s = d.sum; const per = new Map(d.daily.map((x) => [x.day, x.n])); let shown = 25;
    const others = d.numbers.filter((x) => x !== d.phone); const find = h('input', { type: 'search', placeholder: kind === 'poster' ? 'Group or words' : 'Name, number or words', 'aria-label': 'Search these posts', oninput: () => list() });
    const show = select([['', 'Every post'], ['again', 'Posted more than once'], ['once', 'Posted once'], ...(d.posts.some((p) => !p.listings.length) ? [['none', 'Not about property']] : [])], '', { 'aria-label': 'Which posts', onchange: () => list() }); const sort = select([['new', 'Newest first'], ['old', 'Oldest first'], ['most', 'Most reposted first']], 'new', { 'aria-label': 'Order', onchange: () => list() });
    const ol = h('ol', { class: 'timeline' }); const more = h('button', { type: 'button', class: 'more', hidden: true, onclick: () => { shown += 50; list(true); } }, 'Show more'); const found = h('p', { class: 'hint', role: 'status' }); const times = (p) => Math.max(0, ...p.listings.map((l) => l.timesSeen));
    function list(same) {
      if (!same) shown = 25; const q = find.value.trim().toLowerCase(); const digits = q.replace(/\D/g, ''); const by = { new: (a, b) => b.at - a.at, old: (a, b) => a.at - b.at, most: (a, b) => times(b) - times(a) || b.at - a.at }[sort.value]; const fits = { '': () => true, again: (p) => times(p) > 1, once: (p) => times(p) === 1, none: (p) => !p.listings.length }[show.value];
      const rows = d.posts.filter((p) => fits(p) && (!q || [p.name, p.group, p.text].some((t) => t?.toLowerCase().includes(q)) || (digits.length > 2 && p.phone?.includes(digits)))).sort(by);
      ol.replaceChildren(...rows.slice(0, shown).map((p) => h('li', {}, h('div', { class: 'timeline-head' }, h('time', { dateTime: new Date(p.at).toISOString() }, EXACT.format(new Date(p.at))), !p.listings.length && h('span', { class: 'flag' }, 'Not about property')),
        h('p', {}, kind === 'poster' ? ['In ', groupLink(p)] : [p.phone || p.name ? h('a', { href: `#/poster/${p.id}`, dir: 'auto' }, nameOf(p)) : 'Unknown person', p.name && p.phone && h('span', { class: 'hint' }, ` ${showPhone(p.phone)}`)]), h('pre', { class: 'raw clamp', dir: 'auto' }, p.text || 'A photo or file without words'),
        p.listings.length > 0 && h('ul', { class: 'became' }, p.listings.map((l) => h('li', {}, h('a', { href: `#/listing/${l.id}` }, intentTag(l.intent), h('span', {}, [what(l), l.building ?? l.locality].filter(Boolean).join(', ')), h('b', {}, priceText(l) ?? ''), h('span', { class: 'hint' }, l.timesSeen > 1 ? `Posted ${l.timesSeen} times in all` : 'Posted once')))))))); more.hidden = rows.length <= shown; found.textContent = rows.length === d.posts.length ? '' : `${rows.length} of ${d.posts.length} posts`;
    }
    out.replaceChildren(...[kind === 'poster' ? h('div', { class: 'who-card' }, h('div', {}, h('strong', {}, d.phone ? showPhone(d.phone) : 'WhatsApp hides this number'), d.names.length > 1 && h('p', { class: 'hint' }, `Also wrote as ${d.names.slice(1).join(', ')}`), others.length > 0 && h('p', { class: 'hint' }, 'Numbers in their posts: ', others.map((x, i) => [i > 0 && ', ', h('a', { href: `tel:+${x}` }, showPhone(x))]))), reach(d.phone)) : h('p', { class: 'hint' }, d.reading ? 'This group is on. New posts are saved as they arrive.' : 'This group is off now, so nothing new is saved from it.'),
      h('div', { class: 'sums' }, [[s.posts, s.posts === 1 ? 'post' : 'posts'], [s.listings, s.listings === 1 ? 'listing' : 'listings'], [s.reposts, s.reposts === 1 ? 'repost' : 'reposts'], kind === 'poster' ? [s.groups, s.groups === 1 ? 'group' : 'groups'] : [s.posters, s.posters === 1 ? 'poster' : 'posters']].map(([x, label]) => h('div', {}, h('strong', {}, x), h('span', {}, label)))),
      s.first && h('p', { class: 'hint' }, `First post ${fullTime(s.first)}, last post ${fullTime(s.last)}.`),
      h('div', { class: 'charts' }, h('section', { class: 'chart', 'data-hue': 'sale' }, h('h2', {}, 'Posts a day'), columns(byDay(30, d.today, (day) => per.get(day) ?? 0), [['sale', 'Posts']], { small: true })),
        h('section', { class: 'chart' }, h('h2', {}, kind === 'poster' ? 'Where they post' : 'Top posters'), d.sides.length ? h('ul', { class: 'tallies' }, d.sides.slice(0, 10).map((x) => h('li', {}, h('div', {}, kind === 'poster' ? groupLink(x) : h('a', { href: `#/poster/${x.ref}`, dir: 'auto' }, nameOf(x)), h('span', { class: 'hint' }, [kind === 'group' && x.phone && x.name && showPhone(x.phone), n(x.n.listings, 'listing'), n(x.n.reposts, 'repost'), `last ${ago(x.last)}`].filter(Boolean).join(', '))), h('b', {}, n(x.n.posts, 'post'))))) : h('p', { class: 'chart-none' }, 'No property post yet.'))),
      h('section', {}, h('h2', {}, d.posts.length === 300 ? 'The newest 300 posts' : 'Every post'), h('div', { class: 'history-tools' }, h('div', { class: 'search' }, icon('search'), find), show, sort), found, ol, more)].filter(Boolean));
    list();
  };
  load();
  return head;
}
export const poster = ({ id }) => trail('poster', id);
export const group = ({ id }) => trail('group', id);
