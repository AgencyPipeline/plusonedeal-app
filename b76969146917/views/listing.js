import { act, api, areaText, empty, field, fullTime, h, intentTag, loading, priceText, rateText, select, shareText, time, toast, what, where } from '../lib.js';
import { icon, stageIcon } from '../icons.js';
import { announce, refreshLists, statusSelect } from '../pipeline.js';
import { starButton } from './cards.js';
import { checksSection, coreForm, counterpartsSection, detailsSection, submit } from './details.js';
import { calcLink } from './calculators.js';

const FLAGS = {
  intent_unknown: 'It is not clear whether this is a sale, a rental or a requirement.', intent_from_price: 'The post type was worked out from the price.',
  intent_conflict: 'The post mentions both sale and rent.', type_unknown: 'The kind of property is not clear.', price_missing: 'No price was found.',
  price_unusual: 'The price looks unusual.', location_missing: 'No location was found.', maybe_gone: 'The post says it is already sold, rented or no longer available.', sent_by_person: 'Someone moved this here from the set-aside messages.',
};
const showPhone = (p) => (/^91\d{10}$/.test(p) ? `+91 ${p.slice(2, 7)} ${p.slice(7)}` : `+${p}`);

function contact(phone, note, primary) {
  return h('div', { class: 'contact' }, h('div', {}, h('strong', {}, showPhone(phone)), h('span', {}, note)),
    h('a', { class: `button${primary ? ' primary' : ''}`, href: `tel:+${phone}` }, 'Call'),
    h('a', { class: 'button', href: `https://wa.me/${phone}`, target: '_blank', rel: 'noopener noreferrer' }, 'WhatsApp'));
}

function sharePanel(l) {
  const phone = l.phones[0] ?? l.senderPhone;
  const out = h('textarea', { rows: 5, 'aria-label': 'Message to share' });
  const who = select([['no', 'Leave the number out'], ['yes', 'Include the number']], 'no', { onchange: () => write() });
  const wa = h('a', { class: 'button primary', target: '_blank', rel: 'noopener noreferrer' }, 'Open in WhatsApp');
  const link = () => { wa.href = `https://wa.me/?text=${encodeURIComponent(out.value)}`; };
  const write = () => { out.value = shareText(l, who.value === 'yes' ? phone : null); link(); };
  out.addEventListener('input', link);
  write();
  const copy = async () => { try { await navigator.clipboard.writeText(out.value); toast('Copied'); } catch { out.select(); toast('Press Ctrl+C to copy the selected text.', { error: true }); } };
  const el = h('div', { class: 'panel', hidden: true }, field('Message', out, 'You can edit it first.'), phone && field('Contact number', who, 'Leave it out to keep the deal with you.'),
    h('div', { class: 'actions' }, wa, h('button', { type: 'button', onclick: copy }, 'Copy'), navigator.share && h('button', { type: 'button', onclick: () => navigator.share({ text: out.value }).catch(() => {}) }, 'More ways to share')),
    h('p', { class: 'hint' }, 'You choose who gets it and press send yourself. PlusOneDeal never sends WhatsApp messages.'));
  return el;
}

