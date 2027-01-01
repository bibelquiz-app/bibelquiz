// Zählt, welche Knöpfe und Seiten benutzt werden und auf welcher Art Gerät. Verschickt werden nur die festen Namen aus dieser Datei,
// nie ein Text vom Bildschirm: keine Spielernamen, keine Antworten. Die Datenbank bildet daraus Tagessummen.
import { rpc } from './backend.js';
import { apple, installed } from './installieren.js';

const KEY = 'zaehlen';
export const counting = () => { try { return localStorage.getItem(KEY) !== 'nein'; } catch { return true; } };
export const setCounting = (on) => { try { if (on) localStorage.removeItem(KEY); else localStorage.setItem(KEY, 'nein'); } catch { /* ohne Speicher gilt es bis zum Neuladen nicht */ } if (!on) items.clear(); };

// Je Seite: Adresse und Knöpfe. Ein Knopf ist sein Textanfang oder [Name, CSS-Auswahl oder Muster für den Text].
const PAGES = {
  Startseite: [/^(#\/)?$/, ['Allein spielen', 'Duell spielen', 'Tagesrunde', ['Verpassten Tag nachholen', '.week button'], 'Bibellese', 'Wiederholen', ['Stufenbalken', '.level'], ['Profilkreis', '.to-profile']]],
  'Allein spielen': [/^#\/solo$/, ['Los geht’s', ['Schwierigkeit gewählt', '.seg label'], ['Kategorien-Stift', '.pen'], ['Kategorie gewählt', '.list label'], 'Wie ergibt sich die Schwierigkeit?', 'Gemischt', 'Falsche', 'Gemerkte', 'Wie weit kommst du?']],
  Frage: [/^#\/spielen\//, ['Überspringen', 'Vorlesen', ['Runde beenden', '.qtop .back'], 'Merken', 'Gute Frage', 'Fehler melden', ['Bei Bibleserver nachlesen', '.verse a']]],
  Ergebnis: [/^#\/spiel\//, ['Noch eine Runde', 'Nochmal versuchen', 'Revanche', ['Fertig', 'a.btn[href="#/"]'], ['Nächste Runde im Duell', '.go[href^="#/spielen"]'], 'Fragen und Lösungen', ['Kästchen einer Frage', 'button.mark'], 'Freunde einladen', 'Eigene Frage zum Text einreichen', 'Duell aufgeben', ['Bei Bibleserver nachlesen', '.verse a']]],
  Duelle: [/^#\/duelle$/, ['Zufälligen Gegner suchen', ['Freunde', 'a[href="#/freunde"]'], 'Freunde einladen', ['Name in der Rangliste', '.board a, .board button'], 'Alle Spieler', ['Rangliste nur Freunde', '.chips label'], ['Laufendes Duell', 'a.card[href^="#/spiel/"]'], 'Beendete Duelle', 'Annehmen', 'Ablehnen']],
  Freunde: [/^#\/freund/, ['Freunde einladen', 'Per Name hinzufügen', ['Duell starten', /^Duell/], 'Zum Duell', ['Freund angetippt', 'a.friend'], 'Annehmen', 'Ablehnen', 'Freund entfernen']],
  'Deine Fragen': [/^#\/fragen$/, ['Frage vorschlagen', 'So gibt es Punkte', 'Überarbeiten', 'Fragen prüfen']],
  'Frage vorschlagen': [/^#\/frage\//, ['Zur Prüfung senden', ['Antworten vorschlagen lassen', '.suggest button'], ['Ähnliche Fragen angesehen', /^(Schon vorhandene|Weitere) Fragen/]]],
  Bibellese: [/^#\/lesen$/, ['Als gelesen abhaken', ['Fragen zum Text', 'button.wide:not(.go, .plain)'], 'Eigene Frage einreichen', ['Buch in der Übersicht', 'button.book']]],
  Profil: [/^#\/profil$/, ['Statistik', 'Bücher meistern', 'Deine Antworten', 'Abzeichen', 'Mitteilungen', 'Konto', 'Als App aufs Gerät holen', 'Abmelden']],
  Statistik: [/^#\/statistik$/, ['Clever üben', 'Bereiche der Bibel', 'Themen', 'Nach Schwierigkeit', 'Duelle', 'Woher deine Punkte kommen']],
  'Bücher meistern': [/^#\/meistern$/, [['Buch angetippt', 'button.book'], 'Fragen zu diesem Buch spielen']],
  'Deine Antworten': [/^#\/rueckblick$/, ['Gemerkte Fragen spielen', 'Nicht gewusst', 'Gemerkt', 'Alle', ['Frage aufgeklappt', '.answered > summary']]],
};
const MENU = [['Duelle', 'nav a:nth-of-type(1)'], ['Spielen', 'nav a:nth-of-type(2)'], ['Fragen', 'nav a:nth-of-type(3)'], ['Zurück (oben links)', 'a.back']];
const nameOf = (button) => (Array.isArray(button) ? button[0] : button);

const pageNow = () => Object.keys(PAGES).find((name) => PAGES[name][0].test(location.hash));
const items = new Map();
const add = (kind, name) => { if (!counting()) return; const key = `${kind}|${name}`; items.set(key, (items.get(key) ?? 0) + 1); };

function device() {
  const ua = navigator.userAgent;
  const kind = apple ? (/iPhone|iPod/.test(ua) ? 'iPhone' : 'iPad') : /Android/.test(ua) ? (/Mobile/.test(ua) ? 'Android-Handy' : 'Android-Tablet') : /Windows/.test(ua) ? 'Windows-Computer' : /Macintosh/.test(ua) ? 'Mac' : 'Anderes Gerät';
  return `${kind}, ${installed() ? 'als App' : 'im Browser'}`;
}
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
  let left = 0;
  const send = () => {
    if (!items.size || !who()) return;
    const list = [...items].map(([key, n]) => { const i = key.indexOf('|'); return [key.slice(0, i), key.slice(i + 1), Math.min(n, 500)]; });
    items.clear();
    rpc('count_use', { p_items: list }).catch(() => {}); // nicht wichtig genug für einen zweiten Versuch
  };
  opened();
  seePage();
  document.addEventListener('click', clicked, true);
  addEventListener('hashchange', seePage);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { left = Date.now(); send(); } else if (Date.now() - left > 30 * 60000) { opened(); seePage(); }
  });
  setInterval(send, 60000);
}
