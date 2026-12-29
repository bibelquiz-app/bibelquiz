// Liest Frage und Antworten mit der Stimme vor, die auf dem Gerät schon vorhanden ist.
const synth = globalThis.speechSynthesis;
const KEY = 'vorlesen';
const TOY = /Eddy|Flo|Grandma|Grandpa|Reed|Rocko|Sandy|Shelley/; // Spaßstimmen auf Apple-Geräten
const NICE = /premium|enhanced|erweitert/i;

export const canRead = Boolean(synth && globalThis.SpeechSynthesisUtterance);
let on = false;
try { on = canRead && localStorage.getItem(KEY) === '1'; } catch { /* ohne Speicher geht es auch */ }
export const reads = () => on;

/** Schreibweisen, über die Stimmen stolpern: „HERRN“ wird sonst buchstabiert, „1. Mose“ als „eins“ gelesen. */
export const spoken = (text) => text.replace(/\bHERR(N?)\b/g, (_, n) => `Herr${n.toLowerCase()}`)
  .replace(/\b([1-5])\. (?=\p{Lu})/gu, (_, n) => `${['erster', 'zweiter', 'dritter', 'vierter', 'fünfter'][n - 1]} `)
  .replace(/[„“»«]/g, '');

/** Beste deutsche Stimme auf dem Gerät. null: keine da, undefined: Liste noch nicht geladen. */
function voice() {
  const all = synth.getVoices();
  if (!all.length) return undefined;
  const rate = (v) => (TOY.test(v.name) ? -4 : 0) + (NICE.test(v.name) ? 2 : 0) + (/^de[-_]DE/i.test(v.lang) ? 1 : 0) + (v.default ? 1 : 0);
  return all.filter((v) => /^de\b|^de_/i.test(v.lang) && v.localService).sort((a, b) => rate(b) - rate(a))[0] ?? null;
}

let current = null; // hält die laufenden Texte fest, sonst brechen manche Browser mitten im Satz ab
let marked = null;
const mark = (el) => { marked?.classList.remove('reading-now'); marked = el ?? null; marked?.classList.add('reading-now'); };
export function stopReading() {
  current = null;
  mark();
  if (canRead && (synth.speaking || synth.pending)) synth.cancel();
}
/** Liest [Text, Element] nacheinander vor und hebt das Element dabei hervor. Meldet false, wenn eine deutsche Stimme fehlt. */
export function read(parts) {
  stopReading();
  const v = voice();
  if (v === null) return false;
  const run = parts.map(([text, el]) => {
    const u = new SpeechSynthesisUtterance(spoken(text));
    u.lang = 'de-DE';
    if (v) u.voice = v;
    u.onstart = () => { if (current === run) mark(el); };
    return u;
  });
  current = run;
  run.at(-1).onend = () => { if (current === run) { current = null; mark(); } };
  run.forEach((u) => synth.speak(u));
  return true;
}
export function setReading(value) {
  on = value;
  try { if (on) localStorage.setItem(KEY, '1'); else localStorage.removeItem(KEY); } catch { /* ohne Speicher geht es auch */ }
}

if (canRead) {
  synth.getVoices(); // lädt die Liste schon einmal
  // iPhones sprechen nach dem Öffnen erst, wenn einmal beim Antippen gesprochen wurde.
  globalThis.document?.addEventListener('click', () => {
    if (!on || synth.speaking) return;
    const u = new SpeechSynthesisUtterance(' ');
    u.volume = 0;
    synth.speak(u);
  }, { once: true, capture: true });
  globalThis.document?.addEventListener('visibilitychange', () => { if (document.hidden) stopReading(); });
}
