// Profilbilder: Buchstabe, Symbol oder eigenes Bild. Andere sehen ein eigenes Bild erst nach der Freigabe.
import * as backend from './backend.js';
import { action, ask, h, icon, toast } from './lib.js';

const { rpc } = backend;
const SYMBOLS = { lion: ['🦁', 'Löwe'], sheep: ['🐑', 'Schaf'], dove: ['🕊️', 'Taube'], fish: ['🐟', 'Fisch'], eagle: ['🦅', 'Adler'], camel: ['🐪', 'Kamel'], whale: ['🐳', 'Wal'], bee: ['🐝', 'Biene'],
  crown: ['👑', 'Krone'], anchor: ['⚓', 'Anker'], boat: ['⛵', 'Boot'], star: ['⭐', 'Stern'], rainbow: ['🌈', 'Regenbogen'], mountain: ['⛰️', 'Berg'], grapes: ['🍇', 'Trauben'], wheat: ['🌾', 'Ähre'], leaf: ['🌿', 'Zweig'] };
const COLORS = ['Hellblau', 'Gelb', 'Orange', 'Grün', 'Lila', 'Blau', 'Rosa', 'Petrol'];
const SIZE = 560, SMALL = 128; // Kantenlänge groß (nur für Freunde) und klein (für alle)

let me = null; // { id, face } des angemeldeten Spielers; face bleibt null, solange die Datenbank keine Profilbilder kennt
const known = new Map(); // Spieler → { face, at }
const waiting = new Map(); // Spieler → Kreise, die noch auf ihr Bild warten
let timer;

/** Eigenes Bild holen; vor der ersten Seite, damit der Kreis nicht umspringt. */
export async function loadFace(user) {
  if (!user) { me = null; known.clear(); return; }
  if (me?.id === user.id) return;
  me = { id: user.id, face: null };
  try { me.face = await rpc('get_my_face'); } catch { /* ohne Bild geht es auch */ }
}

function paint(el, letter, face) {
  const write = (text, kind = '') => { el.textContent = text; el.className = `${el.className.replace(/ (pic|sign|bg-\d)\b/g, '')}${kind}`; };
  const image = face?.next ?? face?.image;
  if (/^data:image\/jpeg;base64,/.test(image ?? '')) {
    write('', ' pic');
    const img = h('img', { alt: '', draggable: false });
    img.onerror = () => write(letter);
    img.src = image;
    el.append(img);
  } else if (SYMBOLS[face?.symbol]) write(SYMBOLS[face.symbol][0], ` sign bg-${Number(face.color) || 0}`);
  else write(letter);
  return el;
}
async function fetchFaces() {
  const now = new Map(waiting);
  waiting.clear();
  let faces;
  try { faces = await rpc('get_faces', { p_ids: [...now.keys()] }); } catch { faces = null; }
  for (const [id, list] of now) {
    // Nach einem Fehler in einer Minute noch einmal
    if (!faces) { known.set(id, { face: known.get(id)?.face ?? null, at: Date.now() - 9 * 60000 }); continue; }
    known.set(id, { face: faces[id] ?? null, at: Date.now() });
    for (const [el, letter] of list) paint(el, letter, faces[id]);
  }
}
/** Kreis eines Spielers. Fremde Bilder werden gesammelt nachgeladen und 10 Minuten behalten. */
export function avatar(name, other, id, tag = 'span', props = { 'aria-hidden': 'true' }) {
  const letter = [...name][0].toUpperCase();
  const el = h(tag, { className: `avatar${tag === 'a' ? ' to-profile' : ''}${other ? ' other' : ''}`, ...props });
  if (id && id === me?.id) return paint(el, letter, me.face);
  const have = known.get(id);
  if (id && !(have && Date.now() - have.at < 10 * 60000)) {
    waiting.set(id, [...(waiting.get(id) ?? []), [el, letter]]);
    clearTimeout(timer);
    timer = setTimeout(fetchFaces, 0);
  }
  return paint(el, letter, have?.face);
}
/** Kreis eines Freundes: Hat er ein eigenes Bild, zeigt ein Tippen es groß. Andere bekommen es auch von der Datenbank nur klein. */
export function friendAvatar(x) {
  const el = avatar(x.name, true, x.id, 'button', { type: 'button', 'aria-label': `Bild von ${x.name} groß ansehen` });
  el.classList.add('zoom');
  el.onclick = action(async () => {
    if (!el.querySelector('img')) return;
    const image = await rpc('get_big_face', { p_id: x.id });
    if (!image) return;
    const dialog = h('dialog', { className: 'photo', 'aria-label': `Bild von ${x.name}`, onclick: () => dialog.close(), onclose: () => dialog.remove() }, paint(h('span', { className: 'avatar' }), [...x.name][0].toUpperCase(), { image }), h('b', null, x.name), h('button', { className: 'plain' }, 'Schließen'));
    document.body.append(dialog);
    dialog.showModal();
  });
  return el;
}

