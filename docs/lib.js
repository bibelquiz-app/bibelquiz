/** Baut DOM-Elemente. Text wird immer als Text eingesetzt, nie als HTML. */
export function h(tag, props, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'cat') el.dataset.cat = v;
    else if (k in el && k !== 'list') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...children.flat(Infinity).filter((c) => c != null && c !== false));
  return el;
}

let toastTimer;
export function toast(text) {
  const el = document.getElementById('toast');
  el.textContent = text;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.textContent = ''; }, 4000);
}

/** Klick-Aktion: sperrt den Knopf, solange sie läuft, und zeigt Fehler an. */
export const faults = {}; // zaehlen.js hört hier mit, damit Programmfehler nicht nur als kurzer Hinweis erscheinen
export const action = (fn) => async (event) => {
  const button = event.currentTarget;
  button.disabled = true;
  try { await fn(); } catch (e) { faults.seen?.(e); toast(e.message); } finally { button.disabled = false; }
};

/** Formular mit Fehlerzeile; fn erhält die Feldwerte. */
export function form(props, fn, ...children) {
  const error = h('p', { className: 'error', role: 'alert' });
  return h('form', { ...props, onsubmit: async (event) => {
    event.preventDefault();
    const button = event.submitter;
    if (button) button.disabled = true;
    error.textContent = '';
    try { await fn(Object.fromEntries(new FormData(event.target)), event.submitter?.value); } catch (e) { faults.seen?.(e); error.textContent = e.message; } finally { if (button) button.disabled = false; }
  } }, ...children.map((c) => (c === 'error' ? error : c)));
}

/** Rückfrage im eigenen Dialog; liefert true, wenn bestätigt wurde. */
export function ask(text, yes = 'Ja', no = 'Abbrechen') {
  return new Promise((resolve) => {
    const dialog = h('dialog', { onclose: () => { resolve(dialog.returnValue === 'yes'); dialog.remove(); } },
      h('p', null, text), h('form', { method: 'dialog', className: 'row' }, h('button', { value: 'no', className: 'plain' }, no), h('button', { value: 'yes' }, yes)));
    document.body.append(dialog);
    dialog.showModal();
  });
}

const ICONS = {
  out: 'M10 5H5.500v13.500H19V14M13.500 4.500h6v6M19 5l-8.500 8.500',
  redo: 'M19 12a7 7 0 1 1-2.200-5.100M19 3.500v4.500h-4.500',
  edit: 'M4.500 19.500l1-4.500L16 4.500l3.500 3.500L9 18.500zM13.500 7l3.500 3.500',
  cross: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M9 9l6 6M15 9l-6 6',
  mix: 'M4 7h3.500c4 0 5 10 9 10H20M17 14l3 3-3 3M4 17h3.500c1.300 0 2.200-1 3-2.300M13.500 9.300c.8-1.300 1.700-2.300 3-2.300H20M17 4l3 3-3 3',
  tick: 'M5 12.500l4.500 4.500L19 7.500',
  bell: 'M12 4a5.500 5.500 0 0 0-5.500 5.500c0 5-2 6.500-2 6.500h15s-2-1.500-2-6.500A5.500 5.500 0 0 0 12 4M10 19a2.200 2.200 0 0 0 4 0',
  share: 'M12 15V3.500M8 7l4-3.500L16 7M8 10.500H5.500v10h13v-10H16',
  add: 'M6.500 3.500h11a3 3 0 0 1 3 3v11a3 3 0 0 1-3 3h-11a3 3 0 0 1-3-3v-11a3 3 0 0 1 3-3M12 8v8M8 12h8',
  dots: 'M12 4.3a.7.7 0 1 0 0 1.4.7.7 0 0 0 0-1.4M12 11.3a.7.7 0 1 0 0 1.4.7.7 0 0 0 0-1.4M12 18.3a.7.7 0 1 0 0 1.4.7.7 0 0 0 0-1.4',
  book: 'M12 6.500C10 5 7 4.500 3.500 4.500v13.500c3.500 0 6.500.500 8.500 2 2-1.500 5-2 8.500-2V4.500C17 4.500 14 5 12 6.500M12 6.500V20',
  back: 'M15 5l-7 7 7 7',
  next: 'M9 5l7 7-7 7',
  down: 'M5 9l7 7 7-7',
  close: 'M6 6l12 12M18 6L6 18',
  play: 'M8 5.5v13l10.5-6.5z',
  friends: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7M2.5 20c.4-3.6 3-5.5 6.5-5.500s6.1 1.9 6.5 5.500M16 4.300a3.5 3.5 0 0 1 0 6.400M18 14.900c2 .7 3.2 2.4 3.5 5.1',
  question: 'M4.5 5.500h15a1.5 1.5 0 0 1 1.5 1.500v9a1.5 1.5 0 0 1-1.5 1.500H12L7.5 21v-3.500h-3A1.5 1.5 0 0 1 3 16V7a1.5 1.5 0 0 1 1.5-1.500M12 8.500v6M9 11.500h6',
  sun: 'M12 7.800a4.200 4.200 0 1 0 0 8.400 4.200 4.200 0 0 0 0-8.400M12 2.500v2M12 19.500v2M2.500 12h2M19.500 12h2M5.300 5.300l1.400 1.400M17.300 17.300l1.400 1.400M5.300 18.700l1.400-1.400M17.300 6.700l1.400-1.400',
  steps: 'M3 20h4.500v-5H12v-5h4.500V5H21',
  medal: 'M8 4h8v5a4 4 0 0 1-8 0zM8 5.500H4.500c0 3 1.200 4.600 3.900 4.900M16 5.500h3.500c0 3-1.200 4.600-3.900 4.900M12 13v7M8.500 20h7',
  chart: 'M5 20v-7M12 20V4M19 20v-10',
  check: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M8 12.300l2.8 2.700L16 9.5',
  bookmark: 'M7 3.500h10a1.500 1.500 0 0 1 1.500 1.500v15.500L12 16l-6.500 4.500V5A1.500 1.500 0 0 1 7 3.500z',
  heart: 'M12 20.500S3.500 15.500 3.500 9.300A4.600 4.600 0 0 1 12 6.900a4.600 4.600 0 0 1 8.500 2.400c0 6.200-8.500 11.200-8.500 11.200z',
  sound: 'M4 9.500v5h3.500L12 18.500v-13L7.500 9.500zM15.500 9a4.200 4.200 0 0 1 0 6M18.200 6.300a8 8 0 0 1 0 11.400',
  invite: 'M10 11a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7M3.500 20c.4-3.600 3-5.500 6.500-5.500s6.100 1.900 6.500 5.500M18.500 7.500v6M15.500 10.500h6',
  person: 'M12 11.500a4 4 0 1 0 0-8 4 4 0 0 0 0 8M4.5 20.500c.5-4 3.5-6 7.5-6s7 2 7.5 6',
};
export function icon(name) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  for (const [k, v] of Object.entries({ viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' })) svg.setAttribute(k, v);
  const path = document.createElementNS(ns, 'path');
  path.setAttribute('d', ICONS[name]);
  svg.append(path);
  return svg;
}