/** Everyone who posted this property, with each of their posts. */
function sharers(sources) {
  const people = new Map();
  for (const s of sources) { // newest first, so the newest name wins
    const key = s.phone ?? s.sender ?? s.id;
    if (!people.has(key)) people.set(key, { name: s.sender, phone: s.phone, posts: [] });
    people.get(key).posts.push(s); people.get(key).name ??= s.sender;
  }
  return [...people.values()].sort((a, b) => b.posts.length - a.posts.length || b.posts[0].sentAt - a.posts[0].sentAt);
}
const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** One property, however many times it was posted: where, by whom, and when. */
function spread(l, sources) {
  const people = sharers(sources); const places = new Map(); // newest first
  for (const s of sources) { if (!places.has(s.group)) places.set(s.group, { ...s, posts: [] }); places.get(s.group).posts.push(s); }
  const noun = sources.some((x) => x.kind === 'chat') ? 'chat' : 'group'; const first = sources.at(-1).sentAt; const last = sources[0].sentAt;
  const span = (posts) => (posts.length === 1 ? [time(posts[0].sentAt)] : [`${posts.length} times, first `, time(posts.at(-1).sentAt), ', last ', time(posts[0].sentAt)]);
  return h('section', { class: 'spread' }, h('h2', {}, sources.length === 1 ? 'Where it was posted' : `One property, posted ${sources.length} times`),
    h('dl', { class: 'spread-facts' }, [['First seen', fullTime(first)], ['Last seen', fullTime(last)], ['Posts', sources.length], [noun === 'chat' ? 'Chats' : 'Groups', places.size], ['People', people.length]].map(([k, v]) => h('div', {}, h('dt', {}, k), h('dd', {}, v)))),
    h('div', { class: 'spread-cols' },
      h('div', {}, h('h3', {}, `Seen in ${count(places.size, noun)}`), h('ul', { class: 'sources' }, [...places.values()].map((p) => h('li', {}, h('strong', { dir: 'auto' }, p.group), h('span', { class: 'hint' }, span(p.posts)),
        h('span', { class: 'hint' }, [p.via.length > 0 && `Read by the WhatsApp of ${p.via.join(' and ')}.`, !p.on && ' Switched off now, so new posts from there are not saved.'].filter(Boolean).join('')))))),
      h('div', {}, h('h3', {}, `Posted by ${count(people.length, 'person', 'people')}`), h('ul', { class: 'sources' }, people.map((p) => h('li', {}, h('strong', { dir: 'auto' }, p.name ?? 'Unknown sender'), p.phone ? h('a', { href: `tel:+${p.phone}` }, showPhone(p.phone)) : h('span', { class: 'hint' }, 'Number hidden by WhatsApp'),
        p.posts.map((x) => h('details', {}, h('summary', {}, h('span', { dir: 'auto' }, x.group), ', ', time(x.sentAt)), h('pre', { class: 'raw', dir: 'auto' }, x.text)))))))));
}

function reviewForm(l, reload) {
  const core = coreForm(l);
  const accept = h('button', { class: 'primary' }, l.reviewState === 'accepted' ? 'Save corrections' : 'Add to listings');
  const decide = async (button, body, done) => { if (await act(button, () => api(`/listings/${l.id}/review`, { method: 'POST', body }), done)) { refreshLists(); reload(body.decision); } };
  return h('form', { class: 'panel', onsubmit: (e) => {
    e.preventDefault();
    submit(accept, core.read, async (body) => { await api(`/listings/${l.id}/review`, { method: 'POST', body: { decision: 'accept', ...body } }); refreshLists(); reload('accept'); }, l.reviewState === 'accepted' ? 'Corrections saved' : 'Added to listings');
  } },
  l.reviewState === 'review' && h('div', {}, h('h3', {}, 'Why this needs a look'), h('ul', { class: 'plain' }, (l.flags.length ? l.flags.map((f) => FLAGS[f] ?? f) : ['Too few details to be sure.']).map((t) => h('li', {}, t)))),
  core.el,
  h('div', { class: 'actions' }, accept, l.reviewState !== 'dismissed' && h('button', { type: 'button', onclick: (e) => decide(e.target, { decision: 'dismiss' }, 'Dismissed') }, 'Dismiss: not useful')));
}

/** Who works on this. Without the right to assign, a person can only take a free one or hand back their own. */
function assignField(l, user, reload) {
  const say = (name) => h('div', { class: 'field' }, h('span', { class: 'field-label' }, 'Assigned to'), h('p', {}, name ?? 'Nobody'));
  if (!user.can.includes('edit')) return say(l.assignee);
  const save = (el, to, done) => act(el, () => api(`/listings/${l.id}/assignee`, { method: 'PUT', body: { userId: to || null } }), done).then((ok) => { if (ok) announce({ listing: { id: l.id, assignedTo: to || null, assignee: ok.assignee ?? null } }); reload(); });
  if (!user.can.includes('assign')) {
    const own = l.assignedTo === user.id; const el = say(own ? 'You' : l.assignee);
    if (own || !l.assignedTo) { const b = h('button', { type: 'button', onclick: () => save(b, own ? null : user.id, own ? 'Handed back' : 'This listing is yours') }, own ? 'Hand back' : 'Take it'); el.append(b); }
    return el;
  }
  const pick = select([[user.id, `${user.name} (you)`]], '', { onchange: () => save(pick, pick.value, pick.value ? `Assigned to ${pick.selectedOptions[0].textContent}` : 'Assigned to nobody') }, 'Nobody');
  const fill = (people) => { pick.append(...people.filter((p) => p.id !== user.id).map((p) => h('option', { value: p.id }, p.name))); if (l.assignedTo && ![...pick.options].some((o) => o.value === l.assignedTo)) pick.append(h('option', { value: l.assignedTo }, l.assignee ?? 'Someone')); pick.value = l.assignedTo ?? ''; };
  api('/team').then((d) => fill(d.people), () => fill([]));
  return field('Assigned to', pick);
}