/** Kopf der Profilseite: Kreis mit Stift, daneben der Name. */
export const faceHead = (user) => (me?.face
  ? h('div', { className: 'who' }, h('a', { className: 'change', href: '#/profilbild', 'aria-label': 'Profilbild ändern' }, avatar(user.name, false, user.id), h('span', { className: 'dot', 'aria-hidden': 'true' }, icon('edit'))), h('h1', null, user.name))
  : h('h1', null, user.name));

// ---------- Auswählen ----------
const fileToImage = (file) => new Promise((resolve, reject) => {
  const fail = () => reject(new Error('Dieses Bild lässt sich nicht öffnen. Bitte nimm ein anderes.'));
  const reader = new FileReader();
  reader.onerror = fail;
  reader.onload = () => { const img = new Image(); img.onload = () => (img.naturalWidth ? resolve(img) : fail()); img.onerror = fail; img.src = reader.result; };
  reader.readAsDataURL(file);
});
/** Ausschnitt wählen: Bild mit dem Finger schieben, mit dem Regler vergrößern. Heraus kommt ein kleines, neu gezeichnetes JPEG ohne Ort und andere Angaben aus dem Foto. */
function cropper(img, send, cancel) {
  const canvas = h('canvas', { width: SIZE, height: SIZE, role: 'img', 'aria-label': 'Ausschnitt deines Bildes', tabIndex: 0 });
  const ctx = canvas.getContext('2d');
  const side = Math.min(img.naturalWidth, img.naturalHeight);
  let zoom = 1, x = img.naturalWidth / 2, y = img.naturalHeight / 2;
  const draw = (to = ctx, size = SIZE) => {
    const s = side / zoom;
    x = Math.min(Math.max(x, s / 2), img.naturalWidth - s / 2);
    y = Math.min(Math.max(y, s / 2), img.naturalHeight - s / 2);
    to.fillStyle = '#fff';
    to.fillRect(0, 0, size, size);
    to.imageSmoothingQuality = 'high';
    to.drawImage(img, x - s / 2, y - s / 2, s, s, 0, 0, size, size);
  };
  const move = (dx, dy) => { const f = side / zoom / canvas.clientWidth; x -= dx * f; y -= dy * f; draw(); };
  let last = null;
  canvas.onpointerdown = (e) => { last = [e.clientX, e.clientY]; canvas.setPointerCapture(e.pointerId); };
  canvas.onpointermove = (e) => { if (last) { move(e.clientX - last[0], e.clientY - last[1]); last = [e.clientX, e.clientY]; } };
  canvas.onpointerup = canvas.onpointercancel = () => { last = null; };
  canvas.onkeydown = (e) => { const d = { ArrowLeft: [12, 0], ArrowRight: [-12, 0], ArrowUp: [0, 12], ArrowDown: [0, -12] }[e.key]; if (d) { e.preventDefault(); move(...d); } };
  draw();
  const result = (size) => {
    const copy = h('canvas', { width: size, height: size });
    draw(copy.getContext('2d'), size);
    // Viele Bildpunkte, kräftig gepackt: scharf und trotzdem klein. Sehr unruhige Bilder noch etwas stärker, höchstens rund 60 KB.
    let quality = .7, data;
    do data = copy.toDataURL('image/jpeg', quality); while (data.length > 80000 && (quality -= .1) > .35);
    return data;
  };
  return h('div', { className: 'crop' }, canvas, h('p', { className: 'small muted' }, 'Schieb das Bild an die richtige Stelle.'),
    h('label', null, 'Größe', h('input', { type: 'range', min: 1, max: 4, step: .05, value: 1, oninput: (e) => { zoom = Number(e.target.value); draw(); } })),
    h('div', { className: 'pair' }, h('button', { className: 'go', onclick: action(() => send(result(SMALL), result(SIZE))) }, 'Verwenden'), h('button', { className: 'plain', onclick: cancel }, 'Abbrechen')));
}

