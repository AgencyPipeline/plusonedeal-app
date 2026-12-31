// The street on the overview: one building per category, one lit window per listing. By day in the light theme, by night in the dark one.
import { api, h } from '../lib.js';
import { drawing, icon } from '../icons.js';

/** Saves the theme with the account. The screen has already changed, so a lost connection only means other devices keep the old one. */
export function saveTheme() { window.theme.picked = false; api('/theme', { method: 'PUT', body: { theme: window.theme.choice } }).catch(() => {}); }
export function chooseTheme(choice, { save = true } = {}) { window.theme.set(choice); if (save) saveTheme(); else window.theme.picked = true; }

/** The sun by day, the moon by night. Pressing it switches between them. */
export function orb(save = true) {
  const el = h('button', { type: 'button', class: 'orb', onclick: () => chooseTheme(window.theme.dark ? 'light' : 'dark', { save }) });
  const draw = () => { if (!el.isConnected && el.childNodes.length) { window.removeEventListener('theme', draw); return; } const to = window.theme.dark ? 'light' : 'dark'; el.setAttribute('aria-label', `Switch to ${to}`); el.title = `Switch to ${to}`; el.replaceChildren(drawing(window.theme.dark ? 'moon' : 'sun')); };
  window.addEventListener('theme', draw); draw();
  return el;
}

/** Light, dark, or like the device. */
export function themePicker() {
  const buttons = [['light', 'Light', 'sun'], ['dark', 'Dark', 'moon'], ['system', 'Like my device', 'auto']].map(([v, label, i]) => h('button', { type: 'button', 'data-v': v, 'aria-label': label, title: label, onclick: () => chooseTheme(v) }, icon(i), h('span', {}, v === 'system' ? 'Auto' : label)));
  const el = h('div', { class: 'themes', role: 'group', 'aria-label': 'Theme' }, buttons);
  const draw = () => { for (const b of buttons) b.setAttribute('aria-pressed', String(b.dataset.v === window.theme.choice)); };
  el.addEventListener('click', draw); window.addEventListener('theme', () => { if (el.isConnected) draw(); }); draw();
  return el;
}

const ACROSS = 6; const TALLEST = 7 * ACROSS;
/** How many listings one window stands for, so the tallest building still fits. The same for all, so heights can be compared. */
export const perWindow = (totals) => Math.max(1, Math.ceil(Math.max(0, ...totals) / TALLEST));

/** @param {{ key: string, roof: string, windows: string[], sign: Node[] | Node }} t windows: 'new' | 'busy' | 'closed' | 'shut' */
export function tower({ key, roof, windows, sign, href }) {
  const floors = Math.max(4, Math.ceil(windows.length / ACROSS));
  const panes = Array.from({ length: floors * ACROSS }, (_, i) => { // filled from the ground floor up
    const at = (floors - 1 - Math.floor(i / ACROSS)) * ACROSS + (i % ACROSS); const el = h('span', { class: `pane pane-${windows[at] ?? 'none'}` }); el.style.setProperty('--i', at); return el;
  });
  return h('li', { class: 'tower', 'data-hue': key }, h('span', { class: 'roof', 'aria-hidden': 'true' }, drawing(roof)), h('span', { class: 'panes', 'aria-hidden': 'true' }, panes), h(href ? 'a' : 'span', { class: 'sign', ...(href ? { href } : {}) }, sign));
}

export function street({ towers, head, save = true }) {
  return h('div', { class: 'street' }, h('div', { class: 'far', 'aria-hidden': 'true' }), head, orb(save), h('ul', { class: 'towers' }, towers.map(tower)));
}
