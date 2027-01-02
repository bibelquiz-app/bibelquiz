// Hintergrund der App, im Profil wählbar: schlicht oder biblische Wörter in vielen Sprachen, die zeilenweise ganz langsam gegeneinander gleiten.
import { h } from './lib.js';

const WORDS = [
  'Gnade שלום faith ἀγάπη Hoffnung esperanza חסד благодать amani lumière אמת', 'χάρις Friede light אור foi אמונה любовь Wahrheit gracia πίστις نعمة Segen',
  'Liebe grace תורה ἐλπίς вера paz Freude neema חיים truth εἰρήνη', 'λόγος Glaube אהבה hope vérité سلام Leben ζωή надежда ברכה amor',
  'Licht רוח peace φῶς imani Barmherzigkeit ישועה love мир χαρά grâce', 'ἀλήθεια joy Treue שמחה verdad محبة paix Vergebung σωτηρία life צדק',
  'Wort צדקה blessing πνεῦμα свет Geduld upendo אמן vida mercy δόξα', 'Weisheit חכמה δικαιοσύνη espérance word نور Demut радость כבוד fe Lob',
].map((line) => line.split(' '));

const ROW = 30, TILT = 17 * Math.PI / 180; // Zeilenhöhe und Neigung wie in style.css

/** Füllt den Bildschirm mit geneigten Zeilen. Jede steht doppelt hintereinander, damit die Bewegung ohne Sprung von vorn beginnt. */
function words(layer) {
  const w = Math.max(screen.width, innerWidth), t = Math.max(screen.height, innerHeight);
  // So groß muss die geneigte Fläche sein, damit keine Ecke frei bleibt.
  const width = Math.ceil(w * Math.cos(TILT) + t * Math.sin(TILT)), rows = Math.ceil((w * Math.sin(TILT) + t * Math.cos(TILT)) / ROW) + 1;
  const sheet = h('div', null, Array.from({ length: rows }, (_, i) => {
    const line = WORDS[i % WORDS.length], from = (i * 5) % line.length;
    const words = [...line.slice(from), ...line.slice(0, from)];
    const half = () => h('span', null, Array.from({ length: Math.ceil(width / 640) }, () => words.map((x) => h('bdi', null, x))));
    const row = h('p', null, half(), half());
    row.style.animationDuration = `${190 + (i * 37) % 70}s`;
    row.style.animationDelay = `${-(i * 53) % 190}s`;
    return row;
  }));
  Object.assign(sheet.style, { width: `${width}px`, height: `${rows * ROW}px` });
  layer.replaceChildren(sheet);
}

const KEY = 'hintergrund', KEY_DEEP = 'hintergrund-staerke';
const DEEP = { min: 2, max: 25, usual: 7 }; // Deckkraft in Prozent; stärker würden Texte ohne Kachel schwer lesbar
const CHOICES = [['schlicht', 'Schlicht'], ['worte', 'Wörter']]; // weitere Hintergründe hier und in show() ergänzen
let now = 'worte', deep = DEEP.usual; // so beginnt es für alle, die noch nichts gewählt haben
try { 
  const saved = localStorage.getItem(KEY), n = Number(localStorage.getItem(KEY_DEEP));
  if (n >= DEEP.min && n <= DEEP.max) deep = n;
  // Bis Update 29 hieß „schlicht“: nichts gespeichert. Wer den Regler schon bewegt hatte und dann zurückging, wollte es schlicht.
  now = CHOICES.find(([key]) => key === saved)?.[0] ?? (n ? 'schlicht' : 'worte');
} catch { /* ohne Speicher gilt die Voreinstellung */ }
const shade = () => document.documentElement.style.setProperty('--deep', deep / 100);
function show() {
  document.getElementById('worte')?.remove();
  if (now !== 'worte') return;
  const layer = h('div', { id: 'worte', 'aria-hidden': 'true' });
  words(layer);
  document.getElementById('rolle').before(layer);
}
shade();
show();
const tone = window.farbe ?? { get: () => '', set: () => {} }; // fehlt nur, solange noch eine alte Startdatei im Speicher liegt
const COLORS = [['', 'Hell'], ['dunkel', 'Dunkel'], ['auto', 'Automatisch']]; // farbe.js
export const lookName = () => `${COLORS.find(([key]) => key === tone.get())?.[1] ?? 'Hell'} · ${CHOICES.find(([key]) => key === now)[1]}`;
/** Auswahl fürs Profil; changed() nach jedem Wechsel. */
export const colorPicker = (changed) => h('div', { className: 'chips boards tones', role: 'group', 'aria-label': 'Farben' }, COLORS.map(([key, name]) => h('label', null,
  h('input', { type: 'radio', name: 'farbe', checked: key === tone.get(), onchange: () => { tone.set(key); changed(); } }), h('span', null, name))));
export function backgroundPicker(changed) {
  const slider = h('label', { className: 'deep', hidden: now !== 'worte' }, 'Wie deutlich?', h('input', { type: 'range', min: DEEP.min, max: DEEP.max, value: deep, 'aria-valuetext': `${deep} Prozent`,
    oninput: (e) => { deep = Number(e.target.value); e.target.setAttribute('aria-valuetext', `${deep} Prozent`); shade(); },
    onchange: () => { try { localStorage.setItem(KEY_DEEP, deep); localStorage.setItem(KEY, now); } catch { /* gilt dann bis zum Schließen */ } } }),
    h('span', { className: 'small muted ends', 'aria-hidden': 'true' }, h('span', null, 'kaum sichtbar'), h('span', null, 'kräftig')));
  return [h('div', { className: 'grounds', role: 'group', 'aria-label': 'Hintergrund' }, CHOICES.map(([key, name]) => h('label', null,
  h('input', { type: 'radio', name: 'ground', checked: key === now, onchange: () => {
    now = key;
    try { localStorage.setItem(KEY, key); } catch { /* gilt dann bis zum Schließen */ }
    show();
    slider.hidden = key !== 'worte';
    changed();
  } }),
  h('span', { className: 'sample', 'aria-hidden': 'true' }, key === 'worte' && h('span', null, WORDS.slice(0, 7).map((line) => h('span', null, line.slice(0, 6).map((w) => h('bdi', null, w)))))), h('b', null, name)))), slider];
}
