// Charts, drawn with plain elements. Every chart can be read with a mouse, a finger, the keyboard, and as a table.
import { h } from '../lib.js';

const share = (el, prop, n) => { el.style[prop] = `${n}%`; return el; };
/** The next round number above n, for the top of an axis. */
export const roundUp = (n) => { if (n <= 4) return 4; const p = 10 ** Math.floor(Math.log10(n)); return [1, 2, 4, 6, 8, 10].map((x) => x * p).find((x) => x >= n); };
const table = (head, rows) => h('details', { class: 'fold as-table' }, h('summary', {}, 'Show as a table'), h('div', { class: 'scroll-x' }, h('table', {}, h('thead', {}, h('tr', {}, head.map((t) => h('th', { scope: 'col' }, t)))), h('tbody', {}, rows.map((r) => h('tr', {}, r.map((c, i) => (i ? h('td', {}, c) : h('th', { scope: 'row' }, c)))))))));

const part = (hue, n) => { const el = h('span', { 'data-hue': hue }); el.style.flexGrow = n; return el; };

/** Bars lying down, one colour, longest first or in the order given. */
export function bars(rows, { format = String } = {}) {
  const most = Math.max(...rows.map((r) => r.n), 1);
  return h('ul', { class: 'bars' }, rows.map((r) => h('li', {}, h(r.href ? 'a' : 'span', { class: 'bars-row', ...(r.href ? { href: r.href } : {}) }, h('span', { class: 'bars-name' }, r.name), h('span', { class: 'bars-n' }, format(r.n)), h('span', { class: 'bars-track', 'aria-hidden': 'true' }, share(h('span'), 'width', (r.n / most) * 100))))));
}

/** Posts a day, one stacked column a day. `days` runs oldest to newest: { label, long, parts: { key: n } }. */
export function columns(days, series, { small = false } = {}) {
  const total = (d) => series.reduce((n, [k]) => n + (d.parts[k] ?? 0), 0); const top = roundUp(Math.max(...days.map(total)));
  const tip = h('div', { class: 'tip', hidden: true }); const live = h('p', { class: 'sr', role: 'status' });
  const cols = days.map((d) => h('div', { class: 'col' }, share(h('div', { class: 'col-stack' }, series.filter(([k]) => d.parts[k]).map(([k]) => part(k, d.parts[k]))), 'height', (total(d) / top) * 100)));
  const plot = h('div', { class: 'plot', tabIndex: 0, role: 'group', 'aria-label': 'Posts a day. Use the left and right arrow keys to read each day.' }, [top, top / 2, 0].map((n) => h('span', { class: 'grid-line', 'aria-hidden': 'true' }, h('span', {}, n))), h('div', { class: 'cols' }, cols), tip);
  let at = -1;
  const show = (i, say) => {
    if (i === at) return; cols[at]?.classList.remove('on'); at = i; const d = days[i]; tip.hidden = !d; if (!d) return; cols[i].classList.add('on');
    tip.replaceChildren(h('strong', {}, d.long), h('ul', {}, series.map(([k, label]) => h('li', {}, h('span', { class: 'key', 'data-hue': k }), h('span', {}, label), h('b', {}, d.parts[k] ?? 0)))), series.length > 1 && h('p', {}, `${total(d)} in all`));
    const left = cols[i].offsetLeft + cols[i].offsetWidth / 2; const right = left > plot.clientWidth / 2; tip.classList.toggle('to-left', right); tip.style.left = `${left}px`;
    if (say) live.textContent = `${d.long}. ${series.map(([k, label]) => `${label} ${d.parts[k] ?? 0}`).join(', ')}.`;
  };
  const under = (e) => { const box = cols[0].parentElement.getBoundingClientRect(); show(Math.max(0, Math.min(days.length - 1, Math.floor(((e.clientX - box.left) / box.width) * days.length)))); };
  plot.addEventListener('pointermove', under); plot.addEventListener('pointerdown', under); plot.addEventListener('pointerleave', () => show(-1)); plot.addEventListener('blur', () => show(-1));
  plot.addEventListener('keydown', (e) => { const to = { ArrowLeft: at < 0 ? days.length - 1 : at - 1, ArrowRight: at < 0 ? 0 : at + 1, Home: 0, End: days.length - 1 }[e.key]; if (to === undefined) return; e.preventDefault(); show(Math.max(0, Math.min(days.length - 1, to)), true); });
  return h('div', { class: `columns${small ? ' small' : ''}` }, series.length > 1 && h('ul', { class: 'legend' }, series.map(([k, label]) => h('li', {}, h('span', { class: 'key', 'data-hue': k, 'aria-hidden': 'true' }), label))), plot,
    h('div', { class: 'col-days', 'aria-hidden': 'true' }, days.map((d, i) => h('span', {}, (days.length - 1 - i) % 7 === 0 ? d.label : ''))), live,
    table(['Day', ...series.map(([, l]) => l), ...(series.length > 1 ? ['All'] : [])], [...days].reverse().filter(total).map((d) => [d.long, ...series.map(([k]) => d.parts[k] ?? 0), ...(series.length > 1 ? [total(d)] : [])])));
}

