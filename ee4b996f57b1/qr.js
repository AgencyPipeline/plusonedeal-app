// Turns text into a QR code, drawn as SVG. Written here so the linking code never goes to another website.
// Byte mode, error correction level L, versions 1 to 22 (enough for 1,000 characters).
const EC_PER_BLOCK = [0, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28];
const BLOCKS = [0, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9];

function modules(v) { // how many bits version v holds, error correction included
  let n = (16 * v + 128) * v + 64;
  if (v >= 2) { const a = Math.floor(v / 7) + 2; n -= (25 * a - 10) * a - 55; if (v >= 7) n -= 36; }
  return n;
}
const mul = (x, y) => { let z = 0; for (let i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11d); z ^= ((y >>> i) & 1) * x; } return z; };
function divisor(degree) {
  const r = new Array(degree).fill(0); r[degree - 1] = 1; let root = 1;
  for (let i = 0; i < degree; i++) { for (let j = 0; j < degree; j++) { r[j] = mul(r[j], root); if (j + 1 < degree) r[j] ^= r[j + 1]; } root = mul(root, 2); }
  return r;
}
function remainder(data, div) {
  const r = new Array(div.length).fill(0);
  for (const b of data) { const f = b ^ r.shift(); r.push(0); div.forEach((c, i) => { r[i] ^= mul(c, f); }); }
  return r;
}

