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
export const action = (fn) => async (event) => {
  const button = event.currentTarget;
  button.disabled = true;
  try { await fn(); } catch (e) { toast(e.message); } finally { button.disabled = false; }
};

/** Formular mit Fehlerzeile; fn erhält die Feldwerte. */
export function form(props, fn, ...children) {
  const error = h('p', { className: 'error', role: 'alert' });
  return h('form', { ...props, onsubmit: async (event) => {
    event.preventDefault();
    const button = event.submitter;
    if (button) button.disabled = true;
    error.textContent = '';
    try { await fn(Object.fromEntries(new FormData(event.target)), event.submitter?.value); } catch (e) { error.textContent = e.message; } finally { if (button) button.disabled = false; }
  } }, ...children.map((c) => (c === 'error' ? error : c)));
}

/** Rückfrage im eigenen Dialog; liefert true, wenn bestätigt wurde. */
export function ask(text, yes = 'Ja') {
  return new Promise((resolve) => {
    const dialog = h('dialog', { onclose: () => { resolve(dialog.returnValue === 'yes'); dialog.remove(); } },
      h('p', null, text), h('form', { method: 'dialog', className: 'row' }, h('button', { value: 'no', className: 'plain' }, 'Abbrechen'), h('button', { value: 'yes' }, yes)));
    document.body.append(dialog);
    dialog.showModal();
  });
}
