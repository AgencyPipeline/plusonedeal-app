// How one listing looks: a card on the board and on narrow screens, a table row on wide ones.
import { act, ago, api, areaText, fullTime, h, intentTag, priceText, what } from '../lib.js';
import { grossYield, isStale } from '../fields.js';
import { icon } from '../icons.js';
import { announce, statusSelect } from '../pipeline.js';

/** A star that belongs to the person logged in. */
export function starButton(l) {
  const el = h('button', { type: 'button', class: 'star', 'aria-pressed': String(l.favourite), 'aria-label': `Favourite: ${what(l)}`, title: l.favourite ? 'Remove from favourites' : 'Add to favourites', onclick: async () => {
    const on = !l.favourite;
    if (await act(el, () => api(`/listings/${l.id}/favourite`, { method: 'PUT', body: { on } }))) { l.favourite = on; el.setAttribute('aria-pressed', String(on)); el.title = on ? 'Remove from favourites' : 'Add to favourites'; announce({ id: l.id, favourite: on }); }
  } }, icon('star'));
  return el;
}

const place = (l) => [l.locality, l.city].filter(Boolean).join(', ');
const source = (l) => (l.origin === 'manual' && !l.groupCount ? 'Added by hand' : l.origin === 'import' && !l.groupCount ? 'From a file' : fromGroup(l));
const fromGroup = (l) => (l.groupCount > 1 ? `${l.groupName} +${l.groupCount - 1}` : l.groupName);
const when = (l) => h('time', { dateTime: new Date(l.firstSeenAt).toISOString(), title: fullTime(l.firstSeenAt) }, ago(l.firstSeenAt));
const SHORT = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short' });
const n = (x, one, many = `${one}s`) => `${x} ${x === 1 ? one : many}`;
/** How often it was posted, in how many groups, by how many people, and from when to when. */
export const tracked = (l) => (l.origin === 'manual' && !l.groupCount ? null : h('span', { class: `tracked${l.timesSeen > 1 ? ' again' : ''}`, title: `First seen ${fullTime(l.firstSeenAt)}, last seen ${fullTime(l.lastSeenAt)}` },
  h('b', {}, icon('repeat'), l.timesSeen > 1 ? `Posted ${l.timesSeen} times` : 'Posted once'), l.groupCount > 0 && h('span', {}, n(l.groupCount, 'group')), l.sharerCount > 0 && h('span', {}, n(l.sharerCount, 'poster')),
  l.timesSeen > 1 && h('span', { class: 'tracked-when' }, `First ${SHORT.format(new Date(l.firstSeenAt))}, last ${ago(l.lastSeenAt)}`)));
const price = (l) => { const p = priceText(l); return h('span', { class: `price${p ? '' : ' none'}` }, p ?? 'Price not stated', p && l.pricePeriod === 'month' && h('small', {}, ' a month')); };
/** The few things worth knowing before opening it, most urgent first. */
function flags(l) {
  const d = l.details ?? {}; const y = grossYield(l); const n = Object.keys(l.checks ?? {}).length;
  const all = [d.availability === 'gone' && ['Sold or rented', 'bad'], d.availability === 'token' && ['Token done', 'bad'], d.availability === 'negotiation' && ['Under negotiation', 'wait'], isStale(l) && ['Confirm again', 'wait'], d.distress === 'yes' && ['Distress', 'hot'], y != null && [`${y}% yield`, 'good'], d.heavyDeposit === 'yes' && ['Heavy deposit', 'plain'], d.postedBy === 'owner' && ['Direct owner', 'plain'], n > 0 && [`${n} verified`, 'good']].filter(Boolean).slice(0, 3);
  return all.length > 0 && h('span', { class: 'flags' }, all.map(([text, tone]) => h('span', { class: `flag flag-${tone}` }, text)));
}
const score = (l) => l.bestScore != null && h('span', { class: 'score' }, `${l.bestScore}% match`);

/** Two letters for whoever has this listing. */
const holder = (l) => l.assignee && h('span', { class: 'holder', title: `Assigned to ${l.assignee}`, 'aria-label': `Assigned to ${l.assignee}` }, l.assignee.split(/\s+/).map((w) => [...w][0]).slice(0, 2).join('').toUpperCase());

const HUE = { sale: 'sale', rent: 'rent', buy_requirement: 'buyer', rent_requirement: 'tenant' };

export function boardCard(l, user) {
  const open = h('a', { class: 'kcard-main', href: `#/listing/${l.id}` },
    h('span', { class: 'kcard-top' }, intentTag(l.intent), h('span', { class: 'kcard-right' }, score(l), holder(l))), price(l),
    h('span', { class: 'title' }, [what(l), areaText(l)].filter(Boolean).join(', ')),
    l.building && h('span', { class: 'society' }, l.building), h('span', { class: 'place' }, place(l) || 'Location not stated'), flags(l), tracked(l),
    h('span', { class: 'source' }, icon('groups'), h('span', { class: 'cut' }, source(l) ?? 'Unknown group'), when(l)));
  open.draggable = false;
  return h('li', { class: 'kcard', 'data-hue': HUE[l.intent] ?? 'plain', 'data-id': l.id }, open, h('div', { class: 'kcard-foot' }, statusSelect(l, user), starButton(l)));
}

export function row(l, { review, user }) {
  return h('li', { class: 'row', 'data-hue': HUE[l.intent] ?? 'plain', 'data-id': l.id },
    h('a', { class: 'row-main', href: `#/listing/${l.id}` },
      h('span', { class: 'cell-price' }, price(l), intentTag(l.intent)),
      h('span', { class: 'cell-what' }, h('span', { class: 'title' }, [what(l), l.building].filter(Boolean).join(', ')), h('span', { class: 'cut sub' }, [place(l), areaText(l)].filter(Boolean).join(' · ') || l.text.replace(/\s+/g, ' ')), flags(l), tracked(l)),
      h('span', { class: 'cell-source' }, h('span', { class: 'cut' }, source(l) ?? 'Unknown group'), h('span', { class: 'sub' }, when(l))),
      h('span', { class: 'cell-score' }, score(l), holder(l))),
    h('div', { class: 'row-side' }, !review && statusSelect(l, user), starButton(l)));
}

/** Grey shapes at the real size while the first data arrives, so nothing jumps. */
export const skeleton = (n, kind) => Array.from({ length: n }, () => h('li', { class: `${kind} bones`, 'aria-hidden': 'true' }, h('span'), h('span'), h('span')));

/** Swap a card for its new version without losing the keyboard position. */
export function swap(old, fresh) {
  const focused = old.contains(document.activeElement) ? document.activeElement.tagName : null;
  if (old.isConnected) old.replaceWith(fresh);
  if (focused) fresh.querySelector(focused.toLowerCase())?.focus({ preventScroll: true });
  return fresh;
}