/** Lowest to highest with the middle marked, one row each: { name, sub, lo, mid, hi }. */
export function ranges(rows, format) {
  const from = Math.min(...rows.map((r) => r.lo)); const to = Math.max(...rows.map((r) => r.hi)); const pad = (to - from) * 0.05 || to * 0.1; const lo = Math.max(0, from - pad); const hi = to + pad;
  const at = (n) => ((n - lo) / (hi - lo)) * 100;
  return h('div', {}, h('ul', { class: 'legend' }, h('li', {}, h('span', { class: 'key', 'aria-hidden': 'true' }), 'Middle price'), h('li', {}, 'The band runs from the lowest to the highest')),
    h('ul', { class: 'ranges' }, rows.map((r) => h('li', { class: 'range-row' }, h('span', {}, r.name, h('small', { class: 'hint' }, r.sub)),
      h('span', { class: 'range-line', 'aria-hidden': 'true', title: `${format(r.lo)} to ${format(r.hi)}, middle ${format(r.mid)}` }, r.hi > r.lo && share(share(h('span', { class: 'span' }), 'left', at(r.lo)), 'width', at(r.hi) - at(r.lo)), share(h('span', { class: 'mid' }), 'left', at(r.mid))),
      h('span', { class: 'n' }, format(r.mid), r.hi > r.lo && h('small', {}, `${format(r.lo)} to ${format(r.hi)}`)))),
    h('li', { class: 'range-row range-axis', 'aria-hidden': 'true' }, h('span'), h('span', { class: 'range-line' }, h('span', {}, format(from)), h('span', {}, format(to))), h('span'))),
    table(['Society', 'Posts', 'Lowest', 'Middle', 'Highest'], rows.map((r) => [r.name, r.n, format(r.lo), format(r.mid), format(r.hi)])));
}

/** Two counts side by side for each name. */
export function duo(rows, [a, b]) {
  const most = Math.max(1, ...rows.flatMap((r) => [r.a, r.b]));
  const line = (hue, n) => h('span', { 'data-hue': hue }, share(h('i', { 'aria-hidden': 'true' }), 'width', (n / most) * 85), n);
  return h('div', {}, h('ul', { class: 'legend' }, [a, b].map(([hue, label]) => h('li', {}, h('span', { class: 'key', 'data-hue': hue, 'aria-hidden': 'true' }), label))),
    h('ul', { class: 'duo' }, rows.map((r) => h('li', {}, h('span', {}, r.name), h('span', { class: 'duo-bars', role: 'img', 'aria-label': `${a[1]} ${r.a}, ${b[1]} ${r.b}` }, line(a[0], r.a), line(b[0], r.b))))),
    table(['Society', a[1], b[1]], rows.map((r) => [r.name, r.a, r.b])));
}