export function listing({ id, back, backLabel = 'Listings', user }) {
  const may = (p) => user.can.includes(p);
  const el = h('section', { class: 'detail-pane', tabIndex: -1, 'aria-label': 'Listing' }, loading());
  let draft = ''; // a half-written note survives a reload of this pane
  window.addEventListener('listing', function moved({ detail: d }) {
    if (!el.isConnected) window.removeEventListener('listing', moved);
    else if (d.saved && d.listing.id === id) load();
  });
  async function load() {
    let d;
    try { d = await api(`/listings/${id}`); } catch (e) { el.replaceChildren(empty('This listing did not open', e.message, h('a', { class: 'button', href: back }, 'Back to listings'))); return; }
    const l = d.listing;
    const price = priceText(l);
    const facts = [['Price', price ? `${price}${l.pricePeriod === 'month' ? ' per month' : ''}${l.priceComputed ? ' (rate × area)' : ''}` : 'Not stated'], ['Rate', rateText(l)], ['Area', areaText(l)], ['Building', l.building ?? 'Not stated'], ['Location', [l.locality, l.city].filter(Boolean).join(', ') || 'Not stated'], ['Phone', l.phones.map(showPhone).join(', ') || 'None in the post'],
      [d.sources.length ? 'Posted by' : 'Contact', [l.senderName, l.senderPhone && showPhone(l.senderPhone)].filter(Boolean).join(', ') || (d.sources.length ? 'Number hidden by WhatsApp' : 'Not given')], ['First seen', fullTime(l.firstSeenAt)], ['Read with', d.sources.length > 0 && `${Math.round(l.confidence * 100)}% confidence`]].filter(([, v]) => v);
    const phones = [...l.phones.map((p) => [p, 'Number in the post']), ...(l.senderPhone && !l.phones.includes(l.senderPhone) ? [[l.senderPhone, 'Person who posted it']] : [])];

    const note = h('textarea', { rows: 3, maxLength: 2000, required: true, 'aria-label': 'New note', placeholder: 'What happened on the call?', value: draft, oninput: () => { draft = note.value; } });
    const save = h('button', {}, 'Add note');
    const correcting = h('details', { class: 'fold' }, h('summary', {}, 'Correct the details'), reviewForm(l, load));
    const reload = (decision) => { if (decision && l.reviewState === 'review') window.location.hash = '#/review'; load(); };

    const share = sharePanel(l);
    const shareBtn = h('button', { type: 'button', 'aria-expanded': 'false', onclick: () => { share.hidden = !share.hidden; shareBtn.setAttribute('aria-expanded', String(!share.hidden)); } }, 'Share');
    const undo = async () => { if (await act(null, () => api(`/listings/${id}/restore`, { method: 'POST' }), 'The listing is back')) { refreshLists(); window.location.hash = `#/listing/${id}`; window.dispatchEvent(new Event('hashchange')); } };
    const remove = may('remove') && h('button', { type: 'button', class: 'danger', onclick: async () => {
      if (!await act(remove, () => api(`/listings/${id}`, { method: 'DELETE' }))) return;
      announce({ id, gone: true }); window.location.hash = l.reviewState === 'review' ? '#/review' : back; toast('Listing deleted', { key: 'move', action: 'Undo', onAction: undo });
    } }, 'Delete');

    // The post exactly as WhatsApp delivered it, beside what was read from it.
    const oldestFirst = [...d.sources].reverse();
    const raw = h('pre', { class: 'raw', dir: 'auto' }, oldestFirst[0]?.text ?? l.text);
    const which = oldestFirst.length > 1 && select(oldestFirst.map((x, i) => [i, `${x.sender ?? 'Unknown sender'} in ${x.group}, ${fullTime(x.sentAt)}`]), 0, { 'aria-label': 'Which post to show', onchange: (e) => { raw.textContent = oldestFirst[e.target.value].text; } });
    const compare = h('section', { class: 'compare' },
      h('div', {}, h('h2', {}, d.sources.length ? 'Post as received' : 'Description'), which, raw, l.hasMedia && d.sources.length > 0 && h('p', { class: 'hint' }, 'The post had a photo, video or file. Open the group in WhatsApp to see it.')),
      h('div', {}, h('h2', {}, l.reviewState === 'review' ? 'Check the details' : 'Details read from it'),
        l.reviewState === 'review' && may('edit') ? reviewForm(l, reload) : [h('dl', {}, facts.flatMap(([k, v]) => [h('dt', {}, k), h('dd', {}, v)])), may('edit') && correcting]));

    el.replaceChildren(...[
      h('a', { class: 'back', href: l.reviewState === 'review' ? '#/review' : back }, icon('back'), h('span', {}, l.reviewState === 'review' ? 'To check' : backLabel)),
      h('header', { class: 'detail-head', 'data-hue': { sale: 'sale', rent: 'rent', buy_requirement: 'buyer', rent_requirement: 'tenant' }[l.intent] ?? 'plain' }, h('div', {}, intentTag(l.intent), l.reviewState === 'dismissed' && h('span', { class: 'tag tag-none' }, 'Dismissed')), h('h1', {}, [what(l), where(l)].filter(Boolean).join(' in ')),
        h('p', { class: 'detail-price' }, price ?? 'Price not stated', price && l.pricePeriod === 'month' && h('span', {}, ' per month')),
        h('div', { class: 'actions' }, starButton(l), l.reviewState === 'accepted' && shareBtn, calcLink(l) && h('a', { class: 'button', href: calcLink(l) }, 'Calculate'), remove)),
      share,
      phones.length ? h('div', { class: 'contacts' }, phones.map(([p, n], i) => contact(p, n, i === 0))) : h('p', { class: 'hint' }, d.sources.length ? 'No number in the post, and WhatsApp hides the sender. Find the message in the group to reply.' : 'No contact number was added.'),
      l.reviewState === 'accepted' && h('div', { class: 'status-line' }, field('Status', statusSelect(l, user)), assignField(l, user, load)),
      compare,
      d.sources.length > 0 && spread(l, d.sources),
      l.reviewState === 'accepted' && detailsSection(l, load, may('edit')), l.reviewState === 'accepted' && checksSection(l, load, may('edit')), l.reviewState === 'accepted' && counterpartsSection(l),
      d.matches.length > 0 && h('section', {}, h('h2', {}, 'Matches'), d.matches.map((m) => h('div', { class: 'match' }, h('strong', {}, `${m.score}% ${m.name}`), h('ul', { class: 'reasons' }, m.reasons.map((r) => h('li', { class: `reason-${r.result}` }, h('span', { class: 'sr' }, { yes: 'Fits: ', close: 'Close: ', no: 'Does not fit: ', unknown: 'Unknown: ' }[r.result]), r.note)))))),
      h('section', {}, h('h2', {}, 'Notes'), may('edit') && h('form', { class: 'note-form', onsubmit: async (e) => { e.preventDefault(); if (await act(save, () => api(`/listings/${id}/notes`, { method: 'POST', body: { body: note.value } }), 'Note added')) { draft = ''; load(); } } }, note, save, h('span', { class: 'hint' }, 'Notes cannot be edited or removed later.')),
        !d.notes.length && !may('edit') && h('p', { class: 'hint' }, 'No notes yet.'), d.notes.map((n) => h('article', { class: 'note' }, h('p', {}, n.body), h('footer', {}, `${n.author}, `, time(n.createdAt))))),
      d.history.length > 0 && h('section', {}, h('h2', {}, 'History'), h('ol', { class: 'moves' }, d.history.map((m) => h('li', {}, m.to ? stageIcon(m.to) : icon('person'), h('span', {}, m.to ? `${m.from} to ${m.to}` : m.assignedTo ? `Assigned to ${m.assignedTo}` : 'Assigned to nobody'), h('span', { class: 'hint' }, `${m.author ?? 'Someone'}, `, time(m.at)))))),
    ].filter(Boolean));
  }
  load().then(() => { if (window.innerWidth < 1100) window.scrollTo(0, 0); el.scrollTop = 0; });
  return el;
}
