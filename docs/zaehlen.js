// Zählt, welche Knöpfe und Seiten benutzt werden und auf welcher Art Gerät. Verschickt werden nur die festen Namen aus dieser Datei,
// bei Fehlern dazu Datei, Zeile und Fehlerart, nie ein Text vom Bildschirm: keine Spielernamen, keine Antworten. Die Datenbank bildet daraus Tagessummen.
import * as backend from './backend.js';
import { apple, installed } from './installieren.js';
import * as lib from './lib.js';

const { rpc } = backend;

const KEY = 'zaehlen';
export const counting = () => { try { return localStorage.getItem(KEY) !== 'nein'; } catch { return true; } };
export const setCounting = (on) => { try { if (on) localStorage.removeItem(KEY); else localStorage.setItem(KEY, 'nein'); } catch { /* ohne Speicher gilt es bis zum Neuladen nicht */ } if (!on) { items.clear(); waits.clear(); } };

// Je Seite: Adresse und Knöpfe. Ein Knopf ist sein Textanfang oder [Name, CSS-Auswahl oder Muster für den Text].
const PAGES = {
  Startseite: [/^(#\/)?$/, ['Allein spielen', 'Duell spielen', 'Tagesrunde', ['Verpassten Tag nachholen', '.week button'], ['Bibellese', '.reading'], ['Stufenbalken', '.level'], ['Profilkreis', '.to-profile']]],
  'Allein spielen': [/^#\/solo$/, ['Los geht’s', ['Schwierigkeit gewählt', '.seg label'], ['Kategorien-Stift', '.pen'], ['Kategorie gewählt', '.list label'], 'Wie ergibt sich die Schwierigkeit?', 'Gemischt', 'Falsche', 'Gemerkte', 'Wie weit kommst du?']],
  Frage: [/^#\/spielen\//, ['Überspringen', 'Vorlesen', ['Runde beenden', '.qtop .back'], 'Merken', 'Gute Frage', 'Fehler melden', ['Bei Bibleserver nachlesen', '.verse a']]],
  Ergebnis: [/^#\/spiel\//, ['Noch eine Runde', 'Nochmal versuchen', 'Revanche', ['Fertig', 'a.btn[href="#/"]'], ['Nächste Runde im Duell', '.go[href^="#/spielen"]'], 'Fragen und Lösungen', ['Kästchen einer Frage', 'button.mark'], 'Freunde einladen', 'Eigene Frage zum Text einreichen', 'Duell aufgeben', ['Bei Bibleserver nachlesen', '.verse a']]],
  Duelle: [/^#\/duelle$/, ['Zufälligen Gegner suchen', ['Freunde', 'a[href="#/freunde"]'], 'Freunde einladen', ['Name in der Rangliste', '.board a, .board button'], ['Rangliste insgesamt', /^Insgesamt$/], ['Rangliste der Woche', /^Woche$/], ['Rangliste nur Freunde', '.chips label'], ['Laufendes Duell', 'a.card[href^="#/spiel/"]'], 'Beendete Duelle', 'Annehmen', 'Ablehnen']],
  Freunde: [/^#\/freund/, ['Freunde einladen', 'Per Name hinzufügen', ['Duell starten', /^Duell/], 'Zum Duell', ['Freund angetippt', 'a.friend'], ['Bild groß angesehen', 'button.avatar'], 'Annehmen', 'Ablehnen', 'Freund entfernen']],
  'Deine Fragen': [/^#\/fragen$/, ['Frage vorschlagen', 'So gibt es Punkte', 'Überarbeiten', 'Fragen prüfen']],
  'Frage vorschlagen': [/^#\/frage\//, ['Zur Prüfung senden', ['Antworten vorschlagen lassen', '.suggest button'], ['Ähnliche Fragen angesehen', /^(Schon vorhandene|Weitere) Fragen/]]],
  Bibellese: [/^#\/lesen$/, ['Als gelesen abhaken', ['Fragen zum Text', 'button.wide:not(.go, .plain)'], 'Eigene Frage einreichen', ['Buch in der Übersicht', 'button.book'], ['Frei lesen', /^Frei lesen$/], ['Leseplan', /^Leseplan$/], 'Plan beginnen', ['Im Plan: Stelle lesen', '.parts a'], ['Im Plan: Abschnitt abhaken', '.tick'], 'Alle als gelesen abhaken', 'Plan beenden', ['Im Plan: Fragen dazu', /Fragen? dazu beantworten$/], ['Im Plan: nächster Tag', /^Weiter mit Tag/], ['Mehr über den Plan', '.about summary']]],
  Profilbild: [/^#\/profilbild$/, ['Speichern', ['Symbol gewählt', '.symbols label'], ['Farbe gewählt', '.colors label'], ['Bild auswählen', '.file'], 'Verwenden', 'Eigenes Bild löschen']],
  Profil: [/^#\/profil$/, [['Profilbild ändern', '.change'], 'Statistik', 'Bücher meistern', 'Deine Antworten', 'Abzeichen', 'Mitteilungen', 'Aussehen', ['Farben: hell', /^Hell$/], ['Farben: dunkel', /^Dunkel$/], ['Farben: automatisch', /^Automatisch$/], ['Hintergrund: Wörter', /^Wörter$/], ['Hintergrund: schlicht', /^Schlicht$/], 'Konto', 'Als App aufs Gerät holen', 'Abmelden']],
  Statistik: [/^#\/statistik$/, ['Clever üben', 'Bereiche der Bibel', 'Themen', 'Nach Schwierigkeit', 'Duelle', 'Woher deine Punkte kommen']],
  'Bücher meistern': [/^#\/meistern$/, [['Buch angetippt', 'button.book'], 'Fragen zu diesem Buch spielen']],
  'Deine Antworten': [/^#\/rueckblick$/, ['Gemerkte Fragen spielen', 'Nicht gewusst', 'Gemerkt', 'Alle', ['Frage aufgeklappt', '.answered > summary']]],
};
const MENU = [['Duelle', 'nav a:nth-of-type(1)'], ['Spielen', 'nav a:nth-of-type(2)'], ['Fragen', 'nav a:nth-of-type(3)'], ['Zurück (oben links)', 'a.back']];
const nameOf = (button) => (Array.isArray(button) ? button[0] : button);

const pageNow = () => Object.keys(PAGES).find((name) => PAGES[name][0].test(location.hash));
const items = new Map();
const add = (kind, name) => { if (!counting()) return; const key = `${kind}|${name}`; items.set(key, (items.get(key) ?? 0) + 1); };

// ---------- Fehler und Wartezeiten ----------
const waits = new Map(); // Name → [Anzahl, davon über 2 Sekunden, Summe, längste]
let away = 0; // Zeitpunkt, seit dem die App zuletzt im Hintergrund war
/** Hält fest, wie lange etwas seit start gedauert hat. Lag die App dabei im Hintergrund, sagt die Zeit nichts aus. */
export function waited(name, start) {
  const ms = Math.round(performance.now() - start);
  if (!counting() || document.hidden || away > start || ms > 60000) return;
  const w = waits.get(name) ?? [0, 0, 0, 0];
  waits.set(name, [w[0] + 1, w[1] + (ms > 2000), w[2] + ms, Math.max(w[3], ms)]);
}
export const pageWaited = (start, first) => waited(first ? `App öffnen (${kindOf()})` : `Seite: ${pageNow() ?? 'Andere'}`, first ? 0 : start);
const fault = (text) => add('fehler', `${pageNow() ?? 'Andere Seite'}: ${text} (${kindOf()})`.slice(0, 120));
/** Nur echte Programmfehler, keine Hinweise wie „Dieser Name ist vergeben“. */
export function crashed(e) {
  if (!(e instanceof TypeError || e instanceof ReferenceError || e instanceof RangeError || e instanceof SyntaxError)) return;
  const [, file, line] = /([\w-]+\.js)[^:\s]*:(\d+)/.exec(e.stack ?? '') ?? [, 'unbekannt', 0];
  fault(`${e.name} in ${file}:${line}, Stand ${document.lastModified.slice(0, 5)}`);
}
/** Passt die Seite auf den Bildschirm? Solche Fehler bemerkt das Programm sonst nicht. Je Seite einmal, bis die App neu geladen wird. */
const looked = new Set();
function look() {
  const nav = document.getElementById('nav'), roll = document.getElementById('rolle'), view = window.visualViewport, page = pageNow();
  if (!page || looked.has(page) || document.hidden || (view && Math.abs(view.scale - 1) > .01) || document.activeElement?.matches('input, textarea, select') || getComputedStyle(document.getElementById('hochkant')).display !== 'none') return;
  const bottom = Math.min(innerHeight, view ? view.offsetTop + view.height : innerHeight);
  const wrong = [];
  if (!nav.hidden) {
    const r = nav.getBoundingClientRect();
    if (r.bottom > bottom + 2) wrong.push('Menüleiste unten abgeschnitten'); else if (r.bottom < bottom - 90) wrong.push('Menüleiste zu weit oben');
  }
  if (roll && roll.scrollWidth > roll.clientWidth + 1) wrong.push('Seite zu breit');
  if (wrong.length) looked.add(page);
  wrong.forEach(fault);
}

function kindOf() {
  const ua = navigator.userAgent;
  return apple ? (/iPhone|iPod/.test(ua) ? 'iPhone' : 'iPad') : /Android/.test(ua) ? (/Mobile/.test(ua) ? 'Android-Handy' : 'Android-Tablet') : /Windows/.test(ua) ? 'Windows-Computer' : /Macintosh/.test(ua) ? 'Mac' : 'Anderes Gerät';
}
const device = () => `${kindOf()}, ${installed() ? 'als App' : 'im Browser'}`;
function width() {
  const w = Math.min(screen.width, screen.height);
  return w <= 360 ? 'Kleines Handy' : w <= 400 ? 'Normales Handy' : w < 600 ? 'Großes Handy' : 'Tablet oder Computer';
}
const opened = () => { add('offen', 'App geöffnet'); add('geraet', device()); add('bildschirm', width()); };
const seePage = () => { const page = pageNow(); if (page) add('seite', page); };

function clicked(e) {
  // Ein Tipp auf ein Label löst einen zweiten Klick auf dem Eingabefeld aus; der zählt nicht.
  const el = e.target.closest?.('button, a, summary, label');
  if (!el || e.target.matches('input')) return;
  const menu = MENU.find(([, css]) => el.matches(css));
  if (menu) { add('knopf', `Menü: ${menu[0]}`); return; }
  const page = pageNow();
  if (!page) return;
  const text = (el.querySelector('b')?.textContent ?? el.getAttribute('aria-label') ?? el.textContent).trim();
  const hit = PAGES[page][1].find((b) => (!Array.isArray(b) ? text.startsWith(b) : b[1] instanceof RegExp ? b[1].test(text) : el.matches(b[1])));
  if (hit) add('knopf', `${page}: ${nameOf(hit)}`);
}

/** Startet das Zählen. who() sagt, ob jemand angemeldet ist; vorher wird nichts verschickt. */
export function startCounting(who) {
  let left = 0, sending = false;
  const send = () => {
    if (sending || !(items.size + waits.size) || !who()) return;
    const list = [...items].map(([key, n]) => { const i = key.indexOf('|'); return [key.slice(0, i), key.slice(i + 1), Math.min(n, 500)]; }).concat([...waits].map(([name, [n, ...rest]]) => ['warten', name, Math.min(n, 999), ...rest]));
    const kept = [new Map(items), new Map(waits)];
    items.clear();
    waits.clear();
    sending = true;
    // Ohne Verbindung für das nächste Mal aufheben, sonst fehlen gerade die Verbindungsfehler.
    rpc('count_use', { p_items: list.slice(0, 200) }).catch(() => {
      if (items.size + waits.size > 100) return;
      for (const [key, n] of kept[0]) items.set(key, (items.get(key) ?? 0) + n);
      for (const [name, w] of kept[1]) { const now = waits.get(name) ?? [0, 0, 0, 0]; waits.set(name, [now[0] + w[0], now[1] + w[1], now[2] + w[2], Math.max(now[3], w[3])]); }
    }).finally(() => { sending = false; });
  };
  opened();
  seePage();
  document.addEventListener('click', clicked, true);
  addEventListener('hashchange', seePage);
  setInterval(look, 5000);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { away = performance.now(); left = Date.now(); send(); } else if (Date.now() - left > 30 * 60000) { opened(); seePage(); }
  });
  setInterval(send, 60000);
}

// Ab dem Laden mithören, damit auch Fehler beim Start zählen.
if (backend.watch) backend.watch.call = (name, start, code) => {
  waited(`Datenbank: ${name}`, start);
  if (code && code !== 'P0001') fault(`${name}, ${String(code).replace(/[^\w .-]/g, '').slice(0, 30)}`);
};
if (lib.faults) lib.faults.seen = crashed;
addEventListener('error', (e) => crashed(e.error));
addEventListener('unhandledrejection', (e) => crashed(e.reason));
