// „App aufs Handy holen“: erscheint nur am Smartphone oder Tablet im Browser, nicht am Computer und nicht in der installierten App.
import { action, h, icon, toast } from './lib.js';

const ua = navigator.userAgent;
// iPads geben sich als Mac aus, haben aber einen Touchscreen.
export const apple = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
const mobile = apple || /Android/.test(ua);
export const installed = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
export const canInstall = () => mobile && !installed() && !done;

// Android-Browser melden sich, sobald die Installation mit einem Tipp möglich ist.
let done = false;
let offer = null;
let changed = () => {};
if (mobile) {
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); offer = e; changed(); });
  addEventListener('appinstalled', () => { done = true; offer = null; toast('Fertig! Das Bibelquiz ist jetzt auf deinem Startbildschirm.'); changed(); });
}
const install = action(async () => {
  const event = offer;
  offer = null; // jedes Angebot gilt nur einmal
  await event.prompt();
  await event.userChoice;
  changed();
});

// „Nicht jetzt“ gilt einen Tag. Gemerkt ist der Zeitpunkt; das frühere „nein“ zählt nicht mehr.
const hidden = () => { try { const ago = Date.now() - Number(localStorage.getItem('installieren') ?? NaN); return ago >= 0 && ago < 24 * 3600000; } catch { return false; } };
/** Karte für die Startseite. */
export function installCard() {
  if (!canInstall() || hidden()) return null;
  const box = h('div', { className: 'card install' });
  const draw = () => {
    if (done) { box.remove(); return; }
    box.replaceChildren(h('img', { src: 'icon-192.png', alt: '' }), h('div', null, h('b', null, 'Als App aufs Gerät'), h('p', { className: 'small muted' }, 'Mit eigenem Symbol und ohne Browserleiste')),
      h('div', { className: 'row' }, offer ? h('button', { className: 'go', onclick: install }, 'Installieren') : h('a', { className: 'btn go', href: '#/installieren' }, 'So geht’s'),
        h('button', { className: 'link', onclick: () => { try { localStorage.setItem('installieren', String(Date.now())); } catch { /* dann eben nur bis zum Neuladen */ } box.remove(); } }, 'Nicht jetzt')));
  };
  changed = draw;
  draw();
  return box;
}

const step = (nr, text, picture) => h('li', { className: 'card' }, h('p', null, h('span', { className: 'nr' }, String(nr)), h('span', null, text)), h('div', { className: 'mock', 'aria-hidden': 'true' }, picture));
const row = (text, symbol, tap) => h('div', { className: `mrow ${tap ? 'tap' : ''}` }, h('span', null, text), symbol && icon(symbol));
const bar = (symbol) => h('div', { className: 'mbar' }, h('span', null, 'bibelquiz-app.github.io'), h('i', { className: 'tap' }, icon(symbol)));
const confirm = (word) => [h('div', { className: 'mrow' }, h('span', null, apple ? 'Zum Home-Bildschirm' : 'App installieren'), h('b', { className: 'tap' }, word)), h('div', { className: 'mapp' }, h('img', { src: 'icon-192.png', alt: '' }), 'Bibelquiz')];

export const installView = () => [h('h1', null, 'Bibelquiz als App'), h('p', { className: 'muted' }, 'So bekommst du ein eigenes Symbol auf deinen Startbildschirm. Es kostet nichts und braucht kaum Speicher.'), installSteps()];
/** Anleitung passend zum Gerät, auch auf der Willkommensseite nach einer Einladung. */
export function installSteps() {
  const box = h('div', { className: 'steps' });
  const draw = () => {
    if (!mobile) return box.replaceChildren(h('div', { className: 'card' }, h('p', null, 'Öffne diese Seite auf deinem Smartphone oder Tablet. Dann siehst du hier, wie du das Bibelquiz als App hinzufügst.')));
    if (installed() || done) return box.replaceChildren(h('div', { className: 'card' }, h('p', null, 'Das Bibelquiz ist schon als App auf deinem Gerät.')));
    if (offer) return box.replaceChildren(h('div', { className: 'card big stack' }, h('p', null, 'Ein Tipp genügt, dann bestätigst du nur noch.'), h('button', { className: 'wide go', onclick: install }, 'Jetzt installieren')));
    return box.replaceChildren(h('ol', null, apple ? [
      step(1, 'Tippe in Safari auf das Teilen-Symbol. Siehst du es nicht, tippe zuerst auf die drei Punkte neben der Adresse.', bar('share')),
      step(2, 'Wische im Menü nach oben und wähle „Zum Home-Bildschirm“.', [row('Zu Favoriten hinzufügen', 'heart'), row('Zum Home-Bildschirm', 'add', true)]),
      step(3, 'Tippe auf „Hinzufügen“. Fertig!', confirm('Hinzufügen')),
    ] : [
      step(1, 'Tippe im Browser auf das Menü, meist drei Punkte oder drei Striche.', bar('dots')),
      step(2, 'Wähle „App installieren“ oder „Zum Startbildschirm hinzufügen“.', [row('Lesezeichen', 'heart'), row('Zum Startbildschirm hinzufügen', 'add', true)]),
      step(3, 'Bestätige mit „Installieren“ oder „Hinzufügen“. Fertig!', confirm('Installieren')),
    ]), h('p', { className: 'muted' }, apple ? 'Beim ersten Öffnen über das neue Symbol meldest du dich noch einmal an.' : 'Am einfachsten geht es mit Chrome.'));
  };
  changed = draw;
  draw();
  return box;
}