export async function faceView(user, render) {
  if (!me?.face) { me = null; await loadFace(user); }
  if (!me.face) throw new Error('Profilbilder gibt es hier noch nicht. Bitte versuche es später noch einmal.');
  const admin = user.role === 'admin';
  const own = () => me.face.next ?? me.face.image;
  let symbol = own() ? null : me.face.symbol ?? '', color = me.face.color ?? 0; // null: eigenes Bild, '': Buchstabe
  const preview = avatar(user.name, false, user.id);
  const letter = [...user.name][0].toUpperCase();
  const save = h('button', { className: 'wide go', onclick: action(async () => {
    if (own() && !await ask('Dein eigenes Bild wird dabei gelöscht.', 'Weiter')) return;
    me.face = await rpc('set_face', { p_symbol: symbol || null, p_color: color });
    toast('Gespeichert.');
    await render();
  }) }, 'Speichern');
  const colors = h('div', { className: 'colors', role: 'group', 'aria-label': 'Farbe' }, COLORS.map((name, i) => h('label', null, h('input', { type: 'radio', name: 'color', value: i, checked: i === color, 'aria-label': name, onchange: () => { color = i; draw(); } }), h('span', { className: `bg-${i}` }))));
  const draw = () => {
    paint(preview, letter, symbol === null ? { image: me.face.big } : { symbol, color });
    colors.hidden = !symbol;
    save.disabled = symbol === null || (!own() && symbol === (me.face.symbol ?? '') && (!symbol || color === me.face.color));
  };
  const pick = (value, text, name) => h('label', null, h('input', { type: 'radio', name: 'symbol', checked: value === symbol, 'aria-label': name, onchange: () => { symbol = value; draw(); } }), h('span', null, text));
  const box = h('div');
  const upload = h('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp', onchange: async () => {
    const file = upload.files[0];
    upload.value = '';
    if (!file) return;
    try {
      const img = await fileToImage(file);
      box.replaceChildren(cropper(img, async (image, big) => {
        me.face = await rpc('upload_face', { p_image: image, p_big: big });
        toast(admin ? 'Gespeichert.' : 'Danke! Dein Bild wird jetzt geprüft.');
        await render();
      }, start));
    } catch (e) { toast(e.message); }
  } });
  const start = () => box.replaceChildren(...[
    h('p', { className: 'small muted' }, 'Bist du unter 16? Dann nimm bitte kein Foto von dir, sondern ein Symbol oder ein anderes Bild. Verwende nur Bilder, die du benutzen darfst.'),
    h('label', { className: 'btn wide outline file' }, upload, own() ? 'Anderes Bild auswählen' : 'Bild auswählen'),
    !admin && h('p', { className: 'small muted' }, 'Andere sehen es erst, wenn es geprüft ist: deine Freunde auch groß, alle anderen nur klein.'),
    own() && h('p', { className: 'center' }, h('button', { className: 'link', onclick: action(async () => {
      if (!await ask('Dein eigenes Bild löschen?', 'Löschen')) return;
      me.face = await rpc('set_face', { p_symbol: null, p_color: 0 });
      toast('Dein Bild ist gelöscht.');
      await render();
    }) }, 'Eigenes Bild löschen'))].filter(Boolean));
  start();
  draw();
  const note = me.face.next ? 'Dein Bild wird gerade geprüft. Bis dahin siehst nur du es.' : me.face.refused ? 'Dein letztes Bild wurde nicht freigegeben. Bitte nimm ein anderes.' : '';
  return [h('h1', null, 'Profilbild'), h('div', { className: 'face-big' }, preview), note && h('p', { className: 'notice' }, note),
    h('div', { className: 'card face-card' }, h('h2', null, 'Symbol'), h('div', { className: 'symbols', role: 'group', 'aria-label': 'Symbol' }, pick('', letter, `Buchstabe ${letter}`), Object.entries(SYMBOLS).map(([key, [sign, name]]) => pick(key, sign, name))), colors, save),
    h('div', { className: 'card face-card' }, h('h2', null, 'Eigenes Bild'), box)];
}

// ---------- Freigeben (nur Admin) ----------
export async function faceReview(refresh, fold) {
  let list;
  try { list = await rpc('get_face_review'); } catch { return null; }
  const act = (x, name, text) => action(async () => {
    if (name === 'remove' && !await ask(`Das Bild von ${x.name} entfernen?`, 'Entfernen')) return;
    await rpc('review_face', { p_id: x.id, p_action: name, p_token: x.token });
    known.delete(x.id);
    toast(text);
    await refresh();
  });
  const picture = (x, image = x.image) => paint(h('span', { className: 'avatar', 'aria-hidden': 'true' }), [...x.name][0].toUpperCase(), { image });
  return [
    list.waiting.length > 0 && [h('h2', null, 'Neue Profilbilder'), list.waiting.map((x) => h('article', { className: 'card face-check' }, picture(x, x.big), h('span', { className: 'who' }, picture(x), h('b', null, x.name)),
      h('div', { className: 'pair' }, h('button', { className: 'go', onclick: act(x, 'approve', 'Bild ist freigegeben.') }, 'Freigeben'), h('button', { className: 'plain', onclick: act(x, 'reject', 'Bild ist abgelehnt.') }, 'Ablehnen'))))],
    list.shown.length > 0 && fold('bilder', 'Freigegebene Profilbilder', String(list.shown.length), list.shown.map((x) => h('div', { className: 'row face-row' }, h('span', null, picture(x), x.name), h('button', { className: 'link', onclick: act(x, 'remove', 'Bild ist entfernt.') }, 'Entfernen')))),
  ];
}