/** @returns {boolean[][]} rows of dark squares */
export function qrMatrix(text) {
  const bytes = [...new TextEncoder().encode(text)];
  let v = 1; const dataBytes = (n) => (modules(n) >> 3) - EC_PER_BLOCK[n] * BLOCKS[n];
  while (v <= 22 && dataBytes(v) * 8 < 4 + (v < 10 ? 8 : 16) + bytes.length * 8) v++;
  if (v > 22) throw new Error('Too long for a QR code.');
  const bits = []; const put = (value, n) => { for (let i = n - 1; i >= 0; i--) bits.push((value >>> i) & 1); };
  put(4, 4); put(bytes.length, v < 10 ? 8 : 16); bytes.forEach((b) => put(b, 8));
  const room = dataBytes(v) * 8; put(0, Math.min(4, room - bits.length)); put(0, (8 - (bits.length % 8)) % 8);
  for (let pad = 0xec; bits.length < room; pad ^= 0xec ^ 0x11) put(pad, 8);
  const data = []; for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(''), 2));

  const ec = EC_PER_BLOCK[v]; const total = modules(v) >> 3; const short = BLOCKS[v] - (total % BLOCKS[v]); const shortLen = Math.floor(total / BLOCKS[v]) - ec; const div = divisor(ec);
  const blocks = []; for (let i = 0, at = 0; i < BLOCKS[v]; i++) { const d = data.slice(at, at += shortLen + (i < short ? 0 : 1)); blocks.push({ d, e: remainder(d, div) }); }
  const all = []; for (let i = 0; i <= shortLen; i++) for (const b of blocks) if (i < b.d.length) all.push(b.d[i]);
  for (let i = 0; i < ec; i++) for (const b of blocks) all.push(b.e[i]);

  const size = v * 4 + 17; const grid = Array.from({ length: size }, () => new Array(size).fill(false)); const fixed = grid.map((r) => r.slice());
  const set = (x, y, dark) => { if (x >= 0 && y >= 0 && x < size && y < size) { grid[y][x] = Boolean(dark); fixed[y][x] = true; } };
  for (let i = 0; i < size; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
  for (const [cx, cy] of [[3, 3], [size - 4, 3], [3, size - 4]]) for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) { const d = Math.max(Math.abs(x), Math.abs(y)); set(cx + x, cy + y, d !== 2 && d !== 4); }
  if (v > 1) {
    const n = Math.floor(v / 7) + 2; const step = Math.floor((v * 8 + n * 3 + 5) / (n * 4 - 4)) * 2; const pos = [6]; for (let p = size - 7; pos.length < n; p -= step) pos.splice(1, 0, p);
    pos.forEach((x, i) => pos.forEach((y, j) => { if ((i === 0 && j === 0) || (i === 0 && j === n - 1) || (i === n - 1 && j === 0)) return; for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) set(x + a, y + b, Math.max(Math.abs(a), Math.abs(b)) !== 1); }));
  }
  const format = (mask) => {
    const f = (1 << 3) | mask; let r = f; for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537); const b = ((f << 10) | r) ^ 0x5412; const bit = (i) => (b >>> i) & 1;
    for (let i = 0; i <= 5; i++) set(8, i, bit(i)); set(8, 7, bit(6)); set(8, 8, bit(7)); set(7, 8, bit(8)); for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i));
    for (let i = 0; i < 8; i++) set(size - 1 - i, 8, bit(i)); for (let i = 8; i < 15; i++) set(8, size - 15 + i, bit(i)); set(8, size - 8, 1);
  };
  format(0);
  if (v >= 7) { let r = v; for (let i = 0; i < 12; i++) r = (r << 1) ^ ((r >>> 11) * 0x1f25); const b = (v << 12) | r; for (let i = 0; i < 18; i++) { const a = size - 11 + (i % 3); const c = Math.floor(i / 3); set(a, c, (b >>> i) & 1); set(c, a, (b >>> i) & 1); } }
  let at = 0;
  for (let right = size - 1; right >= 1; right -= 2) { if (right === 6) right = 5; for (let k = 0; k < size; k++) for (let j = 0; j < 2; j++) { const x = right - j; const y = ((right + 1) & 2) === 0 ? size - 1 - k : k; if (!fixed[y][x] && at < all.length * 8) { grid[y][x] = Boolean((all[at >>> 3] >>> (7 - (at & 7))) & 1); at++; } } }

  const MASKS = [(x, y) => (x + y) % 2, (x, y) => y % 2, (x) => x % 3, (x, y) => (x + y) % 3, (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2, (x, y) => ((x * y) % 2) + ((x * y) % 3), (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2, (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2];
  const flip = (m) => { for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (!fixed[y][x] && MASKS[m](x, y) === 0) grid[y][x] = !grid[y][x]; };
  let best = 0; let least = Infinity;
  for (let m = 0; m < 8; m++) { format(m); flip(m); const p = penalty(grid, size); if (p < least) { least = p; best = m; } flip(m); }
  format(best); flip(best);
  return grid;
}

function penalty(g, size) {
  let p = 0; let dark = 0;
  const line = (get) => { for (let a = 0; a < size; a++) { let run = 0; let last = null; let s = ''; for (let b = 0; b < size; b++) { const c = get(a, b); s += c ? '1' : '0'; if (c === last) { run++; if (run === 5) p += 3; else if (run > 5) p++; } else { last = c; run = 1; } } for (const pat of ['10111010000', '00001011101']) for (let i = s.indexOf(pat); i >= 0; i = s.indexOf(pat, i + 1)) p += 40; } };
  line((y, x) => g[y][x]); line((x, y) => g[y][x]);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { if (g[y][x]) dark++; if (y && x && g[y][x] === g[y - 1][x] && g[y][x] === g[y][x - 1] && g[y][x] === g[y - 1][x - 1]) p += 3; }
  return p + Math.floor(Math.abs(dark * 20 - size * size * 10) / (size * size)) * 10;
}

/** A square SVG with the quiet border scanners need. */
export function qrSvg(text) {
  const g = qrMatrix(text); const n = g.length + 8; const ns = 'http://www.w3.org/2000/svg'; const el = document.createElementNS(ns, 'svg');
  for (const [k, v] of Object.entries({ viewBox: `0 0 ${n} ${n}`, class: 'qr', role: 'img', 'aria-label': 'QR code to scan with WhatsApp', 'shape-rendering': 'crispEdges' })) el.setAttribute(k, v);
  const path = document.createElementNS(ns, 'path'); path.setAttribute('d', g.flatMap((r, y) => r.map((d, x) => (d ? `M${x + 4} ${y + 4}h1v1h-1z` : ''))).join('')); el.append(path);
  return el;
}
