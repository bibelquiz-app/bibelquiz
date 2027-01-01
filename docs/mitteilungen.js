// Mitteilungen direkt aufs Gerät (Web Push) und die kleine Zahl am App-Symbol. E-Mails verschickt das nicht.
import { rpc } from './backend.js';
import { apple, installed } from './installieren.js';
import { action, h, icon, toast } from './lib.js';

const KINDS = [
  ['duell', 'Duelle und Freunde', 'Wenn du dran bist, ein Duell endet oder dich jemand einlädt'],
  ['fragen', 'Deine Fragen', 'Wenn eine eingereichte Frage geprüft ist'],
  ['erinnerung', 'Tägliche Erinnerung', 'Höchstens einmal am Tag gegen 17 Uhr, wenn du heute noch nicht gespielt hast'],
  ['pruefen', 'Prüfen', 'Wenn eine neue Frage wartet oder ein Fehler gemeldet wurde'],
];
const able = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const memory = (key, value) => { try { if (value === undefined) return localStorage.getItem(key); if (value) localStorage.setItem(key, value); else localStorage.removeItem(key); } catch { /* ohne Speicher */ } return null; };
const isOn = () => able && Notification.permission === 'granted' && memory('mitteilungen') === 'an';
const bytes = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

/** Meldet dieses Gerät an; liefert die Einstellungen des Spielers. */
async function connect() {
  let push = await rpc('get_push');
  for (let i = 0; !push.key && i < 4; i++) { await new Promise((r) => setTimeout(r, 2000)); push = await rpc('get_push'); } // beim allerersten Mal entsteht der Schlüssel gerade erst
  if (!push.key) throw new Error('Mitteilungen sind noch nicht fertig eingerichtet. Bitte versuche es später noch einmal.');
  await navigator.serviceWorker.register('sw.js');
  const { pushManager } = await navigator.serviceWorker.ready;
  const applicationServerKey = bytes(push.key);
  let sub = await pushManager.getSubscription();
  const known = sub?.options?.applicationServerKey;
  if (known && String(new Uint8Array(known)) !== String(applicationServerKey)) { await sub.unsubscribe(); sub = null; }
  try { sub ??= await pushManager.subscribe({ userVisibleOnly: true, applicationServerKey }); } catch (e) { console.error(e); throw new Error('Das hat auf diesem Gerät leider nicht geklappt. Bitte versuche es noch einmal.'); }
  const { endpoint, keys } = sub.toJSON();
  await rpc('push_on', { p_endpoint: endpoint, p_p256dh: keys.p256dh, p_auth: keys.auth });
  return push;
}
async function turnOn() {
  // Die Frage des Geräts muss sofort nach dem Tipp kommen, sonst zeigt das iPhone sie nicht.
  if (await Notification.requestPermission() !== 'granted') throw new Error('Dein Gerät erlaubt dem Bibelquiz keine Mitteilungen.');
  await connect();
  memory('mitteilungen', 'an');
}
/** Meldet dieses Gerät ab, auch beim Abmelden vom Konto: Der Nächste am Gerät soll nichts Fremdes sehen. */
export async function turnOff() {
  badge(0);
  if (!able || !memory('mitteilungen')) return;
  memory('mitteilungen', '');
  try {
    const sub = await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription();
    if (!sub) return;
    await Promise.allSettled([rpc('push_off', { p_endpoint: sub.endpoint }), sub.unsubscribe()]);
  } catch (e) { console.error(e); }
}
/** Zahl am App-Symbol; 0 entfernt sie. Geräte, die das nicht können, überspringen es. */
export function badge(n) {
  try { (n > 0 ? navigator.setAppBadge?.(n) : navigator.clearAppBadge?.())?.catch(() => {}); } catch { /* nicht möglich */ }
}
/** Beim Start: Anmeldung auffrischen, denn Geräte wechseln ihre Zustelladresse gelegentlich. */
export function startPush(open) {
  if (!able) return;
  navigator.serviceWorker.addEventListener('message', (e) => { if (/^#\//.test(e.data?.link)) open(e.data.link); });
}
export const refreshPush = () => { if (isOn()) connect().catch((e) => console.error(e)); };

/** Einmaliges Angebot auf der Seite „Duelle“. */
export function pushCard(done) {
  if (!able || Notification.permission !== 'default' || memory('mitteilungen-angebot')) return null;
  const box = h('div', { className: 'card bell' }, icon('bell'), h('div', null, h('b', null, 'Bescheid bekommen?'), h('p', { className: 'small muted' }, 'Dein Handy meldet sich, wenn du im Duell dran bist.')),
    h('div', { className: 'row' }, h('button', { className: 'go', onclick: action(async () => { await turnOn(); toast('Mitteilungen sind an. Ändern kannst du das im Profil.'); await done(); }) }, 'Einschalten'),
      h('button', { className: 'link', onclick: () => { memory('mitteilungen-angebot', 'nein'); box.remove(); } }, 'Nicht jetzt')));
  return box;
}
/** Abschnitt im Profil. */
export function pushSettings(push, role, redraw) {
  if (!able) return [h('p', null, apple && !installed() ? 'Auf iPhone und iPad klappt das nur in der App auf dem Home-Bildschirm.' : apple ? 'Dafür braucht dein Gerät mindestens iOS 16.4.' : 'Dieser Browser kann leider keine Mitteilungen empfangen.'),
    apple && !installed() && h('p', null, h('a', { href: '#/installieren' }, 'So holst du die App aufs Gerät'))];
  if (Notification.permission === 'denied') return [h('p', null, 'Mitteilungen sind für das Bibelquiz gesperrt. Erlaube sie in den Einstellungen deines Geräts bei „Mitteilungen“ oder „Benachrichtigungen“ und öffne die App danach neu.')];
  if (!isOn()) return [h('p', null, 'Das Bibelquiz meldet sich direkt auf diesem Gerät, zum Beispiel wenn du im Duell dran bist. Zwischen 21 und 7 Uhr bleibt es still.'),
    h('p', null, h('button', { className: 'wide', onclick: action(async () => { await turnOn(); toast('Mitteilungen sind an.'); await redraw(); }) }, 'Einschalten'))];
  return [...KINDS.filter(([kind]) => kind !== 'pruefen' || role !== 'user').map(([kind, name, text]) => h('label', { className: 'check' }, h('input', { type: 'checkbox', checked: !push.off.includes(kind), onchange: async (e) => {
    const box = e.target;
    box.disabled = true;
    try { await rpc('push_set', { p_kind: kind, p_on: box.checked }); } catch (err) { box.checked = !box.checked; toast(err.message); }
    box.disabled = false;
  } }), h('span', null, h('b', null, name), h('br'), h('span', { className: 'small muted' }, text)))),
  h('div', { className: 'row' }, h('button', { className: 'link', onclick: action(async () => { await rpc('push_test'); toast('Gleich meldet sich dein Gerät.'); }) }, 'Ausprobieren'),
    h('button', { className: 'link', onclick: action(async () => { await turnOff(); await redraw(); }) }, 'Auf diesem Gerät ausschalten'))];
}
export const pushState = () => (isOn() ? 'An' : 'Aus');
export const loadPush = () => (isOn() ? rpc('get_push') : null);
