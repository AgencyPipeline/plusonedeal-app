// Brings an Excel or CSV sheet into the ERP: choose, check, save. Nothing is saved before the person has seen the result.
import { INTENTS, act, api, bhkText, field, h, intentTag, labelOf, page, priceText, select, toast, TYPES, where } from '../lib.js';
import { COLUMNS, readFile, toRow, understand } from '../sheets.js';
import { forgetLists } from './inbox.js';
import { icon } from '../icons.js';

const STATES = { new: ['New', 'good'], check: ['New, to check', 'wait'], have: ['Already here', 'plain'], twice: ['Repeated in the file', 'plain'], deleted: ['You deleted it before', 'bad'], empty: ['Not a listing', 'plain'] };
const PER_CALL = 3;

export function importer(ctx) {
  const out = h('div', { class: 'importer' }); let sheets = []; let name = ''; let checked = null;
  const batches = async (path, rows, extra, tick) => {
    const items = [];
    for (let i = 0; i < rows.length; i += PER_CALL) {
      const part = rows.slice(i, i + PER_CALL); const body = { source: part[0].source, rows: part.map(({ source: _, ...r }) => r), ...extra, last: i + PER_CALL >= rows.length }; let d;
      for (let go = 0; ; go++) { try { d = await api(path, { method: 'POST', body }); break; } catch (e) { if (go > 2 || (e.status >= 400 && e.status < 500 && e.status !== 429)) throw e; await new Promise((r) => { setTimeout(r, 1500 * (go + 1)); }); } }
      items.push(...d.items.map((x) => ({ ...x, row: x.row + i }))); if (!out.isConnected) throw new Error('Stopped, because you left the screen.'); tick(Math.min(rows.length, i + PER_CALL), rows.length);
    }
    return items;
  };
  const progress = (label) => { const bar = h('span'); const text = h('p', { role: 'status' }, label); return { el: h('div', { class: 'panel' }, text, h('div', { class: 'steps-bar', 'aria-hidden': 'true' }, bar), h('p', { class: 'hint' }, 'Keep this screen open until it is done.')), tick: (n, all) => { bar.style.width = `${(n / all) * 100}%`; text.textContent = `${label}: ${n} of ${all} rows`; } }; };
  // Rows of one sheet travel together, because the sheet's name helps to read them
  const rowsOf = () => sheets.filter((s) => s.kind).flatMap((s) => s.body.map((r) => ({ ...toRow(s, r), source: `${name} ${s.name}` })));
  const inOrder = (rows) => { const groups = new Map(); for (const r of rows) { if (!groups.has(r.source)) groups.set(r.source, []); groups.get(r.source).push(r); } return [...groups.values()]; };
  const run = async (path, extra, label) => {
    const groups = inOrder(rowsOf()); const total = groups.reduce((n, g) => n + g.length, 0); const p = progress(label); out.replaceChildren(p.el); const items = []; let done = 0;
    for (const g of groups) { const got = await batches(path, g, { ...extra }, (n) => p.tick(done + n, total)); items.push(...got.map((x) => ({ ...x, row: x.row + done }))); done += g.length; }
    return { items, total };
  };

  const take = async (file) => {
    if (!file) return;
    try { sheets = (await readFile(file)).map(understand).filter((s) => s.body.length); name = file.name.replace(/\.\w+$/, ''); if (!sheets.length) throw new Error('No rows were found in this file.'); choose(); } catch (e) { toast(e.message, { error: true }); }
  };
  function start() {
    const input = h('input', { type: 'file', accept: '.xlsx,.csv,.tsv', 'aria-label': 'Choose a file', onchange: () => take(input.files[0]) });
    const zone = h('div', { class: 'drop' }, icon('upload'), h('h2', {}, 'Drop an Excel or CSV file here'), h('p', {}, 'Listings, requirements, or both. Several sheets are fine.'), input);
    zone.addEventListener('dragover', (e) => { e.preventDefault(); zone.classList.add('over'); }); zone.addEventListener('dragleave', () => zone.classList.remove('over')); zone.addEventListener('drop', (e) => { e.preventDefault(); zone.classList.remove('over'); take(e.dataTransfer.files[0]); });
    out.replaceChildren(zone, h('ul', { class: 'plain hint' }, ['You see every row before anything is saved.', 'A listing you already have is not added twice. It only gains what was missing.', 'Names and phone numbers stay inside PlusOneDeal.', 'Nobody gets an alert about imported rows.'].map((t) => h('li', {}, t))));
  }
  function choose() {
    const go = h('button', { type: 'button', class: 'primary', onclick: check }); const say = () => { const n = sheets.filter((s) => s.kind).reduce((sum, s) => sum + s.body.length, 0); go.textContent = `Check ${n} rows`; go.disabled = !n; };
    out.replaceChildren(h('h2', {}, name), ...sheets.map((s) => h('section', { class: 'panel' }, h('div', { class: 'form-grid' }, field(`${s.name}: ${s.body.length} rows`, select(INTENTS, s.kind, { onchange: (e) => { s.kind = e.target.value; say(); } }, 'Leave this sheet out'))),
      h('details', { class: 'fold' }, h('summary', {}, 'What each column holds'), h('div', { class: 'form-grid' }, COLUMNS.map(([k, label]) => field(label, select(s.titles.map((t, i) => [i, t || `Column ${i + 1}`]), s.map[k] ?? '', { onchange: (e) => { if (e.target.value === '') delete s.map[k]; else s.map[k] = Number(e.target.value); } }, 'Not in this sheet'))))))),
    h('div', { class: 'actions' }, go, h('button', { type: 'button', onclick: start }, 'Choose another file'))); say();
  }
  async function check() {
    try { checked = await run('/import/check', {}, 'Checking'); review(); } catch (e) { toast(e.message, { error: true }); choose(); }
  }
  function review() {
    const { items, total } = checked; const n = (k) => items.filter((i) => i.state === k).length; const adding = n('new') + n('check'); let show = '';
    const list = h('div', { class: 'preview scroll-x' });
    const draw = () => { const rows = items.filter((i) => !show || i.state === show); list.replaceChildren(h('table', {}, h('thead', {}, h('tr', {}, ['Result', 'Post', 'Property', 'Where', 'Price', 'Deposit', 'Posted by'].map((t) => h('th', { scope: 'col' }, t)))), h('tbody', {}, rows.slice(0, 300).map(({ state, listing: l, id }) => h('tr', {}, h('td', {}, h('span', { class: `flag flag-${STATES[state][1]}` }, STATES[state][0]), id && h('a', { href: `#/listing/${id}`, target: '_blank' }, ' Open')), h('td', {}, intentTag(l.intent)), h('td', {}, [bhkText(l.bhk), labelOf(TYPES, l.propertyType)].filter(Boolean).join(' ') || 'Not clear'), h('td', {}, where({ ...l, building: l.building ?? l.details.societies }) || 'Not stated'), h('td', {}, priceText(l) ?? 'Not stated'), h('td', {}, l.details.deposit ? `₹${l.details.deposit.toLocaleString('en-IN')}` : ''), h('td', {}, [l.contact ?? l.details.agency, l.phones[0] && `+${l.phones[0]}`].filter(Boolean).join(', '))))))); if (rows.length > 300) list.append(h('p', { class: 'hint' }, `The first 300 of ${rows.length}.`)); };
    draw();
    out.replaceChildren(h('div', { class: 'sums' }, [[n('new'), 'new listings', 'good'], [n('check'), 'new, for you to check', 'bad'], [n('have'), 'already here'], [n('twice'), 'repeated in the file'], ...(n('deleted') ? [[n('deleted'), 'deleted before, left out']] : [])].map(([x, label, c]) => h('div', { class: c ?? '' }, h('strong', {}, x), h('span', {}, label)))),
      h('p', { class: 'hint' }, `${total} rows were read. One row can hold several flats. Rows that repeat each other are joined while saving, so the final number can be lower.`),
      h('div', { class: 'actions' }, h('button', { type: 'button', class: 'primary', disabled: !adding && !n('have'), onclick: save }, adding ? `Save up to ${adding} listings` : 'Fill gaps in what is here'), h('button', { type: 'button', onclick: choose }, 'Back to the columns')),
      field('Show', select(Object.entries(STATES).filter(([k]) => n(k)).map(([k, [label]]) => [k, `${label} (${n(k)})`]), '', { onchange: (e) => { show = e.target.value; draw(); } }, 'All rows')), list);
  }
  async function save() {
    const importId = crypto.randomUUID(); let saved;
    try { saved = await run('/import', { importId }, 'Saving'); } catch (e) { toast(e.message, { error: true }); done(importId, null, e.message); return; }
    done(importId, saved);
  }
  function done(importId, saved, problem) {
    forgetLists(); const n = (k) => saved.items.filter((i) => i.state === k).length;
    out.replaceChildren(h('div', { class: 'panel' }, h('h2', {}, saved ? `${n('new') + n('check')} listings added` : 'The import stopped part way'),
      h('p', {}, saved ? `${n('have') + n('twice')} rows matched a listing that was already here, so nothing was added twice.` : `${problem} What was saved so far is kept. Import the file again to finish: nothing is added twice.`),
      h('div', { class: 'actions' }, ctx.user.can.includes('requirements') && ctx.user.can.includes('listings') && h('a', { class: 'button primary', href: '#/jodi' }, 'See the Jodi'), h('a', { class: 'button', href: '#/inbox/list?origin=import' }, 'Open the listings'), saved && n('check') > 0 && ctx.user.can.includes('review') && h('a', { class: 'button', href: '#/review' }, `Check ${n('check')}`),
        h('button', { type: 'button', class: 'danger', onclick: async (e) => { const r = await act(e.currentTarget, () => api(`/import/${importId}/undo`, { method: 'POST', body: {} })); if (r) { toast(`${r.removed} listings moved to Deleted${r.kept ? `. ${r.kept} stay, because someone worked on them or they were posted again` : ''}`); forgetLists(); start(); } } }, 'Take this import back')),
      h('button', { type: 'button', class: 'link', onclick: start }, 'Import another file')));
  }
  start();
  return page('Import a file', 'Bring in listings and requirements from Excel or CSV. The file stays on your computer; only its rows are read.', out);
}
