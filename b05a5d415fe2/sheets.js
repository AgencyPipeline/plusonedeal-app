// Reads .xlsx and .csv files in the browser, without a library. The file itself never leaves the computer; only its rows are sent.

async function unzip(buffer) {
  const v = new DataView(buffer); const bytes = new Uint8Array(buffer); let end = buffer.byteLength - 22;
  while (end >= 0 && v.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new Error('This is not an Excel file that can be read. Save it as .xlsx or .csv and try again.');
  const files = new Map(); let at = v.getUint32(end + 16, true);
  for (let i = v.getUint16(end + 10, true); i > 0 && v.getUint32(at, true) === 0x02014b50; i--) {
    const [n, x, c] = [28, 30, 32].map((o) => v.getUint16(at + o, true)); const start = v.getUint32(at + 42, true);
    files.set(new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + n)), { how: v.getUint16(at + 10, true), size: v.getUint32(at + 20, true), full: v.getUint32(at + 24, true), start: start + 30 + v.getUint16(start + 26, true) + v.getUint16(start + 28, true) });
    at += 46 + n + x + c;
  }
  return async (name) => {
    const f = files.get(name); if (!f) return null; if (f.full > 60e6) throw new Error('This file is too big. Split it into smaller ones.');
    const raw = new Blob([bytes.subarray(f.start, f.start + f.size)]); const text = await new Response(f.how === 8 ? raw.stream().pipeThrough(new DecompressionStream('deflate-raw')) : raw).text();
    return new DOMParser().parseFromString(text, 'application/xml');
  };
}
const all = (el, tag) => [...el.getElementsByTagNameNS('*', tag)];
const words = (el) => all(el, 't').filter((t) => t.parentNode.localName !== 'rPh').map((t) => t.textContent).join('');
const column = (ref) => [...ref.replace(/\d/g, '')].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;

async function xlsx(buffer) {
  const open = await unzip(buffer); const book = await open('xl/workbook.xml'); const rels = await open('xl/_rels/workbook.xml.rels'); if (!book || !rels) throw new Error('This Excel file has no sheets that can be read.');
  const target = Object.fromEntries(all(rels, 'Relationship').map((r) => [r.getAttribute('Id'), r.getAttribute('Target')])); const shared = await open('xl/sharedStrings.xml'); const strings = shared ? all(shared, 'si').map(words) : [];
  const out = [];
  for (const s of all(book, 'sheet')) {
    const path = target[[...s.attributes].find((a) => a.localName === 'id' && a.prefix)?.value]; if (!path) continue;
    const doc = await open(path.startsWith('/') ? path.slice(1) : `xl/${path}`); if (!doc) continue;
    const rows = all(doc, 'row').map((r) => { const cells = []; for (const c of all(r, 'c')) { const type = c.getAttribute('t'); const v = all(c, 'v')[0]?.textContent ?? ''; cells[column(c.getAttribute('r') ?? 'A')] = type === 's' ? strings[Number(v)] ?? '' : type === 'inlineStr' ? words(c) : type === 'e' ? '' : v !== '' && type !== 'str' && type !== 'b' ? Number(v) : v; } return Array.from(cells, (c) => c ?? ''); });
    out.push({ name: s.getAttribute('name'), rows });
  }
  return out;
}

export function csv(text) {
  const rows = [[]]; let cell = ''; let quoted = false; const first = text.split('\n', 1)[0]; const sep = [',', ';', '\t'].sort((a, b) => first.split(b).length - first.split(a).length)[0];
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) { if (c !== '"') cell += c; else if (text[i + 1] === '"') { cell += c; i++; } else quoted = false; } else if (c === '"' && !cell) quoted = true; else if (c === sep) { rows.at(-1).push(cell); cell = ''; } else if (c === '\n') { rows.at(-1).push(cell.replace(/\r$/, '')); cell = ''; rows.push([]); } else cell += c;
  }
  rows.at(-1).push(cell); return rows;
}

/** @returns {Promise<{name: string, rows: (string|number)[][]}[]>} */
export async function readFile(file) {
  if (file.size > 15e6) throw new Error('This file is over 15 MB. Split it into smaller ones.');
  if (/\.xls$/i.test(file.name)) throw new Error('This is the old Excel format. Open it in Excel and save it as .xlsx first.');
  return /\.(?:csv|tsv|txt)$/i.test(file.name) ? [{ name: file.name.replace(/\.\w+$/, ''), rows: csv((await file.text()).replace(/^\uFEFF/, '')) }] : xlsx(await file.arrayBuffer());
}

