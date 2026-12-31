// One line-icon set, 24px grid, 1.6 stroke. Drawn inline so nothing is fetched from elsewhere.
const NS = 'http://www.w3.org/2000/svg';
const PATHS = {
  board: 'M4 4h4.5v16H4zM10.2 4h4.5v10h-4.5zM16.4 4H20v7h-3.6z', list: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01',
  star: 'm12 3.6 2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z', check: 'M9 11.5l2.5 2.5L20 5.5M20 12v6a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h9',
  bell: 'M6 9a6 6 0 0 1 12 0c0 6 2.5 7.5 2.5 7.5h-17S6 15 6 9M10 20.2a2.2 2.2 0 0 0 4 0', target: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M12 16.5a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9M12 12h.01',
  groups: 'M9 11.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7M2.5 20c0-3.3 2.9-5.5 6.5-5.5s6.5 2.2 6.5 5.5M16 4.8a3.5 3.5 0 0 1 0 6.4M18 14.9c2.2.8 3.5 2.6 3.5 5.1',
  aside: 'M4 5h16v4H4zM5.5 9v10h13V9M10 13h4', trash: 'M4 7h16M9 7V4h6v3M6.5 7l1 13h9l1-13M10 11v5M14 11v5', person: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8M4.5 20.5c0-3.6 3.3-6 7.5-6s7.5 2.4 7.5 6',
  home: 'M4 11.5 12 5l8 6.5V20h-5.5v-5h-5v5H4z', wanted: 'M4 5h16v11H9.5L5.5 20v-4H4zM8 9h8M8 12.5h5', yield: 'M4 19.5h16M6 15.5l4-4 3 3 5.5-6.5M14.5 8H18.5v4', calc: 'M6 3.5h12v17H6zM9 7h6M9 11h.01M12 11h.01M15 11h.01M9 14h.01M12 14h.01M15 14h.01M9 17h.01M12 17h.01M15 17h.01', plus: 'M12 5v14M5 12h14',
  sun: 'M12 16.5a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9M12 2.8v2M12 19.2v2M2.8 12h2M19.2 12h2M5.5 5.5l1.4 1.4M17.1 17.1l1.4 1.4M18.5 5.5l-1.4 1.4M6.9 17.1l-1.4 1.4', moon: 'M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5', auto: 'M4 5h16v11H4zM9 20h6M12 16v4',
  pair: 'M9 14.5l6-5M10.5 7.5l2-2a4 4 0 0 1 6 6l-2 2M13.5 16.5l-2 2a4 4 0 0 1-6-6l2-2', sync: 'M19.5 12a7.5 7.5 0 0 1-13.4 4.6M4.5 12a7.5 7.5 0 0 1 13.4-4.6M18.2 3.6v4h-4M5.8 20.4v-4h4', upload: 'M12 15.5V4M7.5 8.5 12 4l4.5 4.5M4.5 20h15',
  track: 'M4 6.5h9M4 12h5M4 17.5h7M17.5 4v9.5M17.5 13.5a3 3 0 1 0 0 6 3 3 0 0 0 0-6M17.5 4l3 2.5', repeat: 'M4.5 11V9.5a3 3 0 0 1 3-3h11M15.5 3.5l3 3-3 3M19.5 13v1.5a3 3 0 0 1-3 3h-11M8.5 20.5l-3-3 3-3',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M12 7.5V12l3 2',
  phone: 'M7.5 3h9A1.5 1.5 0 0 1 18 4.5v15a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 6 19.5v-15A1.5 1.5 0 0 1 7.5 3M10.5 18h3', more: 'M4 7h16M4 12h16M4 17h16', search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14M20.5 20.5 16 16', filter: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 9.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5M9 19.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5',
  download: 'M12 4v11M7.5 11 12 15.5 16.5 11M4.5 20h15', close: 'M6 6l12 12M18 6 6 18', back: 'M14.5 5.5 8 12l6.5 6.5', logout: 'M10 4H5v16h5M15 8l4 4-4 4M19 12H9.5',
};
function svg(size, ...shapes) {
  const el = document.createElementNS(NS, 'svg');
  for (const [k, v] of Object.entries({ viewBox: `0 0 ${size} ${size}`, class: 'icon', 'aria-hidden': 'true', focusable: 'false' })) el.setAttribute(k, v);
  for (const [tag, attrs] of shapes) { const s = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) s.setAttribute(k, v); el.append(s); }
  return el;
}
export const icon = (name) => svg(24, ['path', { d: PATHS[name] }]);
export const mark = () => { const el = svg(32, ['rect', { width: 32, height: 32, rx: 6, class: 'mark-tile' }], ['path', { d: 'M7 24V13l9-6 9 6v11h-6v-7h-6v7z', class: 'mark-house' }]); el.setAttribute('class', 'mark'); return el; };

/** Small filled drawings: the sun and moon, and what stands on each roof. Their colours come from the styles. */
const DRAWN = {
  sun: [48, 48, ['circle', { cx: 24, cy: 24, r: 20 }]], moon: [48, 48, ['path', { d: 'M42 29A20 20 0 1 1 19 6a16 16 0 0 0 23 23' }]],
  tank: [96, 28, ['path', { d: 'M12 28V12h2V9h20v3h2v16h-3v-5H15v5zM60 28V16h24v12z' }]],
  dish: [96, 28, ['path', { d: 'M66 28V17c-6 0-11-5-11-11l9 7 4-4 2 2-4 4 7 8c-2 1-3 1-5 1v4zM14 28V18h22v10z' }]],
  gable: [96, 28, ['path', { d: 'M0 28 48 4l48 24z' }]],
  garden: [96, 28, ['path', { d: 'M10 28v-4a7 7 0 1 1 4 0v4zM30 28v-6h26v6zM66 28v-7a8 8 0 1 1 4 0v7zM82 28v-3a5 5 0 1 1 3 0v3z' }]],
};
export function drawing(name) {
  const [w, hgt, ...shapes] = DRAWN[name]; const el = svg(w, ...shapes);
  el.setAttribute('viewBox', `0 0 ${w} ${hgt}`); el.setAttribute('class', `drawn drawn-${name}`);
  return el;
}

/** The stage of a deal as a dial that fills up: empty for New, three quarters for a booked visit, ticked when closed. */
const DIAL = { Shortlisted: 'M8 8V3.6A4.4 4.4 0 0 1 12.4 8z', Contacted: 'M8 3.6a4.4 4.4 0 0 1 0 8.8z', 'Visit Scheduled': 'M8 8V3.6A4.4 4.4 0 1 1 3.6 8z', Closed: 'm4.9 8.2 2.1 2.1 4.1-4.4', Rejected: 'm5.6 5.6 4.8 4.8M10.4 5.6l-4.8 4.8' };
export function stageIcon(status) {
  const el = svg(16, ['circle', { cx: 8, cy: 8, r: 6.6, class: 'dial-ring' }], ...(DIAL[status] ? [['path', { d: DIAL[status], class: 'dial-fill' }]] : []));
  el.setAttribute('class', `dial dial-${status.toLowerCase().replace(' ', '-')}`);
  return el;
}
