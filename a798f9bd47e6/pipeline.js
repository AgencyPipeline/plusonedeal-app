// Moving a listing through the stages. The board, the list and the open listing all use this one path,
// so they always agree, and every move can be undone.
import { STATUSES, api, h, toast, what } from './lib.js';
import { stageIcon } from './icons.js';

/** Tell every screen about a change: { listing: { id, status } } or { id, favourite } when it changed,
 * { id, gone } when it was removed, { reload } when the screen should ask the server again. */
export const announce = (detail) => window.dispatchEvent(new CustomEvent('listing', { detail }));

/** Something changed that any list may show. Each reloads when it is next on screen, with its filters and place kept. */
export const refreshLists = () => announce({ reload: true });

const queue = new Map(); // one save at a time per listing, in the order they were made
export function moveTo(l, to, { undoing = false } = {}) {
  const from = l.status;
  if (from === to) return Promise.resolve(true);
  const next = { ...l, status: to };
  announce({ listing: { id: l.id, status: to } });
  const save = (queue.get(l.id) ?? Promise.resolve(true)).then((ok) => { if (ok) return api(`/listings/${l.id}/status`, { method: 'PUT', body: { status: to, from } }); throw null; });
  const result = save.then(() => {
    announce({ listing: { id: l.id, status: to }, saved: true });
    toast(undoing ? `${what(l)} is back in ${to}` : `${what(l)} moved to ${to}`, { key: 'move', ...(undoing ? {} : { action: 'Undo', onAction: () => moveTo(next, from, { undoing: true }) }) });
    return true;
  }, (e) => {
    if (e) { announce({ listing: { id: l.id, status: from }, reload: e.status !== 0 }); toast(e.status === 0 ? `${what(l)} was not moved. ${e.message}` : e.message, { key: 'move', error: true }); }
    return false;
  });
  queue.set(l.id, result);
  result.then(() => { if (queue.get(l.id) === result) queue.delete(l.id); });
  return result;
}

/** The status dropdown on every card and row: the way to move a listing without dragging. */
export function statusSelect(l, user) {
  if (!user.can.includes('edit')) return h('span', { class: 'status status-fixed' }, stageIcon(l.status), h('span', {}, l.status));
  const el = h('select', { 'aria-label': `Status of ${what(l)}` }, STATUSES.map(([v]) => h('option', { value: v }, v)));
  el.value = l.status;
  let arrows = false; let timer; let sent = false; // moving the card takes it off the page, which also fires blur
  const commit = () => { clearTimeout(timer); arrows = false; if (sent || el.value === l.status) return; sent = true; moveTo(l, el.value).then((ok) => { if (!ok) { sent = false; el.value = l.status; } }); };
  // On a closed dropdown every arrow press is a change. Wait until the person stops, so passing over a stage does not record it.
  el.addEventListener('keydown', (e) => { if (e.key.startsWith('Arrow')) arrows = true; else if (e.key === 'Enter') commit(); });
  el.addEventListener('change', () => { clearTimeout(timer); if (arrows) timer = setTimeout(commit, 900); else commit(); });
  el.addEventListener('blur', commit);
  return h('span', { class: 'status' }, stageIcon(l.status), el);
}