/** What each column is, by the words in its heading. The first rule that fits an unused column wins. */
export const COLUMNS = [
  ['message', 'Original message', /original|message|^post$|^text$/i], ['at', 'Date posted', /posting date|posted (?:on|at)|date|timestamp/i], ['times', 'Times reposted', /repost|times/i], ['priceTo', 'Highest price', /price (?:to|upper|max)|upper range|budget (?:upper|to|max)|(?:highest|max)\w* (?:price|rent|budget)/i],
  ['deposit', 'Deposit', /deposit|advance/i], ['deal', 'Deal type', /^deal/i], ['units', 'Number of units', /units|no\. of/i], ['tenants', 'Tenants', /tenant|bachelor|communit|preference/i],
  ['price', 'Price or rent', /rent|price|budget|amount|asking|cost/i], ['type', 'Property type', /type|bhk|config/i], ['society', 'Society or building', /society|building|project(?! *\/)|tower/i], ['place', 'Location', /location|area(?! *\()|locality|project|place|address/i],
  ['floor', 'Floor', /floor|lower|upper/i], ['area', 'Size', /carpet|sq|size|area/i], ['phone', 'Phone', /phone|mobile|number(?!.*name)|whatsapp/i], ['poster', 'Posted by', /posted by|broker|agent|name|owner/i], ['contact', 'Contact', /contact/i], ['details', 'Other details', /detail|remark|note|description|comment/i],
];
const filled = (r) => r.filter((c) => String(c).trim()).length;

/** Finds the heading row and what the sheet is about. */
export function understand(sheet) {
  const score = (r) => (filled(r) < 2 ? 0 : COLUMNS.filter(([, , re]) => r.some((c) => typeof c === 'string' && c.length < 60 && re.test(c))).length);
  const best = sheet.rows.slice(0, 15).map((r, i) => [score(r), -i]).sort((a, b) => b[0] - a[0] || b[1] - a[1])[0] ?? [0, 0]; const head = -best[1]; const titles = (sheet.rows[head] ?? []).map((c) => String(c).trim()); const map = {};
  for (const [key, , re] of COLUMNS) { const i = titles.findIndex((t, n) => t && re.test(t) && !Object.values(map).includes(n)); if (i >= 0) map[key] = i; }
  const about = `${sheet.name} ${titles.join(' ')}`; const name = sheet.name; const wanted = /requir|wanted|need|demand|looking/i.test(name); const renting = /rent|lease|tenant/i.test(name) || (!/buy|sale|sell/i.test(name) && /rent|tenant/i.test(about));
  const skip = best[0] < 3 || /jodi|gap|overview|summary|match|dashboard/i.test(name);
  return { ...sheet, titles, head, map, body: sheet.rows.slice(head + 1).filter((r) => filled(r) > 1), kind: skip ? '' : `${renting ? (wanted ? 'rent_requirement' : 'rent') : wanted ? 'buy_requirement' : 'sale'}` };
}
/** An Excel date is a count of days, a CSV one is text. Both are the clock on the wall where the sheet was made. */
export function dateOf(cell) {
  if (typeof cell === 'number') { if (cell < 30000 || cell > 80000) return null; const d = new Date(Math.round((cell - 25569) * 86400) * 1000); return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), d.getUTCHours(), d.getUTCMinutes()).getTime(); }
  const m = /^(\d{1,2})[-/. ](\d{1,2}|[a-z]{3,9})[-/. ](\d{2,4})(?:[ ,T]+(\d{1,2}):(\d{2})\s*(am|pm)?)?/i.exec(String(cell).trim()); // day first, as in India
  if (m) { const month = /^\d/.test(m[2]) ? Number(m[2]) - 1 : ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'].indexOf(m[2].slice(0, 3).toLowerCase()); let hour = Number(m[4] ?? 12); if (/pm/i.test(m[6] ?? '') && hour < 12) hour += 12; if (/am/i.test(m[6] ?? '') && hour === 12) hour = 0; return month < 0 || month > 11 ? null : new Date(Number(m[3]) + (m[3].length < 3 ? 2000 : 0), month, Number(m[1]), hour, Number(m[5] ?? 0)).getTime(); }
  const t = /^\d{4}-\d{2}-\d{2}/.test(String(cell)) ? Date.parse(cell) : NaN; return Number.isFinite(t) ? t : null;
}
export function toRow(sheet, r) {
  const get = (k) => (sheet.map[k] == null ? '' : r[sheet.map[k]] ?? ''); const cells = {};
  for (const [k] of COLUMNS) if (!['at', 'times'].includes(k)) { const v = String(get(k)).trim(); if (v) cells[k] = v; }
  return { kind: sheet.kind, cells, at: dateOf(get('at')) ?? undefined, times: Number(get('times')) || undefined };
}
