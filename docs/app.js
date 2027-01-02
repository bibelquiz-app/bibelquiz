import * as backend from './backend.js';
import { books, categories, passage, topics } from './bibel.js';
import { planLine, planView } from './leseplan.js';
import { backgroundPicker, colorPicker, lookName } from './hintergrund.js';
import { avatar, faceHead, faceReview, faceView, friendAvatar, loadFace } from './bild.js';
import { canInstall, installCard, installed, installSteps, installView } from './installieren.js';
import { action, ask, form, h, icon, toast } from './lib.js';
import { badge, loadPush, pushCard, pushSettings, pushState, refreshPush, startPush, turnOff } from './mitteilungen.js';
import { wrongAnswers } from './vorschlaege.js';
import { canRead, read, reads, setReading, stopReading } from './vorlesen.js';
import { footer, imprintView, privacyView } from './rechtliches.js';
import * as use from './zaehlen.js'; // als Ganzes, damit eine ältere Datei aus dem Zwischenspeicher die App nicht anhält

const { rpc } = backend;
const { counting, setCounting, startCounting } = use;

const app = document.getElementById('app');
const nav = document.getElementById('nav');
// Der einzige Bereich, der scrollt. Fehlt er, stammt index.html noch aus dem Zwischenspeicher.
const roll = document.getElementById('rolle') ?? h('div', { id: 'rolle' });
if (!roll.isConnected) { app.before(roll); roll.append(app); }
// Nach dem Tippen schiebt das iPhone die Seite nicht immer ganz zurück.
addEventListener('focusout', () => setTimeout(() => { if (!document.activeElement?.matches('input, textarea, select') && (scrollX || scrollY)) scrollTo(0, 0); }, 120));
let user;
let cleanup = [];
let current = 0;

const catName = (id) => [...categories, ...topics].find((c) => c.id === id)?.name ?? 'Gemischt';
const go = (hash) => { if (location.hash === hash) render(); else location.hash = hash; };
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
let remembered = false;
async function refreshUser() {
  user = await backend.loadUser();
  await loadFace(user);
  if (user && !user.hasApp && !remembered && installed()) { remembered = true; backend.rememberApp().catch(() => { remembered = false; }); }
}
let fresh = null; // laufendes Nachladen des Spielers beim Seitenwechsel, gleichzeitig mit den Daten der Ansicht

// ---------- Bausteine ----------
const brand = (title, text) => h('header', { className: 'brand' }, h('img', { src: 'icon.svg', alt: '' }), h('h1', null, title), text && h('p', null, text));
function verses(place) {
  const p = passage(place);
  return h('p', { className: 'verse' }, h('b', null, p.reference), h('a', { href: p.url, target: '_blank', rel: 'noopener noreferrer' }, h('span', { className: 'long' }, 'Bei Bibleserver nachlesen'), h('span', { className: 'brief' }, 'Bibleserver')));
}

/** Kästchen je Frage; mit open(i) lassen sich beantwortete antippen. */
function marks(list, count, who, open) {
  const label = { true: ['✓', 'right', 'richtig'], false: ['✗', 'wrong', 'falsch'], verdeckt: ['?', '', 'noch verdeckt'], zeit: ['–', '', 'Zeit abgelaufen'], skip: ['–', '', 'übersprungen'], null: ['', '', 'offen'] };
  const items = Array.from({ length: count }, (_, i) => label[list?.[i] ?? null]);
  if (open) {
    return h('div', { className: 'marks', role: 'group', 'aria-label': who }, items.map(([sign, cls, text], i) => (list?.[i] == null ? h('span', { className: 'mark' })
      : h('button', { className: `mark ${cls}`, 'aria-label': `Frage ${i + 1}: ${text}, ansehen`, onclick: () => open(i) }, sign))));
  }
  return h('div', { className: 'marks', role: 'img', 'aria-label': `${who}: ${items.map((i) => i[2]).join(', ')}` },
    items.map(([sign, cls]) => h('span', { className: `mark ${cls}` }, sign)));
}
/** Für Spieler: fünf wachsende Balken und ein Wort. Die genauen Prozente stehen nur bei eigenen Fragen und beim Prüfen. */
const STEPS = [[20, 'Sehr leicht'], [35, 'Leicht'], [55, 'Mittel'], [70, 'Schwer'], [Infinity, 'Sehr schwer']];
function strength(percent) {
  const n = STEPS.findIndex(([limit]) => percent < limit);
  return h('span', { className: 'strength' }, h('span', { className: 'bars', 'aria-hidden': 'true' }, STEPS.map((_, i) => h('i', { className: i <= n ? 'on' : '' }))), STEPS[n][1]);
}
const authorLine = (a, percent) => h('p', { className: 'small muted' }, percent != null && `${percent} % wussten es · `, a.kind === 'player' ? ['Diese Frage ist von ', h('b', null, a.name)] : a.kind === 'team' ? 'Eine Frage aus der Bibelquiz-Sammlung' : 'Eine Frage von einem früheren Mitglied');
/** Balken mit der Schwierigkeit in Prozent; je schwerer, desto voller. */
const difficulty = (q) => h('div', { className: `difficulty ${q.level}` },
  h('div', { className: 'row' }, h('span', null, 'Schwierigkeit'), h('b', null, `${q.difficulty} %`)),
  h('progress', { max: 100, value: q.difficulty, 'aria-label': 'Schwierigkeit in Prozent' }));
const backLink = (href, text) => h('a', { className: 'back', href }, icon('back'), text);
/** Beantwortete Frage zum Aufklappen; bleibt offen, wenn sich die Seite selbst aktualisiert. */
const opened = new Set();
const answerId = (a) => `antwort-${a.id}`;
function answerItem(a) {
  const [sign, cls, text] = a.correct ? ['✓', 'right', 'Richtig'] : a.chosen == null ? ['–', '', a.skipped ? 'Übersprungen' : 'Zeit abgelaufen'] : ['✗', 'wrong', 'Falsch'];
  return h('details', { className: 'card answered', id: answerId(a), open: opened.has(a.id), ontoggle: (e) => { if (e.target.open) opened.add(a.id); else opened.delete(a.id); } },
    h('summary', null, h('span', { className: `mark ${cls}`, role: 'img', 'aria-label': text }, sign), h('span', null, a.text), icon('down')),
    h('ul', { className: 'olist' }, a.options.map((o, i) => h('li', { className: i === a.correctOption ? 'ok' : i === a.chosen ? 'bad' : '' },
      i === a.correctOption ? `✓ ${o}` : i === a.chosen ? `✗ ${o}` : o, i === a.chosen && h('span', { className: 'small muted' }, ' (deine Antwort)')))),
    a.chosen == null && h('p', { className: 'muted' }, a.skipped ? 'Diese Frage hast du übersprungen.' : 'Hier war die Zeit um.'),
    verses(a), a.explanation && h('p', null, a.explanation),
    h('div', { className: 'row' }, strength(a.difficulty), a.points > 0 && h('span', { className: 'plus' }, `+${plural(a.points, 'Punkt', 'Punkte')}`)),
    authorLine(a.author), h('div', { className: 'row' }, bookmark(a), report(a.questionId)));
}
function showAnswer(a) {
  const el = a && document.getElementById(answerId(a));
  if (!el) return;
  const outer = el.closest('.fold');
  if (outer) outer.open = true;
  el.open = true;
  el.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  el.firstChild.focus({ preventScroll: true });
}
/** Aufklappbarer Bereich: hält die Seiten kurz. Merkt sich, was offen ist. */
const fold = (key, title, info, ...children) => h('details', { className: 'card fold', open: opened.has(key), ontoggle: (e) => { if (e.target.open) opened.add(key); else opened.delete(key); } },
  h('summary', null, h('b', null, title), h('span', { className: 'muted' }, info ?? ''), icon('down')), h('div', null, children));
const num = (n) => Number(n).toLocaleString('de-DE');
const topicTags = (q) => q.topics?.length > 0 && h('p', { className: 'small muted' }, `Themen: ${q.topics.map(catName).join(', ')}`);

const optionList = (q) => h('ul', { className: 'olist' }, q.options.map((o, i) =>
  h('li', { className: i === q.correct ? 'ok' : '' }, i === q.correct ? `✓ ${o}` : o)));

/** Eingabefelder einer Frage; read() liefert die Werte für die Schnittstelle. */
function questionFields(q, place) {
  const id = Math.random().toString(36).slice(2);
  const text = h('textarea', { required: true, minLength: 10, maxLength: 300, value: q?.text ?? '', placeholder: 'z. B. Wie viele Tage war Jona im Bauch des Fisches?' });
  const options = [0, 1, 2, 3].map((i) => ({
    radio: h('input', { type: 'radio', name: `correct-${id}`, required: true, checked: q?.correct === i, 'aria-label': `Antwort ${i + 1} ist richtig` }),
    input: h('input', { type: 'text', required: true, maxLength: 120, value: q?.options[i] ?? '', placeholder: `Antwort ${i + 1}`, 'aria-label': `Antwort ${i + 1}` }),
  }));
  const explanation = h('textarea', { maxLength: 500, value: q?.explanation ?? '' });
  const numbers = (n, from = 1) => Array.from({ length: n - from + 1 }, (_, i) => h('option', { value: i + from }, String(i + from)));
  const book = h('select', { required: true }, h('option', { value: '' }, 'Buch wählen'), books.map((b) => h('option', { value: b.nr }, b.name)));
  const [chapter, from, to] = [0, 0, 0].map(() => h('select', { required: true }));
  const preview = h('div', { 'aria-live': 'polite' });
  const counts = () => books[book.value - 1]?.verses ?? [];
  const load = () => preview.replaceChildren(...(book.value ? [verses({ book: Number(book.value), chapter: Number(chapter.value), verseFrom: Number(from.value), verseTo: Number(to.value) })] : []));
  const fillTo = () => { const n = counts()[chapter.value - 1] ?? 0; to.replaceChildren(...numbers(Math.min(n, Number(from.value) + 14), Number(from.value) || 1)); };
  const fillVerses = () => { from.replaceChildren(...numbers(counts()[chapter.value - 1] ?? 0)); fillTo(); };
  const fillChapters = () => { chapter.replaceChildren(...numbers(counts().length)); fillVerses(); };
  book.onchange = () => { fillChapters(); load(); };
  chapter.onchange = () => { fillVerses(); load(); };
  from.onchange = () => { fillTo(); load(); };
  to.onchange = load;
  // Vorschläge füllen nur leere Felder und ersetzen nur unveränderte eigene Vorschläge, nie selbst Getipptes.
  const suggested = new Map(); // Eingabefeld → eingesetzter Text
  const shown = new Set();
  const hint = h('p', { className: 'small muted', role: 'status' }, 'Noch in Erprobung: Nicht jeder Vorschlag passt.');
  const label = h('span', null, 'Falsche Antworten vorschlagen');
  const suggest = h('button', { type: 'button', className: 'wide outline' }, label, h('span', { className: 'beta' }, 'Beta'));
  suggest.onclick = () => {
    const right = options.find((o) => o.radio.checked);
    if (!right?.input.value.trim()) {
      hint.textContent = 'Trage zuerst die richtige Antwort ein und markiere sie.';
      const field = right?.input ?? options.find((o) => o.input.value.trim())?.radio ?? options[0].input;
      field.focus();
      return;
    }
    const wrong = options.filter((o) => o !== right).map((o) => o.input);
    const open = wrong.filter((i) => !i.value.trim() || i.value === suggested.get(i));
    if (!open.length) { hint.textContent = 'Alle Felder sind schon ausgefüllt. Leere ein Feld, dann schlage ich dafür etwas vor.'; return; }
    const kept = wrong.filter((i) => !open.includes(i)).map((i) => i.value);
    const ask = (avoid) => wrongAnswers({ question: text.value, answer: right.input.value, book: Number(book.value), avoid: [...kept, ...avoid] });
    let ideas = ask(shown);
    if (ideas.length < open.length) { // alles durch: wieder von vorn, aber nicht mit dem, was gerade dasteht
      shown.clear();
      const now = open.map((i) => i.value).filter(Boolean);
      ideas = [...ideas, ...ask([...now, ...ideas])];
    }
    if (!ideas.length) {
      hint.textContent = suggested.size ? 'Mehr passende Vorschläge habe ich hier leider nicht.' : 'Dazu fällt mir leider nichts Passendes ein. Am besten klappt es, wenn die Antwort kurz ist: eine Person, ein Ort, ein Tier oder eine Zahl.';
      return;
    }
    open.forEach((input, i) => { if (ideas[i]) { input.value = ideas[i]; suggested.set(input, ideas[i]); shown.add(ideas[i]); } });
    hint.textContent = 'Du kannst alles noch ändern. Prüfe bitte, dass wirklich nur eine Antwort stimmt.';
    label.textContent = 'Andere vorschlagen';
  };
  const themes = topics.map((t) => h('label', { cat: t.id }, h('input', { type: 'checkbox', value: t.id, checked: q?.topics?.includes(t.id) ?? false }), h('span', null, t.name)));
  const at = q ?? place;
  if (at) {
    book.value = at.book; fillChapters(); chapter.value = at.chapter; fillVerses(); from.value = at.verseFrom; fillTo(); to.value = at.verseTo; load();
  }
  const slot = h('div'); // Platz für ähnliche Fragen beim Einreichen
  return {
    slot,
    el: h('div', null,
      h('label', null, 'Frage', text),
      h('fieldset', null, h('legend', null, 'Vier Antworten – markiere die richtige'),
        options.map((o) => h('div', { className: 'option' }, o.radio, o.input)),
        h('div', { className: 'suggest' }, suggest, hint)),
      h('fieldset', null, h('legend', null, 'Bibelstelle, die die Antwort belegt'),
        h('div', { className: 'ref' }, h('label', null, 'Buch', book), h('label', null, 'Kapitel', chapter), h('label', null, 'Von Vers', from), h('label', null, 'Bis Vers', to)), preview, slot),
      h('fieldset', null, h('legend', null, 'Passende Themen (freiwillig)'), h('p', { className: 'small muted' }, 'Du kannst mehrere antippen.'), h('div', { className: 'chips' }, themes)),
      h('fieldset', null, h('label', null, 'Erklärung (freiwillig)', explanation))),
    read: () => ({
      topics: themes.map((l) => l.firstChild).filter((i) => i.checked).map((i) => i.value),
      text: text.value, options: options.map((o) => o.input.value), correct: options.findIndex((o) => o.radio.checked), explanation: explanation.value,
      book: Number(book.value), chapter: Number(chapter.value), verseFrom: Number(from.value), verseTo: Number(to.value),
    }),
  };
}

// ---------- Anmeldung ----------
function authView(intro) {
  let mode = 'register';
  const email = () => h('label', null, 'E-Mail-Adresse', h('input', { name: 'email', type: 'email', required: true, autocomplete: 'email' }));
  const box = h('div', { className: 'card big' });
  const waiting = (address) => box.replaceChildren(
    h('h2', { className: 'verdict' }, 'Schau in dein Postfach'),
    h('p', null, `Wir haben dir einen Link an ${address} geschickt. Klicke darauf, dann ist dein Konto aktiv. Sieh auch im Spam-Ordner nach.`),
    h('button', { className: 'link', onclick: action(async () => { await backend.resend(address); toast('Der Link ist noch einmal unterwegs.'); }) }, 'Link erneut senden'),
    h('button', { className: 'wide', onclick: () => { mode = 'login'; draw(); } }, 'Zur Anmeldung'));
  const draw = () => {
    const isNew = mode === 'register';
    const to = (m, text) => h('button', { className: 'link', onclick: () => { mode = m; draw(); } }, text);
    if (mode === 'forgot') {
      box.replaceChildren(form(null, async (v) => {
        await backend.forgot(v);
        box.replaceChildren(h('p', null, 'Falls es zu dieser Adresse ein Konto gibt, ist jetzt eine E-Mail mit einem Link unterwegs. Er gilt eine Stunde.'), to('login', 'Zur Anmeldung'));
      }, h('p', null, 'Wir schicken dir einen Link für ein neues Passwort.'), email(), 'error', h('p', null, h('button', { className: 'wide' }, 'Link anfordern'))), to('login', 'Zurück zur Anmeldung'));
      return;
    }
    box.replaceChildren(
      form(null, async (v) => {
        try {
          if (isNew && !await backend.register(v)) return waiting(v.email);
          if (!isNew) await backend.login(v);
        } catch (e) {
          if (e.code === 'email_not_confirmed') return waiting(v.email);
          throw e;
        }
        await refreshUser();
        render();
      },
        isNew && h('label', null, 'Spielername (sehen auch andere)', h('input', { name: 'name', required: true, minLength: 3, maxLength: 20, autocomplete: 'nickname', autocapitalize: 'none' })),
        email(),
        h('label', null, isNew ? 'Passwort (mindestens 8 Zeichen)' : 'Passwort', h('input', { name: 'password', type: 'password', required: true, minLength: 8, autocomplete: isNew ? 'new-password' : 'current-password' })),
        isNew && h('p', { className: 'small muted' }, 'Deine E-Mail-Adresse brauchst du nur zum Anmelden und für ein neues Passwort. Andere sehen sie nicht.'),
        isNew && h('label', { className: 'check' }, h('input', { type: 'checkbox', required: true }), h('span', null, 'Ich bin mindestens 16 Jahre alt, oder meine Eltern sind mit der Anmeldung einverstanden.')),
        isNew && h('p', { className: 'small muted' }, 'Was mit deinen Daten passiert, steht unter ', h('a', { href: '#/datenschutz' }, 'Datenschutz'), '. Dein Spielername muss nicht dein echter Name sein.'),
        'error', h('p', null, h('button', { className: 'wide' }, isNew ? 'Konto anlegen' : 'Anmelden'))),
      h('div', { className: 'row' }, to(isNew ? 'login' : 'register', isNew ? 'Ich habe schon ein Konto' : 'Neues Konto anlegen'), !isNew && to('forgot', 'Passwort vergessen?')));
  };
  draw();
  return [brand('Bibelquiz', intro ?? 'Fragen von allen für alle – allein oder im Duell mit Freunden.'), box];
}

const resetView = () => [
  brand('Neues Passwort'),
  h('div', { className: 'card big' }, form(null, async (v) => {
    await backend.setPassword(v.password);
    toast('Dein neues Passwort ist gespeichert.');
    location.replace('#/');
  }, h('label', null, 'Neues Passwort (mindestens 8 Zeichen)', h('input', { name: 'password', type: 'password', required: true, minLength: 8, autocomplete: 'new-password' })), 'error',
  h('p', null, h('button', { className: 'wide' }, 'Speichern'))))];

// ---------- Spielen ----------
/** Laufende Duelle als Kacheln. Wer dran ist, steht vorn; sind es viele, bleiben die wartenden ab der siebten Kachel eingeklappt. */
let allMatches = false;
function matches(running, tile) {
  if (!running.length) return null;
  const shown = Math.max(6, running.filter((g) => g.myTurn).length);
  const rest = running.length - shown;
  const box = h('div', { className: 'matches' });
  const more = rest > 1 && h('button', { className: 'link more', onclick: () => { allMatches = !allMatches; draw(); } });
  const draw = () => {
    box.replaceChildren(...running.slice(0, more && !allMatches ? shown : undefined).map(tile));
    if (more) { more.textContent = allMatches ? 'Weniger zeigen' : `${rest} weitere zeigen`; more.setAttribute('aria-expanded', allMatches); }
  };
  draw();
  return [box, more];
}
/** Duelle und Anfragen als Karten; hält auch die Zahl am Menüpunkt „Duelle“ aktuell. */
let early = null; // beim Öffnen der App gleichzeitig mit dem Spieler geholt
const duelData = () => Promise.all([rpc('get_games'), rpc('get_arena')]);
async function loadDuels() {
  const first = early;
  early = null;
  const [games, arena] = await (first?.catch(duelData) ?? duelData());
  user.myTurns = games.filter((g) => g.myTurn).length;
  user.requests = arena.incoming.length + arena.friendRequests;
  if (arena.goal?.fresh) toast(`Wochenziel mit deinen Freunden geschafft! +${arena.goal.points} Punkte`);
  const status = (g) => (g.done ? { won: 'Gewonnen', lost: 'Verloren', draw: 'Unentschieden' }[g.result] : g.myTurn ? 'Du bist dran!' : `${g.opponent.name} ist dran`);
  const card = (g) => h('a', { className: `card ${g.myTurn ? 'turn' : ''}`, href: `#/spiel/${g.id}` }, avatar(g.opponent.name, true, g.opponent.id),
    h('span', null, h('b', null, g.opponent.name), h('br'), h('span', { className: 'muted' }, status(g))), h('span', { className: 'score' }, `${g.mine} : ${g.theirs}`), icon('next'));
  // Laufendes Duell als kleine Kachel, zwei nebeneinander
  const tile = (g) => h('a', { className: 'card match', href: `#/spiel/${g.id}` }, avatar(g.opponent.name, true, g.opponent.id), h('b', null, g.opponent.name), h('span', { className: 'score' }, `${g.mine}:${g.theirs}`),
    h('span', { className: `whose ${g.myTurn ? 'mine' : ''}` }, g.myTurn ? 'Du bist dran' : 'Gegner am Zug'));
  const running = games.filter((g) => !g.done).sort((a, b) => b.myTurn - a.myTurn);
  return {
    with: (id) => running.find((g) => g.opponent.id === id),
    arena,
    myTurn: matches(running.filter((g) => g.myTurn), tile),
    running: matches(running, tile),
    // Anfragen von Spielern, die zufällig mit dir verbunden wurden
    asked: arena.incoming.map((x) => h('div', { className: 'card turn' }, h('div', { className: 'friend' }, avatar(x.name, true, x.id), h('span', null, h('b', null, x.name), h('br'), h('span', { className: 'muted' }, `Stufe ${x.stage} · möchte ein Duell`))),
      h('div', { className: 'pair' }, h('button', { className: 'go', onclick: action(async () => go(`#/spiel/${await rpc('answer_random', { p_from: x.id, p_accept: true })}`)) }, 'Annehmen'),
        h('button', { className: 'plain', onclick: action(async () => { await rpc('answer_random', { p_from: x.id, p_accept: false }); await render(); }) }, 'Ablehnen')))),
    done: (id) => { const list = games.filter((g) => g.done && (!id || g.opponent.id === id)).slice(0, 20); return list.length > 0 && fold('beendet', 'Beendete Duelle', String(list.length), list.map(card)); },
  };
}
async function homeView() {
  if (pendingInvite()) { location.replace(`#/einladung/${pendingInvite()}`); return null; }
  const [{ asked, myTurn, arena }] = await Promise.all([loadDuels(), fresh]);
  poll(20000);
  return [
    h('header', { className: 'greet' }, h('h1', null, `Hallo ${user.name}`), !user.stats.answered && h('p', null, 'Bereit für deine erste Frage?'), levelBar()),
    readingCard(), // zuerst lesen, dann spielen
    h('div', { className: 'tiles' },
      h('a', { className: 'tile', href: '#/solo' }, icon('play'), 'Allein spielen'),
      h('a', { className: 'tile sun', href: '#/duelle' }, icon('friends'), 'Duell spielen')),
    asked, myTurn,
    dailyCard(),
    !user.hasApp && installCard(),
  ];
}
/** Diese Stufe, der Weg zur nächsten und was noch fehlt; führt zum Profil. */
/** Zweimal dieselbe Zahl übereinander: dunkel auf dem leeren, weiß auf dem gefüllten Teil des Balkens. So bleibt sie immer lesbar. */
const levelBar = () => {
  const text = `${user.points}/${user.stageTo}`;
  const fill = h('span', { className: 'fill' }, text);
  const done = (user.points - user.stageFrom) / (user.stageTo - user.stageFrom);
  fill.style.clipPath = `inset(0 ${100 - 100 * Math.min(1, done)}% 0 0 round 99px)`;
  return h('a', { className: 'level', href: '#/profil', 'aria-label': `Stufe ${user.stage}, ${user.points} von ${user.stageTo} Punkten bis Stufe ${user.stage + 1}` },
    h('b', null, String(user.stage)), h('span', { className: 'meter' }, h('span', null, text), fill), h('b', { className: 'to' }, String(user.stage + 1)));
};

const entry = (symbol, title, text, onclick) => h('button', { className: 'card check-link', onclick }, icon(symbol), h('span', null, h('b', null, title), h('br'), h('span', { className: 'muted' }, text)), icon('next'));
const themeName = (t) => (t ? books[t - 1]?.name.replace(' ', '\u00a0') ?? catName(t) : '');
const dailyTitle = (t) => (t ? `Tagesrunde: ${themeName(t)}` : 'Tagesrunde');
/** Montag bis Sonntag mit einem Kreis je Tag. says: was ein Zustand bedeutet; tap liefert bei antippbaren Tagen die Aktion. */
function weekRow(days, says, tap) {
  const now = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' });
  return h('ol', { className: 'week' }, days.map((x) => {
    const date = new Date(`${x.day}T12:00`);
    const inner = [h('span', { 'aria-hidden': 'true' }, date.toLocaleDateString('de-DE', { weekday: 'short' }).slice(0, 2)), h('i', { 'aria-hidden': 'true' }, x.state === 'missed' ? icon('redo') : ['done', 'late'].includes(x.state) && icon('tick'))];
    const label = `${date.toLocaleDateString('de-DE', { weekday: 'long' })}: ${says[x.state]}`;
    const onclick = tap?.(x);
    return h('li', { className: `${x.state}${x.day === now ? ' now' : ''}` }, onclick ? h('button', { 'aria-label': label, onclick }, inner) : h('span', { role: 'img', 'aria-label': label }, inner));
  }));
}
/** Bibellese dieser Woche; die ganze Karte führt zur Bibellese. */
function readingCard() {
  const { today, next, week, streak } = user.reading;
  const last = today.at(-1);
  const text = user.reading.plan ? planLine(user.reading.plan) : last ? `Heute gelesen: ${place({ book: last.book, from: last.chapter })}` : next ? `Weiter mit ${place({ book: next.book, from: next.chapter })}` : 'Was hast du heute gelesen?';
  if (!week) return entry('book', 'Bibellese', text, () => go('#/lesen')); // Datenbank noch ohne Update 21
  return h('a', { className: 'card daily reading', href: '#/lesen' },
    h('div', { className: 'foot' }, h('h2', null, 'Bibellese'), streak > 0 && h('span', { className: 'small muted' }, `${plural(streak, 'Tag', 'Tage')} in Folge`)),
    weekRow(week, { done: 'gelesen', none: 'nicht gelesen', open: 'heute noch offen', next: 'kommt noch' }),
    h('div', { className: 'head' }, icon('book'), h('span', { className: 'muted' }, text), icon('next')));
}
/** Die Woche mit allen Tagen und darunter die Runde von heute. Verpasste Tage dieser Woche lassen sich antippen und nachholen. */
function dailyCard() {
  const d = user.daily; // null, solange heute noch nicht begonnen
  const start = (day) => action(async () => { readingText = null; await startPlay('daily', day ? { day } : {}); });
  const says = { done: 'gespielt', late: 'nachgeholt', missed: 'nachholen', open: 'heute noch offen', next: 'kommt noch', none: 'vor deiner Anmeldung' };
  const week = weekRow(user.week, says, (x) => x.state === 'missed' && start(x.day));
  return h('section', { className: `card daily ${d?.done ? '' : 'open'}` },
    h('div', { className: 'foot' }, h('h2', null, 'Deine Woche'), user.streak > 0 && h('span', { className: 'small muted' }, `${plural(user.streak, 'Tag', 'Tage')} in Folge`)),
    week,
    h('button', { className: 'head', onclick: start() }, icon('sun'), h('span', null, h('b', null, dailyTitle(user.theme)), h('br'), h('span', { className: 'muted' }, !d ? '5 Fragen warten auf dich' : d.done ? `${d.correct} von ${d.of} richtig` : 'Angefangen. Spiel sie zu Ende!')),
      d?.done ? h('span', { className: 'ok' }, icon('tick')) : icon('next')));
}
/** Startet eine Runde; die erste Frage kommt gleich mit. */
let ready = null;
async function startPlay(kind, args = {}) {
  const { id, question } = await rpc('start_play', { p_kind: kind, p_args: args });
  ready = question.over ? null : { id, question };
  go(`#/${question.over ? 'spiel' : 'spielen'}/${id}`);
}
let again = () => startSolo({ level: '', chosen: [] }); // „Noch eine Runde“
let readingText = null; // Bibeltext der letzten Runde zur Bibellese
const startSolo = async (body) => { again = () => startSolo(body); readingText = null; await startPlay('solo', body); };
const startTraining = async () => { again = startTraining; readingText = null; await startPlay('training'); };
const startFar = async () => { again = startFar; readingText = null; await startPlay('far'); };
const startBook = async (nr) => { again = () => startBook(nr); readingText = null; await startPlay('book', { book: nr }); };
const startWrong = async () => { again = startWrong; readingText = null; await startPlay('wrong'); };
const startMarked = async () => { again = startMarked; readingText = null; await startPlay('marked'); };
const LEVELS = [['', 'Alle'], ['leicht', 'Leicht'], ['mittel', 'Mittel'], ['schwer', 'Schwer']];
// Die Schwierigkeit bleibt auf dem Gerät gemerkt, die Kategorien absichtlich nicht.
function lastLevel(value) {
  try { if (value === undefined) return localStorage.getItem('stufe') ?? ''; localStorage.setItem('stufe', value); } catch { /* ohne Speicher geht es auch */ }
  return '';
}
const soloView = () => {
  const saved = lastLevel();
  const level = LEVELS.some(([v]) => v === saved) ? saved : '';
  const chip = (value, text) => h('label', { cat: value }, h('input', { type: 'checkbox', name: 'category', value, checked: !value }), h('span', null, text));
  const list = h('div', { className: 'list', id: 'kategorien', hidden: true },
    h('div', { className: 'chips' }, chip('', 'Alle'), categories.map((c) => chip(c.id, c.name))),
    h('p', { className: 'small muted' }, 'Themen quer durch die Bibel'), h('div', { className: 'chips' }, topics.map((c) => chip(c.id, c.name))));
  const [all, ...boxes] = list.querySelectorAll('input');
  const chosen = () => boxes.filter((b) => b.checked).map((b) => b.value);
  const picked = h('span', { 'aria-live': 'polite' }, 'Alle Kategorien');
  list.addEventListener('change', (e) => {
    if (e.target === all) boxes.forEach((b) => { b.checked = false; });
    const ids = chosen();
    all.checked = !ids.length;
    picked.textContent = !ids.length ? 'Alle Kategorien' : ids.length === 1 ? catName(ids[0]) : `${ids.length} Kategorien`;
  });
  const pen = h('button', { type: 'button', className: 'pen', 'aria-label': 'Kategorien wählen', 'aria-expanded': 'false', 'aria-controls': 'kategorien', onclick: () => { list.hidden = !list.hidden; pen.setAttribute('aria-expanded', String(!list.hidden)); } }, icon('edit'));
  const { wrong, marked } = user.review;
  const train = (symbol, title, text, start, off) => h('button', { disabled: off, onclick: action(start) }, icon(symbol), h('b', null, title), h('small', null, text));
  const count = (n, none) => (n ? plural(n, 'Frage', 'Fragen') : none);
  return [
    h('h1', null, 'Allein spielen'),
    form({ className: 'card start' }, (v) => startSolo({ level: v.level, chosen: chosen() }),
      h('fieldset', { 'aria-label': 'Schwierigkeit' }, h('div', { className: 'chips seg' }, LEVELS.map(([value, text]) => h('label', null, h('input', { type: 'radio', name: 'level', value, checked: value === level, onchange: () => lastLevel(value) }), h('span', null, text))))),
      h('details', { className: 'hint' }, h('summary', null, 'Wie ergibt sich die Schwierigkeit?'),
        h('p', null, 'Aus den Antworten aller Spieler: Je mehr eine Frage falsch beantworten, desto schwerer wird sie eingestuft.'),
        h('p', null, 'Am Anfang ist die Stufe geschätzt. Nach je 3 Antworten wird sie neu berechnet. Von jedem Spieler zählt nur die erste Antwort.'),
        h('p', null, 'Schwerere Fragen bringen mehr Punkte. „Leicht“ enthält auch sehr leichte Fragen, „Schwer“ auch sehr schwere.')),
      h('div', { className: 'pick' }, icon('book'), picked, pen), list, 'error',
      h('button', { className: 'wide go' }, 'Los geht’s')),
    h('div', { className: 'card train' }, h('h2', null, 'Clever üben'), h('div', { className: 'three' },
      train('mix', 'Gemischt', 'mit Neuem', startTraining), train('cross', 'Falsche', count(wrong, 'keine offen'), startWrong, !wrong), train('bookmark', 'Gemerkte', count(marked, 'noch keine'), startMarked, !marked))),
    entry('steps', 'Wie weit kommst du?', user.far ? `Es wird immer schwerer. Dein Rekord: ${user.far}` : 'Es wird immer schwerer. Nach 3 Fehlern ist Schluss.', action(startFar)),
  ];
};

let filter = 'wrong';
async function reviewAnswersView() {
  const list = h('div');
  const buttons = [['wrong', 'Nicht gewusst'], ['marked', 'Gemerkt'], ['all', 'Alle']].map(([value, text]) => h('label', null,
    h('input', { type: 'radio', name: 'filter', checked: value === filter, onchange: () => { filter = value; load().catch((e) => toast(e.message)); } }), h('span', null, text)));
  const load = async () => {
    const mode = filter;
    const wrong = mode === 'wrong';
    const answers = await rpc('get_answers', { p_game: null, p_wrong: wrong, p_marked: mode === 'marked' });
    if (mode !== filter) return;
    const play = async () => { again = play; readingText = null; await startPlay('marked'); };
    list.replaceChildren(...(mode === 'marked' && answers.length ? [h('p', null, h('button', { className: 'wide go', onclick: action(play) }, 'Gemerkte Fragen spielen'))] : []), h('p', { className: 'small muted' }, mode === 'marked' ? (answers.length ? 'Deine gemerkten Fragen.' : 'Tippe unter einer Lösung auf „Merken“, dann findest du die Frage hier wieder.') : !answers.length ? (wrong ? 'Hier ist gerade nichts offen. Stark!' : 'Du hast noch keine Fragen beantwortet.')
      : wrong ? 'Sobald du eine Frage später richtig beantwortest, verschwindet sie hier. „Clever üben“ fragt sie an einem anderen Tag noch einmal ab.' : 'Deine letzten Fragen, die neuesten zuerst.'), ...answers.map(answerItem));
  };
  await load();
  return [h('h1', null, 'Deine Antworten'), h('div', { className: 'chips' }, buttons), list];
}

async function playView(id) {
  const q = ready && String(ready.id) === id ? ready.question : await rpc('next_question', { p_id: id });
  ready = null;
  if (q.missed) toast(q.missed === 1 ? 'Eine Frage ist inzwischen abgelaufen.' : `${q.missed} Fragen sind inzwischen abgelaufen.`);
  if (q.over) { location.replace(`#/spiel/${id}`); return null; }
  nav.hidden = true;

  const end = performance.now() + q.msLeft;
  const bar = h('i');
  // Läuft als Animation auf der Grafikeinheit und bleibt so auch bei wenig Rechenleistung flüssig.
  const run = bar.animate([{ transform: `scaleX(${q.msLeft / (q.seconds * 1000)})` }, { transform: 'scaleX(0)' }], { duration: Math.max(1, q.msLeft), fill: 'both' });
  const timer = h('div', { className: 'timer', role: 'timer', 'aria-label': `${q.seconds} Sekunden Zeit` }, bar);
  const worth = h('span', { className: 'worth', 'aria-hidden': 'true' });
  const after = h('div', { 'aria-live': 'polite' });
  const level = h('span', null, strength(q.difficulty));
  let sent = false;
  const far = q.mode === 'weit'; // „Wie weit kommst du?“
  const answer = async (optionId) => {
    if (sent) return;
    sent = true;
    stopReading();
    clearInterval(tick);
    run.pause();
    [...buttons, skip].forEach((b) => { if (b) b.disabled = true; });
    let r;
    try { r = await rpc('answer_question', { p_id: id, p_play: q.playId, p_option: optionId }); } catch (e) {
      after.replaceChildren(h('div', { className: 'card solution' }, h('p', { className: 'error' }, e.message), h('button', { className: 'wide', onclick: render }, 'Erneut versuchen')));
      return;
    }
    buttons.forEach((b, i) => {
      const o = q.options[i].id;
      if (o === r.correctOptionId) { b.classList.add('right'); b.append(h('span', { 'aria-label': 'richtig' }, '✓')); }
      else if (o === optionId) { b.classList.add('wrong'); b.append(h('span', { 'aria-label': 'falsch' }, '✗')); }
    });
    const late = !r.skipped && (optionId == null || r.late);
    if (skip) skip.remove();
    level.replaceChildren(strength(r.difficulty)); // nach der Antwort neu berechnet
    if (far) showMistakes(r.mistakes); else steps[q.nr - 1].className = r.correct ? 'right' : late || r.skipped ? 'none' : 'wrong';
    const last = far ? r.over : q.nr >= q.of;
    if (last) ahead = { id, data: loadGame(id, q.mode) }; // Ergebnis schon holen, solange die Lösung zu sehen ist
    ahead?.data.catch(() => {});
    const next = h('button', { className: 'wide', onclick: () => {
      next.disabled = true;
      if (last) location.replace(`#/spiel/${id}`); else render({ next: true });
    } }, last ? 'Zum Ergebnis' : 'Nächste Frage');
    after.replaceChildren(h('section', { className: 'card solution' },
      h('h2', { className: 'verdict' }, r.skipped ? 'Übersprungen' : late ? 'Die Zeit ist um' : r.correct ? 'Richtig!' : 'Leider falsch', r.points > 0 && h('span', { className: 'plus' }, `+${plural(r.points, 'Punkt', 'Punkte')}`)),
      (late || r.skipped) && h('p', { className: 'muted' }, far ? 'Das zählt hier als Fehler, ändert aber die Schwierigkeit der Frage nicht.' : 'Das zählt nicht als falsch und ändert die Schwierigkeit nicht.'),
      r.correct && !r.points && h('p', { className: 'muted' }, r.own ? 'Für eigene Fragen gibt es keine Punkte.' : 'Diese Frage hattest du heute schon, deshalb gibt es keine Punkte.'),
      r.goalReached && h('p', { className: 'notice' }, h('b', null, 'Für heute geschafft!'), ' 5 Punkte extra für dich.'),
      r.medal && h('p', { className: 'notice' }, h('b', null, `${MEDALS[r.medal]} für ${books[r.book - 1].name}!`), ' Zu sehen im Profil unter „Bücher meistern“.'),
      r.newStage && h('p', { className: 'notice' }, h('b', null, `Du hast Stufe ${r.newStage} erreicht!`)),
      verses(r), r.explanation && h('p', null, r.explanation),
      authorLine(r.author, r.percent),
      next, h('div', { className: 'row actions' }, !r.own && like(r), bookmark(r), report(r.questionId))));
    next.focus({ preventScroll: true });
    fit();
  };
  // Frage, alle Antworten und Lösung sollen zusammen auf den Bildschirm passen. Dafür werden nur Abstände enger,
  // die Schrift bleibt gleich. Reicht das nicht, rollt die Seite zur Lösung.
  const fit = () => {
    const full = () => roll.scrollHeight > roll.clientHeight;
    page.className = 'play solved';
    if (full()) page.classList.add('close');
    if (!full()) return roll.scrollTo(0, 0);
    after.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  };
  // Verlauf der Runde: ein Strich je Frage
  const steps = far ? [1, 2, 3].map(() => h('i')) : Array.from({ length: q.of }, (_, i) => h('i', { className: i === q.nr - 1 ? 'now' : { true: 'right', false: 'wrong', null: '' }[q.marks[i]] ?? 'none' }));
  const mistakes = h('span', { className: 'mistakes' });
  const showMistakes = (n) => { mistakes.textContent = `Fehler: ${n}/3`; steps.forEach((el, i) => { el.className = i < n ? 'wrong' : ''; }); };
  if (far) showMistakes(q.mistakes);
  const skip = q.kind === 'solo' && !q.mode && h('button', { className: 'link skip', onclick: () => answer(0) }, 'Überspringen');
  const buttons = q.options.map((o) => h('button', { className: 'answer', onclick: () => answer(o.id) }, h('span', null, o.text)));
  const draw = () => {
    const left = Math.max(0, end - performance.now());
    timer.classList.toggle('low', left < 8000);
    // Gleiche Rechnung wie in der Datenbank (quiz.close_play), hier nur zur Anzeige.
    const text = q.worth > 0 ? plural(Math.max(1, Math.round(q.worth * (1 + Math.min(1, left / 1000 / (q.seconds - 3))))), 'Punkt', 'Punkte') : '';
    if (worth.textContent !== text) worth.textContent = text;
    if (!left) answer(null);
  };
  const tick = setInterval(draw, 200);
  if (q.msLeft > 0) draw();
  let active = true; // solange diese Frage zu sehen ist
  cleanup.push(() => { active = false; clearInterval(tick); stopReading(); });

  const readAll = () => { if (!read([q.text, ...q.options.map((o) => o.text)])) { setReading(false); showReading(); toast('Auf diesem Gerät fehlt eine deutsche Stimme zum Vorlesen.'); } };
  const reader = canRead && h('button', { className: 'reader', onclick: () => { setReading(!reads()); showReading(); if (!reads()) stopReading(); else if (!sent) readAll(); }, 'aria-label': 'Vorlesen' }, icon('sound'));
  const showReading = () => reader.setAttribute('aria-pressed', String(reads()));
  if (reader) showReading();
  if (reads()) setTimeout(() => { if (active && !sent && reads()) readAll(); }, 300);

  const leave = async () => {
    const duel = q.kind === 'duel';
    if (far) {
      if (!await ask('Durchgang beenden? Deine richtigen Antworten bis hier zählen.', 'Beenden', 'Weiterspielen')) return;
      // Nach dem dritten Fehler ist er schon beendet.
      try { await rpc('give_up', { p_id: id }); } catch { /* schon beendet */ }
      go(`#/spiel/${id}`);
      return;
    }
    if (!sent && !await ask(duel || q.mode === 'tag' ? 'Runde unterbrechen? Du kannst später weiterspielen, aber die Zeit für diese Frage läuft weiter.' : 'Runde beenden? Die übrigen Fragen verfallen.', duel || q.mode === 'tag' ? 'Unterbrechen' : 'Beenden', 'Weiterspielen')) return;
    go(duel ? `#/spiel/${id}` : '#/');
  };
  const page = h('div', { className: 'play' },
    h('div', { className: 'qtop' }, h('button', { className: 'back', onclick: leave }, icon('close'), q.kind === 'duel' || q.mode === 'tag' ? 'Runde unterbrechen' : far ? 'Beenden' : 'Runde beenden'), reader),
    h('div', { cat: q.category },
      h('div', { className: 'question' },
        h('div', { className: 'qhead' }, h('span', null, far ? `Frage ${q.nr}` : `Frage ${q.nr} von ${q.of}`), far && mistakes, level),
        h('div', { className: 'track', 'aria-hidden': 'true' }, steps),
        h('h1', null, q.text), worth, timer),
      h('div', { className: 'answers' }, buttons, skip)),
    after);
  return page;
}
/** Merken und wieder lösen; gemerkte Fragen stehen unter „Deine Antworten“. */
function bookmark(a) {
  const text = h('span');
  const button = h('button', { className: 'link like', onclick: async () => {
    a.marked = !a.marked;
    draw();
    button.disabled = true;
    ahead = null; // das vorab geholte Ergebnis kennt die Änderung nicht
    try { await rpc('set_bookmark', { p_question: a.questionId, p_on: a.marked }); } catch (e) { a.marked = !a.marked; draw(); toast(e.message); }
    button.disabled = false;
  } }, icon('bookmark'), text);
  const draw = () => { text.textContent = a.marked ? 'Gemerkt' : 'Merken'; button.classList.toggle('kept', a.marked); button.setAttribute('aria-pressed', String(a.marked)); };
  draw();
  return button;
}
function like(r) {
  const button = h('button', { className: 'link like', disabled: r.liked, onclick: async () => {
    button.disabled = true;
    try { await rpc('like_question', { p_id: r.questionId }); button.lastChild.textContent = 'Danke fürs Lob!'; button.classList.add('done'); } catch (e) { toast(e.message); button.disabled = false; }
  } }, icon('heart'), h('span', null, r.liked ? 'Schon gelobt' : 'Gute Frage'));
  if (r.liked) button.classList.add('done');
  return button;
}
function report(questionId) {
  const box = h('div');
  const open = h('button', { className: 'link', onclick: () => {
    box.replaceChildren(form(null, async (v) => { await rpc('report_question', { p_id: questionId, p_reason: v.reason }); box.replaceChildren(h('p', { className: 'muted' }, 'Danke, wir schauen uns die Frage an.')); },
      h('label', null, 'Was stimmt nicht?', h('input', { name: 'reason', required: true, minLength: 5, maxLength: 300 })), 'error', h('p', null, h('button', { className: 'plain' }, 'Melden'))));
    box.querySelector('input').focus();
  } }, 'Fehler melden');
  box.append(open);
  return box;
}

let ahead = null; // vorab geholtes Ergebnis der Runde, die gerade zu Ende geht
/** Alles für die Ergebnisseite; mode spart bei besonderen Runden das Warten aufs Spiel. */
async function loadGame(id, mode) {
  const more = (m) => rpc(m === 'tag' ? 'get_daily' : 'get_far', { p_game: Number(id) });
  const early = mode ? more(mode) : null;
  early?.catch(() => {});
  const [g, answers] = await Promise.all([rpc('get_game', { p_id: id }), rpc('get_answers', { p_game: Number(id), p_wrong: false }), refreshUser()]);
  return { g, answers, extra: !g.done ? null : g.kind === 'duel' ? await rpc('get_friends') : g.mode ? await (early ?? more(g.mode)) : null };
}
async function gameView(id) {
  const first = ahead?.id === id ? ahead.data : null;
  ahead = null;
  const { g, answers, extra } = await (first?.catch(() => loadGame(id)) ?? loadGame(id));
  const open = (round) => (pos) => showAnswer(answers.find((a) => a.round === round && a.pos === pos));
  if (g.kind === 'solo') {
    if (!g.done) { location.replace(`#/spielen/${id}`); return null; }
    if (g.mode) return (g.mode === 'tag' ? dailyResult : farResult)(g, answers, extra, open(0));
    return [h('div', { className: 'card big result' }, h('h1', null, g.mine === g.perRound ? 'Alles richtig!' : 'Geschafft!'),
      h('p', { className: 'points' }, `${g.mine}/${g.perRound}`), h('p', { className: 'muted' }, 'Fragen richtig beantwortet'), h('p', { className: 'plus' }, `+${plural(g.points, 'Punkt', 'Punkte')}`),
      h('div', { className: 'stack' }, marks(g.list[0].mine, g.perRound, 'Deine Antworten', open(0)),
        h('button', { className: 'wide go', onclick: action(() => again()) }, 'Noch eine Runde'),
        readingText && h('a', { className: 'btn wide plain', href: `#/frage/neu/${readingText.book}/${readingText.from}` }, 'Eigene Frage zum Text einreichen'), h('a', { className: 'btn wide plain', href: '#/' }, user.today >= user.goal ? 'Genug für heute' : 'Fertig'))),
      fold(`runde-${id}`, 'Fragen und Lösungen', String(answers.length), answers.map(answerItem))];
  }
  if (!g.done && !g.myTurn) poll(12000);
  const back = ['#/duelle', 'Duelle'];
  // Revanche geht nur unter Freunden; sonst kann man sich hier befreunden.
  const f = extra;
  const isFriend = f?.friends.some((x) => x.id === g.opponent.id);
  const sent = f?.outgoing.some((x) => x.id === g.opponent.id);
  const headline = g.done
    ? { won: 'Du hast gewonnen!', lost: `${g.opponent.name} gewinnt`, draw: 'Unentschieden' }[g.result]
    : g.phase === 'choose' && g.myTurn ? 'Wähle eine Kategorie' : g.myTurn ? 'Du bist dran' : `Warte auf ${g.opponent.name}`;
  return Object.assign([
    h('div', { className: 'card big' },
      h('div', { className: 'versus' }, h('div', null, avatar(user.name, false, user.id), h('b', null, user.name)), h('span', { className: 'score' }, `${g.mine} : ${g.theirs}`), h('div', null, avatar(g.opponent.name, true, g.opponent.id), h('b', null, g.opponent.name))),
      h('h1', { className: 'headline' }, headline),
      g.points > 0 && h('p', { className: 'plus' }, `+${plural(g.points, 'Punkt', 'Punkte')} durch richtige Antworten`),
      g.done && g.forfeited && h('p', { className: 'muted' }, 'Das Duell wurde aufgegeben oder nach 7 Tagen ohne Zug beendet.'),
      g.done && isFriend && h('p', null, h('button', { className: 'wide go', onclick: action(() => startDuel(g.opponent.id)) }, 'Revanche')),
      g.done && !isFriend && g.opponent.name !== 'Gelöschtes Konto' && (sent ? h('p', { className: 'muted' }, 'Freundschaftsanfrage gesendet.')
        : h('p', null, h('button', { className: 'wide', onclick: action(async () => { await rpc('request_friend', { p_name: g.opponent.name }); await render(); }) }, `${g.opponent.name} als Freund hinzufügen`))),
      g.myTurn && g.phase === 'play' && h('p', null, h('a', { className: 'btn wide go', href: `#/spielen/${id}` }, `Runde ${g.round + 1} spielen`))),
    g.choices && h('div', { className: 'picks' }, g.choices.map((c) => h('button', { className: 'pick', cat: c, onclick: action(() => startPlay('category', { game: id, category: c })) }, catName(c)))),
    h('div', { className: 'card rounds' }, Array.from({ length: g.rounds }, (_, i) => {
      const r = g.list[i];
      return h('div', { className: 'round', cat: r?.category }, marks(r?.mine, g.perRound, 'Du', open(i)), h('span', { className: 'cat' }, r ? catName(r.category) : `Runde ${i + 1}`), marks(r?.theirs, g.perRound, g.opponent.name));
    })),
    answers.length > 0 && fold(`runde-${id}`, 'Fragen und Lösungen', String(answers.length), answers.map(answerItem)),
    !g.done && h('p', null, h('button', { className: 'link', onclick: action(async () => { if (await ask('Duell wirklich aufgeben? Dann gewinnt dein Gegner.', 'Aufgeben')) { await rpc('give_up', { p_id: id }); render(); } }) }, 'Duell aufgeben')),
  ], { back });
}
const solutions = (id, answers) => answers.length > 0 && fold(`runde-${id}`, 'Fragen und Lösungen', String(answers.length), answers.map(answerItem));
/** Liste der Freunde mit Platz; bei gleichem Wert derselbe Platz. Die ersten 10, dazu man selbst. */
const places = (list, value, text, more) => h('ol', { className: 'card board simple' }, list.filter((x, i) => i < 10 || x.id === user.id).map((x, i) => h('li', { className: `${x.id === user.id ? 'me' : ''}${i === 10 ? ' apart' : ''}` },
  h('div', null, h('span', { className: 'place' }, String(1 + list.filter((y) => value(y) > value(x)).length)), h('span', null, x.id === user.id ? 'Du' : x.name, more?.(x)), h('b', null, text(x))))));
function dailyResult(g, answers, d, open) {
  const others = d.list.filter((x) => x.id !== user.id);
  const behind = others.filter((x) => x.correct < g.mine).length;
  const text = !others.length ? null : behind === others.length ? (behind === 1 ? `Besser als ${others[0].name}!` : 'Besser als alle deine Freunde!') : behind ? `Besser als ${plural(behind, 'Freund', 'deiner Freunde')}.` : others.every((x) => x.correct === g.mine) ? 'Gleichstand!' : null;
  return [h('h1', null, dailyTitle(d.theme)), h('p', { className: 'muted' }, new Date(`${d.day}T12:00`).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' })),
    h('div', { className: 'card big result' }, h('p', { className: 'points' }, `${g.mine} von ${g.perRound}`), text && h('p', null, text), g.points > 0 && h('p', { className: 'plus' }, `+${plural(g.points, 'Punkt', 'Punkte')}`),
      h('div', { className: 'stack' }, marks(g.list[0].mine, g.perRound, 'Deine Antworten', open), h('a', { className: 'btn wide go', href: '#/' }, 'Fertig'))),
    others.length + d.waiting.length > 0 ? [h('h2', null, 'Deine Freunde'),
      others.length > 0 && places(d.list, (x) => x.correct, (x) => `${x.correct} von ${g.perRound}`, (x) => h('span', { className: 'track', 'aria-hidden': 'true' }, x.marks.map((m) => h('i', { className: m === true ? 'right' : '' })))),
      d.waiting.length > 0 && h('p', { className: 'small muted' }, d.waiting.length > 3 ? `${d.waiting.length} Freunde haben` : `${d.waiting.join(', ').replace(/, ([^,]*)$/, ' und $1')} ${d.waiting.length > 1 ? 'haben' : 'hat'}`, d.today ? ' heute noch nicht gespielt.' : ' an diesem Tag nicht gespielt.')]
      : inviteCard(),
    d.today && h('p', { className: 'small muted' }, 'Morgen gibt es 5 neue Fragen.'),
    solutions(g.id, answers)];
}
function farResult(g, answers, f) {
  const hardest = Math.max(...answers.filter((a) => a.correct).map((a) => a.difficulty));
  const best = f.list.find((x) => x.id === user.id)?.record ?? 0;
  const next = f.list.filter((x) => x.record > best).at(-1); // der Nächste vor dir
  return [h('h1', null, 'Wie weit kommst du?'),
    h('div', { className: 'card big result' }, h('p', { className: 'muted' }, 'Richtige Antworten'), h('p', { className: 'points' }, String(g.mine)),
      h('p', null, g.mine > f.before ? [h('b', null, f.before ? 'Neuer Rekord!' : 'Dein erster Rekord!'), f.before > 0 && ` Bisher waren es ${f.before}.`] : `Dein Rekord: ${best}`),
      g.mine > 0 && h('div', { className: 'reached small muted' }, 'Schwerste gewusste Frage:', strength(hardest)),
      g.points > 0 && h('p', { className: 'plus' }, `+${plural(g.points, 'Punkt', 'Punkte')}`),
      h('div', { className: 'stack' }, h('button', { className: 'wide go', onclick: action(startFar) }, 'Nochmal versuchen'), h('a', { className: 'btn wide plain', href: '#/' }, 'Fertig'))),
    f.list.some((x) => x.id !== user.id) && [h('h2', null, 'Rekorde deiner Freunde'), places(f.list, (x) => x.record, (x) => String(x.record)),
      next && h('p', { className: 'small muted' }, `Noch ${next.record - best + 1}, dann bist du vor ${next.name}.`)],
    solutions(g.id, answers)];
}
const startDuel = async (opponentId) => go(`#/spiel/${await rpc('start_duel', { p_opponent: opponentId })}`);

// ---------- Bibellese ----------
const place = (t) => `${books[t.book - 1].name} ${t.from}${t.to > t.from ? `–${t.to}` : ''}`;
/** Alle Bücher als Kacheln, je voller desto mehr gelesen; ein Tippen zeigt die Kapitel des Buches. */
function readingMap(open) {
  const el = h('div', { className: 'map' });
  let read = {};
  const PER_ROW = 6;
  const has = (b) => read[b.nr]?.length ?? 0;
  const draw = () => el.replaceChildren(...categories.map((c) => {
    const list = books.filter((b) => b.category === c.id);
    const tiles = list.map((b) => h('button', { className: `book${has(b) === b.verses.length ? ' full' : ''}`, 'aria-expanded': String(open === b.nr), 'aria-label': `${b.name}: ${has(b)} von ${b.verses.length} Kapiteln gelesen`,
      onclick: () => { open = open === b.nr ? 0 : b.nr; draw(); el.querySelector('[aria-expanded=true]')?.focus(); } },
      b.short, h('i', null, h('i', { style: `width: ${(100 * has(b)) / b.verses.length}%` }))));
    const at = list.findIndex((b) => b.nr === open);
    if (at >= 0) {
      const b = list[at];
      tiles.splice(Math.min(tiles.length, (Math.floor(at / PER_ROW) + 1) * PER_ROW), 0, h('div', { className: 'chapters' },
        h('div', { className: 'row' }, h('b', null, b.name), h('span', { className: 'muted' }, `${has(b)} von ${b.verses.length}`)),
        h('ol', null, b.verses.map((_, i) => { const done = read[b.nr]?.includes(i + 1); return h('li', { className: done ? 'done' : '', 'aria-label': `Kapitel ${i + 1}${done ? ', gelesen' : ''}` }, String(i + 1)); }))));
    }
    return h('section', { cat: c.id }, h('h3', null, c.name), h('div', { className: 'shelf' }, tiles));
  }));
  return { el, show: (nr) => { open = nr; draw(); }, load: async () => { read = await rpc('get_readings'); draw(); } };
}
/** Angestoßenes Zurücksetzen: bis zum Ablauf sichtbar, bei der Bibellese mit Weg zum Profil, dort mit dem Knopf zum Bestätigen. */
function resetNotice(left, done, button) {
  const timer = setTimeout(() => done(0), left * 1000);
  cleanup.push(() => clearTimeout(timer));
  const until = new Date(Date.now() + left * 1000).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
  return h('div', { className: 'notice' }, h('p', null, h('b', null, 'Bibellese zurücksetzen?'), h('br'), `Noch ist nichts entfernt. Bestätige es bis ${until} Uhr${button.href ? ' in deinem Profil' : ''}, sonst bleibt alles, wie es ist.`),
    h('div', { className: 'row' }, h('button', { className: 'link', onclick: action(async () => { clearTimeout(timer); done(await rpc('ask_reset', { p_on: false })); }) }, 'Abbrechen'), button));
}
const dayMonth = (t) => new Date(t).toLocaleDateString('de-DE', { day: 'numeric', month: 'long' });
let chosenText = null;
let readMode; // 'free' oder 'plan'
async function readingView() {
  let info = user.reading;
  // Gleich zeigen, was bekannt ist, und nur bei Änderungen (neuer Tag, anderes Gerät) noch einmal zeichnen.
  let shown = true;
  cleanup.push(() => { shown = false; });
  const known = info;
  fresh?.then(() => { if (shown && info === known && user && JSON.stringify(user.reading) !== JSON.stringify(known)) { fresh = null; render({ quiet: true }); } });
  const start = info.today.at(-1) ?? info.next ?? { book: 43, chapter: 1 };
  const text = chosenText ?? { book: start.book, from: start.chapter, to: start.chapter };
  const numbers = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => h('option', { value: a + i }, String(a + i)));
  const book = h('select', null, books.map((b) => h('option', { value: b.nr }, b.name)));
  const [from, to] = [h('select'), h('select')];
  const box = h('div', { className: 'stack', 'aria-live': 'polite' });
  const facts = h('div');
  const map = readingMap(text.book);
  const all = books.reduce((n, b) => n + b.verses.length, 0);
  const reset = h('div');
  const drawReset = (left) => reset.replaceChildren(left ? resetNotice(left, drawReset, h('a', { className: 'btn', href: '#/profil' }, 'Zum Profil'))
    : h('p', { className: 'center' }, h('button', { className: 'link', onclick: action(async () => {
      if (await ask(`Bibellese zurücksetzen? ${info.chapters === 1 ? 'Dein abgehaktes Kapitel wird' : `Alle ${num(info.chapters)} abgehakten Kapitel werden`} entfernt, auch deine Lese-Serie und die Auszeichnung „Bibelleser“ beginnen von vorn. Dein Leseplan bleibt. Zur Sicherheit musst du das danach noch in deinem Profil bestätigen. 7 Tage lang kannst du es wiederherstellen.`, 'Weiter')) { drawReset(await rpc('ask_reset', { p_on: true })); reset.scrollIntoView({ block: 'center' }); }
    }) }, 'Bibellese zurücksetzen')));
  const undo = h('div');
  const loadUndo = async () => {
    const gone = await rpc('get_removed');
    undo.replaceChildren(...gone ? [h('p', { className: 'center' }, h('button', { className: 'link', onclick: action(async () => {
      if (!await ask(`${gone.chapters === 1 ? 'Ein Kapitel kommt' : `${num(gone.chapters)} Kapitel kommen`} zurück, die du am ${dayMonth(gone.at)} zurückgesetzt hast. Was du seitdem abgehakt hast, bleibt.`, 'Zurückholen')) return;
      info = await rpc('restore_readings'); user.reading = info;
      toast('Deine Bibellese ist wieder da.');
      await Promise.all([load(), map.load(), loadUndo()]);
    }) }, 'Bibellese wiederherstellen'), h('br'), h('span', { className: 'small muted' }, `Möglich bis ${dayMonth(gone.until)}`))] : []);
  };
  let nr = 0;
  const load = async () => {
    const mine = ++nr;
    chosenText = { ...text };
    const args = { p_book: text.book, p_from: text.from, p_to: text.to };
    const chosen = Array.from({ length: text.to - text.from + 1 }, (_, i) => text.from + i);
    const read = chosen.every((c) => info.today.some((t) => t.book === text.book && t.chapter === c));
    facts.replaceChildren(h('div', { className: 'row' }, h('span', null, `${num(info.chapters)} von ${num(all)} Kapiteln`), info.streak > 0 && h('span', { className: 'muted' }, `Serie: ${plural(info.streak, 'Tag', 'Tage')}`)),
      h('progress', { max: all, value: info.chapters, 'aria-label': 'Gelesene Kapitel' }));
    reset.hidden = !info.chapters;
    let q;
    try { q = await rpc('reading_questions', args); } catch (e) { if (mine === nr) box.replaceChildren(h('p', { className: 'error' }, e.message)); return; }
    if (mine !== nr) return;
    const play = async () => { again = play; readingText = { ...text }; await startPlay('reading', text); };
    box.replaceChildren(
      h('button', { className: `wide ${read ? 'plain' : 'go'}`, disabled: read, onclick: action(async () => { info = await rpc('save_reading', args); user.reading = info; toast(`${place(text)} ist abgehakt.`); map.show(text.book); await Promise.all([load(), map.load()]); }) }, read ? '✓ Heute gelesen' : 'Als gelesen abhaken'),
      q.total ? h('button', { className: `wide ${read ? 'go' : ''}`, onclick: action(play) }, plural(q.total, 'Frage', 'Fragen'), ' zum Text beantworten') : h('p', { className: 'notice' }, 'Zu diesem Text gibt es noch keine Fragen. Weißt du eine?'),
      h('a', { className: 'btn wide plain', href: `#/frage/neu/${text.book}/${q.empty[0] ?? text.from}` }, 'Eigene Frage einreichen'),
      h('p', { className: 'small muted' }, [q.total && (q.fresh === q.total ? 'Alles neu für dich.' : q.fresh ? `Davon neu für dich: ${q.fresh}.` : 'Du kennst alle Fragen zu diesem Text schon.'),
        q.empty.length && `Für die erste Frage zu ${books[text.book - 1].name} ${q.empty.slice(0, 5).join(', ')}${q.empty.length > 5 ? ' …' : ''} gibt es 5 Punkte extra.`].filter(Boolean).join(' ')));
  };
  const fill = () => {
    const n = books[text.book - 1].verses.length;
    text.from = Math.min(text.from, n);
    text.to = Math.max(text.from, Math.min(text.to, n, text.from + 29));
    book.value = text.book;
    from.replaceChildren(...numbers(1, n)); from.value = text.from;
    to.replaceChildren(...numbers(text.from, Math.min(n, text.from + 29))); to.value = text.to;
    load();
  };
  book.onchange = () => { Object.assign(text, { book: Number(book.value), from: 1, to: 1 }); map.show(text.book); fill(); };
  from.onchange = () => { text.from = Number(from.value); text.to = text.from; fill(); };
  to.onchange = () => { text.to = Number(to.value); load(); };
  fill();
  const [left] = await Promise.all([rpc('reset_left'), map.load(), loadUndo()]);
  drawReset(left);
  const free = h('div', null, h('div', { className: 'card' }, h('div', { className: 'ref' }, h('label', null, 'Buch', book), h('label', null, 'Kapitel', from), h('label', null, 'bis', to)), box),
    h('h2', null, 'Das hast du gelesen'), h('div', { className: 'card' }, facts, map.el), undo, reset);
  const plan = h('div');
  const title = h('h1', null, 'Bibellese');
  let first;
  try { first = await rpc('get_plan'); } catch { return [title, free]; } // Datenbank noch ohne Update 24
  const changed = (reading, p) => {
    info = reading ?? { ...info, plan: p && { day: p.day, left: p.left, finished: p.finished, days: p.days } };
    user.reading = info;
    if (reading) { load(); map.load(); }
  };
  const playPlan = async (day, text) => { again = () => playPlan(day, text); readingText = text; await startPlay('plan', { day }); };
  plan.append(planView(first, changed, playPlan));
  const pickMode = (value) => { readMode = value; free.hidden = value !== 'free'; plan.hidden = value !== 'plan'; };
  pickMode(readMode ?? (first.day ? 'plan' : 'free'));
  return [title,
    h('div', { className: 'chips boards modes', role: 'group', 'aria-label': 'Art zu lesen' }, [['free', 'Frei lesen'], ['plan', 'Leseplan']].map(([value, text]) => h('label', null, h('input', { type: 'radio', name: 'mode', checked: value === readMode, onchange: () => pickMode(value) }), h('span', null, text)))),
    free, plan];
}

// ---------- Duelle ----------
let board = 'all';
async function duelsView() {
  const [duels, ranking] = await Promise.all([loadDuels(), rpc('get_ranking'), fresh]);
  poll(20000);
  const { arena } = duels;
  const search = async () => { const id = await rpc('start_random'); if (id) { toast('Gegner gefunden!'); go(`#/spiel/${id}`); } else await render(); };
  const list = h('ol', { className: 'card board' });
  // Antippen: laufendes Duell öffnen, Freunde vergleichen oder jemanden herausfordern.
  const meet = async (x) => {
    if (x.asked) {
      if (await ask(`${x.name} hat noch nicht geantwortet.`, 'Zurückziehen', 'Weiter warten')) { await rpc('challenge', { p_to: x.id, p_on: false }); await render(); }
      return;
    }
    if (!await ask(`${x.name} zum Duell herausfordern? Nach dem Annehmen geht es los.`, 'Herausfordern')) return;
    const id = await rpc('challenge', { p_to: x.id });
    if (id) { go(`#/spiel/${id}`); return; }
    toast(`${x.name} ist herausgefordert.`);
    await render();
  };
  const line = (x) => {
    const mine = x.id === user.id, game = duels.with(x.id);
    const inner = [h('span', { className: 'place' }, String(x.place)), avatar(x.name, !mine, x.id), h('span', null, x.name, x.asked && h('span', { className: 'small muted' }, ' · herausgefordert')), h('b', null, num(x.points)), mine ? h('i') : icon('next')];
    return mine ? h('div', null, inner) : game || x.friend ? h('a', { href: game ? `#/spiel/${game.id}` : `#/freund/${x.id}` }, inner) : h('button', { onclick: action(() => meet(x)) }, inner);
  };
  const since = h('p', { className: 'small muted since', 'aria-live': 'polite' });
  const boards = [['total', 'Insgesamt', 'Alle Punkte seit der Anmeldung'], ['all', 'Woche', 'Punkte seit Montag'], ['friends', 'Freunde', 'Du und deine Freunde, Punkte seit Montag']].filter(([value]) => ranking[value]);
  const draw = () => { since.textContent = boards.find(([value]) => value === board)[2]; list.replaceChildren(...ranking[board].map((x, i) => h('li', { className: `${x.id === user.id ? 'me' : ''}${i === 10 ? ' apart' : ''}` }, line(x)))); };
  draw();
  return [
    h('h1', null, 'Duelle'),
    duels.asked,
    arena.search
      ? h('div', { className: 'card friend' }, h('span', null, h('b', null, 'Gegner gesucht'), h('br'), h('span', { className: 'muted' }, arena.search === 'asked' ? 'Jemand ist gefragt. Nach dem Annehmen geht es los.' : 'Gerade ist niemand frei. Wir suchen weiter.')),
        h('button', { className: 'link', onclick: action(async () => { await rpc('cancel_random'); await render(); }) }, 'Abbrechen'))
      : h('p', null, h('button', { className: 'wide go', onclick: action(search) }, 'Zufälligen Gegner suchen')),
    duels.running, pushCard(render),
    h('a', { className: `card check-link ${arena.friendRequests ? 'turn' : ''}`, href: '#/freunde' }, icon('friends'), h('span', null, h('b', null, 'Freunde'), h('br'), h('span', { className: 'muted' }, arena.friendRequests ? plural(arena.friendRequests, 'neue Anfrage', 'neue Anfragen') : arena.goal ? (arena.goal.done ? 'Wochenziel geschafft!' : `Wochenziel: ${num(arena.goal.sum)} von ${num(arena.goal.target)} Fragen`) : 'Lade jemanden ein')), icon('next')),
    inviteCard(),
    h('h2', null, 'Rangliste'),
    h('div', { className: 'chips boards', role: 'group', 'aria-label': 'Rangliste' }, boards.map(([value, text]) => h('label', null, h('input', { type: 'radio', name: 'board', checked: value === board, onchange: () => { board = value; draw(); } }), h('span', null, text)))),
    since, list,
    !user.visible && h('p', { className: 'small muted' }, 'Andere sehen dich hier nicht. Das kannst du im Profil unter Konto ändern.'),
    duels.done(),
  ];
}

// ---------- Freunde ----------
async function shareInvite() {
  const url = `${backend.BASE}#/einladung/${user.inviteCode}`;
  if (navigator.share) {
    try { return await navigator.share({ title: 'Bibelquiz', text: `${user.name} fordert dich zum Bibelquiz heraus!`, url }); } catch (e) { if (e.name === 'AbortError') return; }
  }
  try { await navigator.clipboard.writeText(url); toast('Link kopiert. Schick ihn deinen Freunden!'); } catch { await ask(`Dein Einladungslink: ${url}`, 'Fertig'); }
}
/** Ein Tippen öffnet gleich das Teilen-Menü. */
const inviteCard = (count) => h('button', { className: 'card invite', onclick: action(shareInvite) }, icon('invite'),
  h('span', null, h('b', null, 'Freunde einladen'), h('br'), h('span', { className: 'small muted' }, 'Du bekommst 25 Punkte, neue Freunde 10.', count > 0 && ` Bisher: ${count}.`)), icon('next'));
async function friendsView() {
  const [f, duels] = await Promise.all([rpc('get_friends'), loadDuels(), fresh]);
  poll(20000);
  const act = (name, id) => action(async () => { await rpc(name, { p_id: id }); await render(); });
  const balance = (r) => (r.won + r.draw + r.lost ? ` · ${r.won > r.lost ? `du führst ${r.won}:${r.lost}` : r.won < r.lost ? `du liegst ${r.won}:${r.lost} zurück` : `Gleichstand ${r.won}:${r.lost}`}` : '');
  return [
    h('h1', null, 'Freunde'),
    f.incoming.length > 0 && [h('h2', null, 'Anfragen an dich'), f.incoming.map((x) => h('div', { className: 'card row turn' }, h('b', null, x.name),
      h('span', { className: 'row' }, h('button', { className: 'go', onclick: act('accept_friend', x.id) }, 'Annehmen'), h('button', { className: 'plain', onclick: act('remove_friend', x.id) }, 'Ablehnen'))))],
    inviteCard(f.invited?.count),
    goalCard(duels.arena.goal),
    f.friends.map((x) => h('div', { className: 'card friend' }, h('a', { className: 'friend', href: `#/freund/${x.id}` }, avatar(x.name, true, x.id), h('span', null, h('b', null, x.name), h('br'), h('span', { className: 'small muted' }, `Stufe ${x.stage}${balance(x.record)}`))),
      duelButton(x.id, duels))),
    !f.friends.length && h('p', { className: 'muted' }, 'Mit Freunden kannst du dich jederzeit duellieren und vergleichen, wer gerade vorn liegt.'),
    fold('freunde', 'Per Name hinzufügen', '',
      form(null, async (v) => { await rpc('request_friend', { p_name: v.name }); await render(); toast('Anfrage gesendet.'); },
        h('label', { htmlFor: 'fname' }, 'Spielername'), h('div', { className: 'inline' }, h('input', { id: 'fname', name: 'name', required: true, autocapitalize: 'none' }), h('button', null, 'Anfragen')), 'error'),
      f.outgoing.length > 0 && h('p', { className: 'muted' }, `Noch nicht beantwortet: ${f.outgoing.map((x) => x.name).join(', ')}`)),
  ];
}
/** Gemeinsames Wochenziel mit allen Freunden. */
const goalCard = (g) => g && h('div', { className: 'card' }, h('div', { className: 'row' }, h('b', null, g.done ? 'Wochenziel geschafft!' : 'Euer Wochenziel'), h('span', { className: 'muted' }, `${num(g.sum)} von ${num(g.target)} Fragen`)),
  h('progress', { max: g.target, value: Math.min(g.sum, g.target), 'aria-label': 'Gemeinsames Wochenziel' }),
  g.team.length > 0 && h('p', { className: 'small' }, g.team.slice(0, 5).map((x) => `${x.id === user.id ? 'Du' : x.name} ${num(x.count)}`).join(' · ')),
  h('p', { className: 'small muted' }, g.done ? `Du hast dafür ${g.points} Punkte bekommen. Am Montag geht es neu los.` : g.mine < g.minimum ? `Schafft ihr es bis Sonntag, bekommst du ${g.points} Punkte. Dafür brauchst du selbst mindestens ${g.minimum} Fragen.` : `Schafft ihr es bis Sonntag, bekommst du ${g.points} Punkte.`));
const duelButton = (id, duels, cls = '') => { const g = duels.with(id); return g ? h('a', { className: `btn ${cls} ${g.myTurn ? 'go' : 'plain'}`, href: `#/spiel/${g.id}` }, 'Zum Duell') : h('button', { className: cls, onclick: action(() => startDuel(id)) }, cls ? 'Duell starten' : 'Duell'); };
/** Du und ein Freund im Vergleich; der bessere Wert ist fett. */
async function friendView(id) {
  const [x, duels] = await Promise.all([rpc('get_friend', { p_id: id }), loadDuels()]);
  const quote = (g) => (g?.answered ? Math.round((100 * g.correct) / g.answered) : null);
  // Name, Wert, Einheit, kleiner ist besser. Verglichen wird nur, wenn beide einen Wert haben.
  const rows = [['Stufe', (p) => p.stage], ['Punkte', (p) => p.points], ['Tage in Serie', (p) => p.streak], ['Richtig beantwortet', quote, ' %']];
  const cell = (a, b, unit = '', less = false) => h('td', { className: a != null && b != null && (less ? a < b : a > b) ? 'ahead' : '' }, a == null ? '–' : `${num(a)}${unit}`);
  const table = (title, list, from = x) => h('table', { className: 'compare' }, h('thead', null, h('tr', null, h('th', null, title), h('th', { scope: 'col' }, 'Du'), h('th', { scope: 'col' }, x.name))),
    h('tbody', null, list.map(([name, get, unit, less]) => h('tr', null, h('th', { scope: 'row' }, name), cell(get(from.me), get(from.friend), unit, less), cell(get(from.friend), get(from.me), unit, less)))));
  const { won, draw, lost } = x.record;
  const played = won + draw + lost;
  const fights = [['Duelle gewonnen', (p) => p.won], ['Runden gewonnen', (p) => p.rounds], ['Richtige Antworten', (p) => p.correct], ['Trefferquote', quote, ' %'], ['Zeit je Antwort', (p) => p.seconds, ' s', true],
    ['Höchster Vorsprung', (p) => p.lead], ['Siege hintereinander', (p) => p.row]];
  return [
    h('div', { className: 'card big' },
      h('div', { className: 'versus' }, h('div', null, avatar(user.name, false, user.id), h('b', null, user.name)), h('span', { className: 'score' }, `${won} : ${lost}`), h('div', null, friendAvatar(x), h('b', null, x.name))),
      h('p', { className: 'muted center' }, played ? `${plural(played, 'Duell', 'Duelle')} gespielt${draw ? `, ${draw} unentschieden` : ''}` : 'Noch kein Duell beendet'),
      h('p', null, duelButton(x.id, duels, 'wide'))),
    played > 0 && h('div', { className: 'card' }, table('Eure Duelle', fights, x.duels),
      h('p', { className: 'small muted' }, `Zuletzt: ${x.duels.last.map((r) => ({ won: 'Sieg', lost: 'Niederlage', draw: 'Unentschieden' })[r]).join(' · ')}`)),
    duels.done(x.id),
    h('div', { className: 'card' }, table('Insgesamt', rows)),
    h('p', null, h('button', { className: 'link', onclick: action(async () => { if (await ask(`${x.name} aus deinen Freunden entfernen?`, 'Entfernen')) { await rpc('remove_friend', { p_id: x.id }); location.replace('#/freunde'); } }) }, 'Freund entfernen')),
  ];
}
function pendingInvite(code) {
  try {
    if (code === undefined) return localStorage.getItem('einladung');
    if (code) localStorage.setItem('einladung', code); else localStorage.removeItem('einladung');
  } catch { /* ohne Speicher geht es auch */ }
  return null;
}
/** Nach einer angenommenen Einladung am Smartphone oder Tablet: gleich zeigen, wie die App auf den Startbildschirm kommt. */
const welcomeView = () => [
  h('h1', null, 'Geschafft, du bist dabei!'),
  h('p', { className: 'muted' }, 'Hol dir das Bibelquiz jetzt noch auf deinen Startbildschirm. Dann findest du eure Duelle immer sofort wieder.'),
  installSteps(),
  h('p', null, h('a', { className: 'btn wide plain', href: '#/freunde' }, 'Weiter zum Duell')),
];
async function inviteView(code) {
  const name = await rpc('invite_name', { p_code: code });
  if (!name) { toast('Dieser Einladungslink ist ungültig.'); pendingInvite(null); location.replace('#/'); return null; }
  // Über die Bestätigungs-E-Mail hinweg merken, damit die Einladung danach weitergeht.
  pendingInvite(user ? null : code);
  if (!user) return authView(`${name} lädt dich ein. Leg ein Konto an, dann könnt ihr euch duellieren.`);
  if (code === user.inviteCode) { location.replace('#/freunde'); return null; }
  return [brand(`${name} lädt dich ein`, 'Werdet Freunde, dann könnt ihr euch duellieren.'),
    h('div', { className: 'card big stack' }, h('button', { className: 'wide go', onclick: action(async () => { const r = await rpc('accept_invite', { p_code: code }); toast(`Du und ${name} seid jetzt befreundet.${r?.bonus ? ` ${r.bonus} Punkte zum Start für dich!` : ''}`); location.replace(r?.bonus && canInstall() && !user.hasApp ? '#/willkommen' : '#/freunde'); }) }, 'Als Freund hinzufügen'),
      h('a', { className: 'btn wide plain', href: '#/' }, 'Nicht jetzt'))];
}

// ---------- Fragen ----------
const seen = new Set();
async function questionsView() {
  const [list] = await Promise.all([rpc('my_questions'), fresh]);
  const names = { pending: 'Wird geprüft', approved: 'Im Spiel', rejected: 'Zurückgegeben', retired: 'Nicht mehr im Spiel' };
  return [
    h('h1', null, 'Deine Fragen'),
    user.role !== 'user' && h('a', { className: `card check-link ${user.toReview ? 'turn' : ''}`, href: '#/pruefen' }, icon('check'), h('span', null, h('b', null, 'Fragen prüfen'), h('br'), h('span', { className: 'muted' }, user.toReview ? `${plural(user.toReview, 'Eintrag wartet', 'Einträge warten')} auf dich` : 'Alles geprüft')), icon('next')),
    h('p', null, h('a', { className: 'btn wide go', href: '#/frage/neu' }, 'Frage vorschlagen')),
    user.authorToday > 0 && h('p', { className: 'notice' }, 'Deine Fragen haben dir heute ', h('b', null, plural(user.authorToday, 'Punkt', 'Punkte')), ' gebracht.'),
    fold('regeln', 'So gibt es Punkte', '',
      h('ul', { className: 'rewards' }, [['+15', 'wenn deine Frage ins Spiel kommt'], ['+5', 'extra für die erste Frage zu einem Kapitel'], ['+1', 'jedes Mal, wenn jemand Neues sie beantwortet'], ['+1', 'für jedes Lob']].map(([p, t]) => h('li', null, h('b', null, p), t))),
      h('p', { className: 'small muted' }, 'Jede Frage wird einmal geprüft, bevor sie ins Spiel kommt.')),
    list.length > 0 && h('h2', null, 'Schon eingereicht'),
    [...list].sort((a, b) => (b.status === 'rejected') - (a.status === 'rejected')).map((q) => {
      const key = `frage-${q.id}`;
      // Zurückgegebene Fragen brauchen dich noch und sind deshalb gleich offen.
      if (q.status === 'rejected' && !seen.has(key)) { seen.add(key); opened.add(key); }
      return h('details', { className: 'card answered', open: opened.has(key), ontoggle: (e) => { if (e.target.open) opened.add(key); else opened.delete(key); } },
        h('summary', null, h('span', { className: `dot ${q.status}`, 'aria-hidden': 'true' }), h('span', null, q.text, h('br'), h('span', { className: 'small muted' }, `${names[q.status]} · ${passage(q).reference}`)), icon('down')),
        q.status === 'approved' && [difficulty(q), h('p', { className: 'small muted' }, q.answered ? `${q.correctCount} von ${q.answered} wussten es · ${q.likes} Lob · ${num(q.earned)} Punkte für dich` : `Noch nicht gespielt · ${num(q.earned)} Punkte für dich`)],
        q.reviewNote && h('p', { className: 'notice' }, q.reviewNote),
        ['pending', 'rejected'].includes(q.status) && h('div', { className: 'row' }, h('a', { href: `#/frage/${q.id}` }, 'Überarbeiten'),
          h('button', { className: 'link', onclick: action(async () => { if (await ask('Diese Frage löschen?', 'Löschen')) { await rpc('withdraw_question', { p_id: q.id }); await render(); } }) }, 'Löschen')));
    }),
  ];
}
/** Zeigt beim Schreiben, welche Fragen es schon gibt. check() prüft noch einmal und liefert die, die vermutlich dieselben sind. */
function similarQuestions(fields, skip) {
  const ref = (s) => passage(s).reference;
  const item = (s) => h('li', null, s.text ? `„${s.text}“` : 'Eine ähnliche Frage eines anderen Spielers', h('span', { className: 'small muted' }, ` ${ref(s).replaceAll(' ', '\u00a0')}${s.pending ? ' · wird gerade geprüft' : ''}`));
  let nr = 0, last = '', found = [];
  const load = async () => {
    const q = fields.read();
    if (!q.book && q.text.trim().length < 10) { fields.slot.replaceChildren(); last = ''; found = []; return []; }
    const key = JSON.stringify([q.text.trim(), q.book, q.chapter, q.verseFrom, q.verseTo]);
    if (key === last) return found.filter((s) => s.near);
    const mine = ++nr;
    const list = await rpc('similar_questions', { p_text: q.text, p_book: q.book || null, p_chapter: q.chapter || null, p_from: q.verseFrom || null, p_to: q.verseTo || null, p_skip: skip ?? null });
    if (mine === nr) {
      last = key; found = list;
      const near = list.filter((s) => s.near), rest = list.filter((s) => !s.near);
      const chapter = q.book && `${books[q.book - 1].name} ${q.chapter}`;
      fields.slot.replaceChildren(...[
        near.length > 0 && h('div', { className: 'notice alike' }, h('b', null, 'Gibt es deine Frage schon?'), h('ul', null, near.slice(0, 5).map(item))),
        rest.length > 0 && h('details', { className: 'hint' }, h('summary', null, `${near.length ? 'Weitere' : 'Schon vorhandene'} Fragen zu ${chapter} (${rest.length})`), h('ul', { className: 'alike' }, rest.map(item))),
        chapter && !list.length && h('p', { className: 'small muted' }, `Zu ${chapter} gibt es noch keine Frage.`)].filter(Boolean));
    }
    return list.filter((s) => s.near);
  };
  let timer;
  const later = () => { clearTimeout(timer); timer = setTimeout(() => load().catch(() => {}), 500); };
  cleanup.push(() => clearTimeout(timer));
  fields.el.addEventListener('input', later);
  fields.el.addEventListener('change', later);
  later();
  return load;
}
async function questionFormView(id, forBook, forChapter) {
  const q = id === 'neu' ? null : (await rpc('my_questions')).find((x) => x.id === Number(id));
  const fields = questionFields(q, forBook && books[forBook - 1]?.verses[forChapter - 1] ? { book: Number(forBook), chapter: Number(forChapter), verseFrom: 1, verseTo: 1 } : null);
  const check = similarQuestions(fields, q?.id);
  return [
    h('h1', null, q ? 'Frage überarbeiten' : 'Frage vorschlagen'),
    q?.reviewNote && h('p', { className: 'notice' }, q.reviewNote),
    form({ className: 'stack' }, async () => {
      const near = await check().catch(() => []); // ohne Antwort meldet das Absenden selbst den Fehler
      if (near.length && !await ask(`Diese Frage gibt es vielleicht schon: ${near[0].text ? `„${near[0].text}“` : 'Ein anderer Spieler hat eine ähnliche eingereicht, sie wird gerade geprüft.'} Möchtest du deine trotzdem einreichen?`, 'Trotzdem einreichen', 'Zurück')) return;
      await (q ? rpc('revise_question', { p_id: q.id, p_question: fields.read() }) : rpc('submit_question', { p_question: fields.read() }));
      toast('Danke! Deine Frage wird jetzt geprüft.');
      go('#/fragen');
    }, fields.el, h('p', { className: 'small muted' }, 'Bitte formuliere deine Frage selbst. Mit dem Absenden erlaubst du, dass sie dauerhaft im Quiz verwendet und bei Bedarf angepasst wird. Dein Spielername steht dann unter der Lösung.'), 'error', h('button', { className: 'wide go' }, 'Zur Prüfung senden')),
  ];
}
/** Zeigt eine Frage und verwandelt sie auf Wunsch in Eingabefelder; read() ist null, solange nichts bearbeitet wird. */
function editable(q, changed) {
  let fields = null;
  const body = h('div');
  const toggle = h('button', { type: 'button', className: 'link', onclick: () => { fields = fields ? null : questionFields(q); draw(); } });
  const draw = () => {
    toggle.textContent = fields ? 'Änderungen verwerfen' : 'Bearbeiten';
    body.replaceChildren(...(fields ? [fields.el] : [h('h3', null, q.text), optionList(q), verses(q), topicTags(q) || '', ...(q.explanation ? [h('p', null, q.explanation)] : [])]));
    changed?.(!!fields);
  };
  draw();
  return { body, toggle, read: () => fields?.read() ?? null };
}
/** Gemeldete Frage: Admins können alles daran ändern, das Prüf-Team kann sie bestätigen oder herausnehmen. */
function reportedCard(q, refresh) {
  const done = h('button', { value: 'ok' });
  const edit = editable(q, (open) => { done.className = open ? 'go' : 'plain'; done.textContent = open ? 'Änderungen speichern' : 'Frage ist in Ordnung'; });
  return h('article', { className: 'card' },
    q.reports.map((r) => h('p', { className: 'notice' }, r)),
    h('div', { className: 'row' }, h('span', { className: 'tag' }, `Von ${q.author}`), user.role === 'admin' && edit.toggle),
    edit.body,
    form(null, async (v, act) => {
      const changed = act === 'ok' && edit.read();
      if (changed) await rpc('edit_question', { p_id: q.id, p_question: changed });
      else await rpc('resolve_reports', { p_id: q.id, p_retire: act === 'retire' });
      toast(changed ? 'Frage ist geändert.' : act === 'retire' ? 'Frage ist aus dem Spiel.' : 'Meldung ist erledigt.');
      await refresh();
    }, 'error', h('p', { className: 'row' }, done, h('button', { className: 'danger', value: 'retire' }, 'Aus dem Spiel nehmen'))));
}
async function reviewView() {
  const refresh = async () => { await refreshUser(); await render(); };
  const [{ pending, reported }, faces] = await Promise.all([rpc('get_review'), user.role === 'admin' ? faceReview(refresh, fold) : null]);
  return [
    h('h1', null, 'Fragen prüfen'), faces?.[0],
    reported.length > 0 && [h('h2', null, 'Gemeldete Fragen'), reported.map((q) => reportedCard(q, refresh))],
    h('h2', null, pending.length ? `${plural(pending.length, 'neuer Vorschlag', 'neue Vorschläge')}` : faces?.[0] ? 'Keine neuen Fragen' : 'Alles geprüft'),
    pending.map((q) => {
      const own = q.authorId === user.id;
      if (own && user.role !== 'admin') return h('article', { className: 'card' }, h('h3', null, q.text), h('p', { className: 'muted' }, 'Deine eigene Frage prüft jemand anderes.'));
      const edit = editable(q);
      return h('article', { className: 'card' },
        h('div', { className: 'row' }, h('span', { className: 'tag' }, `Von ${q.author}`), edit.toggle),
        edit.body,
        q.similar.length > 0 && h('div', { className: 'notice small' }, 'Ähnliche Fragen oder zum selben Kapitel:', q.similar.map((s) => h('div', null, `„${s}“`))),
        form(null, async (v, act) => { await rpc('review_question', { p_id: q.id, p_action: act, p_note: v.note, p_question: edit.read() }); toast(act === 'approve' ? 'Frage ist im Spiel.' : 'Frage zurückgegeben.'); await refresh(); },
          h('label', null, 'Hinweis (nötig, wenn du zurückgibst)', h('input', { name: 'note', maxLength: 500 })), 'error',
          h('p', { className: 'row' }, h('button', { className: 'go', value: 'approve' }, 'Freigeben'), h('button', { className: 'plain', value: 'reject' }, 'Zurückgeben'))));
    }),
    faces?.[1],
  ];
}

// ---------- Profil ----------
const MEDALS = ['', 'Bronze', 'Silber', 'Gold'];
/** Alle Bücher als Kacheln in der Farbe der erreichten Stufe; ein Tippen zeigt den Weg zur nächsten. */
let openBook = 0;
async function masteryView() {
  const all = await rpc('get_mastery');
  let open = openBook;
  const el = h('div', { className: 'map medals' });
  const stars = (n) => '★'.repeat(n);
  const PER_ROW = 6;
  const draw = () => el.replaceChildren(...categories.map((c) => {
    const list = books.filter((b) => b.category === c.id);
    const tiles = list.map((b) => { const m = all[b.nr]; return h('button', { className: `book level-${m?.level ?? 0}`, 'aria-expanded': String(open === b.nr), 'aria-label': `${b.name}: ${m?.level ? MEDALS[m.level] : 'noch keine Stufe'}`,
      onclick: () => { open = openBook = open === b.nr ? 0 : b.nr; draw(); el.querySelector('[aria-expanded=true]')?.focus(); } }, b.short, m?.level > 0 && h('small', { 'aria-hidden': 'true' }, stars(m.level))); });
    const at = list.findIndex((b) => b.nr === open);
    if (at >= 0) {
      const b = list[at], m = all[b.nr];
      tiles.splice(Math.min(tiles.length, (Math.floor(at / PER_ROW) + 1) * PER_ROW), 0, h('div', { className: 'chapters' },
        h('div', { className: 'row' }, h('b', null, b.name), h('span', { className: 'muted' }, m?.level ? MEDALS[m.level] : '')),
        !m ? h('p', { className: 'muted' }, 'Dazu gibt es noch keine Fragen.') : [m.goal ? [h('progress', { max: m.goal, value: Math.min(m.known, m.goal), 'aria-label': `Bis ${MEDALS[m.level + 1]}` }),
          h('p', { className: 'small muted' }, `${m.known} von ${m.goal} Fragen bis ${MEDALS[m.level + 1]}`)] : h('p', { className: 'small muted' }, 'Gemeistert!'),
        h('button', { className: 'wide', onclick: action(() => startBook(b.nr)) }, 'Fragen zu diesem Buch spielen')]));
    }
    return h('section', null, h('h3', null, c.name), h('div', { className: 'shelf' }, tiles));
  }));
  draw();
  const count = (n) => Object.values(all).filter((m) => m.level === n).length;
  return [h('h1', null, 'Bücher meistern'), h('p', null, 'Weißt du in einem Buch verschiedene Fragen, steigst du dort auf. Was du erreicht hast, bleibt dir.'),
    h('ul', { className: 'legend medals' }, [1, 2, 3].map((n) => h('li', null, h('i', { className: `level-${n}` }), `${MEDALS[n]} ${stars(n)}`, h('b', null, String(count(n)))))),
    h('div', { className: 'card' }, el)];
}
const BADGES = [
  ['correct', 'Bibelkenner', (n) => `${n} Fragen gewusst`, [10, 100, 500]],
  ['books', 'Quer durch die Bibel', (n) => `Fragen aus ${n} Büchern gewusst`, [10, 30, 66]],
  ['read', 'Bibelleser', (n) => `${n} Kapitel gelesen`, [10, 260, 1189]],
  ['streak', 'Drangeblieben', (n) => `Serie von ${n} Tagen`, [3, 7, 30]],
  ['fast', 'Blitzschnell', (n) => `${n} Fragen in 5 Sekunden gewusst`, [5, 50, 200]],
  ['hard', 'Harte Nuss', (n) => `${n} schwere Fragen gewusst`, [5, 25, 100]],
  ['won', 'Duellstark', (n) => `${n === '1' ? '1 Duell' : `${n} Duelle`} gewonnen`, [1, 10, 50]],
  ['approved', 'Fragensteller', (n) => `${n === '1' ? '1 eigene Frage' : `${n} eigene Fragen`} im Spiel`, [1, 10, 50]],
  ['likes', 'Gern gespielt', (n) => `${n} Lob für deine Fragen`, [1, 25, 100]],
];
// ---------- Statistik ----------
const percent = (x) => (x?.answered ? `${Math.round((100 * x.correct) / x.answered)} %` : '–');
const figure = (value, text) => h('div', null, h('b', null, value), h('span', { className: 'small muted' }, text));
/** Lernstand als geteilter Balken: sicher, zum Üben, Rest offen. Die Zahlen stehen immer auch als Text dabei. */
const stateBar = (x) => h('div', { className: 'state', 'aria-hidden': 'true' }, [['safe', x.safe], ['practice', x.practice], ['', x.total - x.safe - x.practice]].map(([cls, n]) => n > 0 && h('i', { className: cls, style: `flex-grow: ${n}` })));
/** Zeilen mit Balken in einer Farbe; Länge im Vergleich zu max. */
const bars = (rows, max) => rows.map(([name, value, text]) => h('div', { className: 'progress' }, h('div', { className: 'row' }, h('span', null, name), h('b', null, text)), h('progress', { max: max || 1, value, 'aria-label': name })));
const POINTS = [['Fragen beantwortet', ['antwort']], ['Eigene Fragen', ['freigabe', 'neuland', 'gespielt', 'herz']], ['Duelle', ['sieg', 'remis', 'teilnahme']], ['Tages- und Wochenziele', ['tagesziel', 'wochenziel']], ['Fragen geprüft', ['pruefung']], ['Einladungen', ['einladung', 'willkommen']]];
async function statsView() {
  const s = await rpc('get_stats');
  if (!s.answered) return [h('h1', null, 'Statistik'), h('p', { className: 'muted' }, 'Sobald du die ersten Fragen beantwortet hast, siehst du hier, was schon sitzt.'), h('p', null, h('a', { className: 'btn wide go', href: '#/solo' }, 'Los geht’s'))];
  const week = { answered: s.week.reduce((n, d) => n + d.answered, 0), correct: s.week.reduce((n, d) => n + d.correct, 0) };
  const most = Math.max(...s.week.map((d) => d.answered), 1);
  const day = (d, style) => new Date(`${d}T12:00`).toLocaleDateString('de-DE', { weekday: style });
  // Anteil der sicheren an allen Fragen, wie der grüne Teil des Balkens; sinkt, wenn neue Fragen dazukommen.
  const known = (x) => (x.total ? x.safe / x.total : 0);
  const ranked = s.areas.filter((x) => x.answered >= 5).sort((a, b) => known(b) - known(a));
  // Die Zahlen stehen in den Abschnitten: sicher, zum Üben, noch offen.
  const parts = (x) => [['safe', x.safe, 'sicher'], ['practice', x.practice, 'zum Üben'], ['', x.total - x.safe - x.practice, 'noch offen']];
  const area = (x) => h('div', { className: 'progress' }, h('div', { className: 'row' }, h('span', null, catName(x.id)), h('b', null, `${Math.round(100 * known(x))} %`)),
    h('div', { className: 'state counted', role: 'img', 'aria-label': parts(x).map(([, n, text]) => `${n} ${text}`).join(', ') }, parts(x).map(([cls, n]) => n > 0 && h('i', { className: cls, style: `flex-grow: ${n}` }, String(n)))));
  const areaLegend = () => h('ul', { className: 'legend small' }, [['safe', 'sicher'], ['practice', 'zum Üben'], ['', 'noch offen']].map(([cls, text]) => h('li', null, h('i', { className: cls }), text)));
  const points = POINTS.map(([name, kinds]) => [name, kinds.reduce((n, k) => n + (s.points[k] ?? 0), 0)]).filter((x) => x[1] > 0).sort((a, b) => b[1] - a[1]);
  const duels = s.duels.won + s.duels.draw + s.duels.lost;
  return [
    h('h1', null, 'Statistik'),
    h('div', { className: 'card figures' }, figure(percent(s), 'richtig'), figure(num(s.answered), 'beantwortet'), figure(s.seconds == null ? '–' : `${num(s.seconds)} s`, 'je richtige Antwort'),
      figure(num(s.days), s.days === 1 ? 'Tag gespielt' : 'Tage gespielt'), figure(num(s.streak.best), 'längste Serie'), figure(num(s.chapters), 'Kapitel gelesen')),
    h('h2', null, 'Dein Lernstand'),
    h('div', { className: 'card' }, stateBar(s.state), h('ul', { className: 'legend' }, [['safe', s.state.safe, 'sicher'], ['practice', s.state.practice, 'zum Üben'], ['', s.state.total - s.state.safe - s.state.practice, 'noch offen']]
      .map(([cls, n, text]) => h('li', null, h('i', { className: cls }), h('b', null, num(n)), ` ${text}`))),
    h('p', { className: 'small muted' }, 'Hattest du eine Frage falsch, ist sie wieder sicher, wenn du sie an zwei verschiedenen Tagen weißt.'),
    s.state.practice > 0 && h('button', { className: 'wide', onclick: action(startTraining) }, 'Clever üben')),
    h('h2', null, 'Letzte 7 Tage'),
    h('div', { className: 'card' }, h('div', { className: 'days', role: 'list' }, s.week.map((d) => h('div', { role: 'listitem', 'aria-label': `${day(d.day, 'long')}: ${d.correct} von ${d.answered} richtig` },
      h('span', { className: 'small' }, d.answered ? String(d.answered) : ''), h('div', { className: 'column', style: `height: ${Math.round((100 * d.answered) / most)}px` }, d.answered > d.correct && h('i', { style: `flex-grow: ${d.answered - d.correct}` }), d.correct > 0 && h('i', { className: 'ok', style: `flex-grow: ${d.correct}` })),
      h('span', { className: 'small muted' }, day(d.day, 'short'))))),
    h('ul', { className: 'legend' }, h('li', null, h('i', { className: 'ok' }), 'richtig'), h('li', null, h('i', { className: 'bad' }), 'falsch')),
    h('p', { className: 'muted' }, week.answered ? `Diese 7 Tage: ${percent(week)} richtig${s.before.answered ? `, davor ${percent(s.before)}` : ''}.` : 'In den letzten 7 Tagen hast du nicht gespielt.')),
    h('h2', null, 'Bereiche und Themen'),
    ranked.length > 1 && h('p', null, 'Am stärksten: ', h('b', null, catName(ranked[0].id)), h('br'), 'Hier lohnt sich Üben: ', h('b', null, catName(ranked.at(-1).id))),
    fold('st-bereiche', 'Bereiche der Bibel', '', areaLegend(), s.areas.filter((x) => categories.some((c) => c.id === x.id)).map(area)),
    fold('st-themen', 'Themen', '', areaLegend(), s.areas.filter((x) => topics.some((c) => c.id === x.id)).map(area)),
    fold('st-stufen', 'Nach Schwierigkeit', '', bars([['Leicht', 'leicht'], ['Mittel', 'mittel'], ['Schwer', 'schwer']].map(([name, id]) => { const x = s.levels[id]; return [name, x ? Math.round((100 * x.correct) / x.answered) : 0, x ? `${percent(x)} von ${num(x.answered)}` : '–']; }), 100)),
    duels > 0 && fold('st-duelle', 'Duelle', `${s.duels.won} von ${duels} gewonnen`, h('p', { className: 'small muted' }, 'gewonnen · unentschieden · verloren'), s.opponents.map((o) => h('div', { className: 'row' }, h('span', null, o.name), h('b', null, `${o.won} · ${o.draw} · ${o.lost}`)))),
    points.length > 0 && fold('st-punkte', 'Woher deine Punkte kommen', '', bars(points.map(([name, n]) => [name, n, num(n)]), points[0][1])),
    s.timeout + s.skipped > 0 && h('p', { className: 'small muted' }, `Nicht mitgezählt: ${num(s.timeout)} abgelaufen, ${num(s.skipped)} übersprungen.`),
  ];
}
async function profileView() {
  const [b, team, left, push] = await Promise.all([rpc('get_badges'), user.role === 'admin' ? rpc('get_team') : null, rpc('reset_left'), loadPush(), fresh]);
  const named = () => { look.querySelector('summary .muted').textContent = lookName(); };
  const look = fold('aussehen', 'Aussehen', lookName(), colorPicker(named), h('h3', null, 'Hintergrund'), backgroundPicker(named), h('p', { className: 'small muted' }, 'Gilt auf diesem Gerät. „Automatisch“ richtet sich nach den Einstellungen deines Geräts.'));
  return [
    faceHead(user),
    left > 0 && resetNotice(left, () => render(), h('button', { className: 'danger', onclick: action(async () => { user.reading = await rpc('reset_readings'); toast('Zurückgesetzt. 7 Tage lang kannst du es bei der Bibellese wiederherstellen.'); await render(); }) }, 'Jetzt zurücksetzen')),
    h('div', { className: 'card today' }, h('span', { className: 'stage' }, h('b', null, String(user.stage)), 'Stufe'),
      h('div', null, h('div', { className: 'row' }, h('b', null, `${num(user.points)} Punkte`)),
        h('progress', { max: user.stageTo - user.stageFrom, value: user.points - user.stageFrom, 'aria-label': 'Fortschritt bis zur nächsten Stufe' }),
        h('p', { className: 'small muted' }, `Noch ${num(user.stageTo - user.points)} bis Stufe ${user.stage + 1}`)),
      h('div', { className: 'facts' }, h('p', { className: 'small muted' }, user.streak ? `${plural(user.streak, 'Tag', 'Tage')} in Folge gespielt. ` : 'Spiel die Tagesrunde oder 10 Fragen am Tag und starte eine Serie. ', user.streak && !user.rest ? 'Dein Ruhetag für diese Woche ist genutzt.' : 'Einmal pro Woche darfst du einen Tag aussetzen, ohne sie zu verlieren.'))),
    h('a', { className: 'card check-link', href: '#/statistik' }, icon('chart'), h('span', null, h('b', null, 'Statistik'), h('br'), h('span', { className: 'muted' }, 'Lernstand, Bereiche und Duelle')), icon('next')),
    h('a', { className: 'card check-link', href: '#/meistern' }, icon('medal'), h('span', null, h('b', null, 'Bücher meistern'), h('br'), h('span', { className: 'muted' }, 'Bronze, Silber und Gold sammeln')), icon('next')),
    h('a', { className: 'card check-link', href: '#/rueckblick' }, icon('bookmark'), h('span', null, h('b', null, 'Deine Antworten'), h('br'), h('span', { className: 'muted' }, 'Falsche und gemerkte Fragen')), icon('next')),
    fold('abzeichen', 'Abzeichen', `${BADGES.reduce((n, [key, , , steps]) => n + steps.filter((x) => b[key] >= x).length, 0)} von ${BADGES.length * 3}`, h('div', { className: 'badges' }, BADGES.map(([key, name, text, steps]) => {
      const got = steps.filter((n) => b[key] >= n).length;
      const goal = steps[got];
      return h('div', { className: `badge ${got ? 'got' : ''}` }, h('div', { className: 'pips', role: 'img', 'aria-label': `${got} von ${steps.length} erreicht` }, steps.map((_, i) => h('i', { className: i < got ? 'on' : '' }))),
        h('h3', null, name), h('p', { className: 'small muted' }, text(num(goal ?? steps.at(-1)))),
        goal ? [h('progress', { max: goal, value: b[key], 'aria-label': name }), h('span', { className: 'small' }, `${num(b[key])} von ${num(goal)}`)] : h('span', { className: 'small' }, 'Alles erreicht'));
    }))),
    team && fold('team', 'Prüf-Team', String(team.length),
      team.map((t) => h('div', { className: 'row' }, h('span', null, t.name, h('span', { className: 'muted' }, t.role === 'admin' ? ' (Admin)' : '')),
        t.role === 'reviewer' && h('button', { className: 'link', onclick: action(async () => { await rpc('set_reviewer', { p_name: t.name, p_reviewer: false }); await render(); }) }, 'Entfernen'))),
      form(null, async (v) => { await rpc('set_reviewer', { p_name: v.name, p_reviewer: true }); await render(); }, h('label', { htmlFor: 'rname' }, 'Spielername hinzufügen'), h('div', { className: 'inline' }, h('input', { id: 'rname', name: 'name', required: true, autocapitalize: 'none' }), h('button', null, 'Hinzufügen')), 'error')),
    canInstall() && h('p', null, h('a', { className: 'btn wide plain', href: '#/installieren' }, 'Als App aufs Gerät holen')),
    fold('mitteilungen', 'Mitteilungen', pushState(), pushSettings(push, user.role, render)),
    look,
    fold('konto', 'Konto', '', h('p', null, user.email),
      h('label', { className: 'check' }, h('input', { type: 'checkbox', checked: user.visible, onchange: async (e) => {
        const box = e.target;
        box.disabled = true;
        try { await rpc('set_visible', { p_on: box.checked }); user.visible = box.checked; } catch (err) { box.checked = !box.checked; toast(err.message); }
        box.disabled = false;
      } }), h('span', null, h('b', null, 'Für alle sichtbar'), h('br'), h('span', { className: 'small muted' }, 'In der Rangliste aller Spieler und als zufälliger Gegner'))),
      h('label', { className: 'check' }, h('input', { type: 'checkbox', checked: counting(), onchange: (e) => setCounting(e.target.checked) }), h('span', null, h('b', null, 'Beim Verbessern helfen'), h('br'), h('span', { className: 'small muted' }, 'Die App zählt mit, welche Knöpfe benutzt werden und wo Fehler auftreten. Dein Name wird dabei nicht gespeichert.'))),
      h('details', null, h('summary', null, 'E-Mail-Adresse ändern'),
      form(null, async (v) => { await backend.changeEmail(user.email, v); await render(); toast('Bitte bestätige die Änderung über die Links, die wir an beide Adressen geschickt haben.'); },
        h('label', null, 'Neue E-Mail-Adresse', h('input', { name: 'email', type: 'email', required: true, autocomplete: 'email' })),
        h('label', null, 'Passwort zur Bestätigung', h('input', { name: 'password', type: 'password', required: true, autocomplete: 'current-password' })), 'error', h('p', null, h('button', null, 'Speichern')))),
    h('details', null, h('summary', null, 'Konto löschen'),
      form(null, async (v) => { await backend.deleteAccount(user.email, v); await turnOff(); user = null; toast('Dein Konto wurde gelöscht.'); go('#/'); },
        h('p', null, 'Dein Name, deine E-Mail-Adresse, dein Zugang und deine Freundesliste werden gelöscht, laufende Duelle enden. Freigegebene Fragen bleiben ohne deinen Namen im Spiel.'),
        h('label', null, 'Passwort zur Bestätigung', h('input', { name: 'password', type: 'password', required: true, autocomplete: 'current-password' })), 'error', h('p', null, h('button', { className: 'danger' }, 'Endgültig löschen'))))),
    h('p', null, h('button', { className: 'plain wide', onclick: action(async () => { await turnOff(); await backend.logout(); user = null; go('#/'); }) }, 'Abmelden')),
  ];
}

// ---------- Navigation ----------
const PUBLIC = { '#/impressum': imprintView, '#/datenschutz': privacyView, '#/installieren': installView };
const HOME = ['#/', 'Startseite'];
// Adresse, Ansicht, Menüpunkt (0 Duelle, 1 Spielen, 2 Fragen, -1 keiner), wohin „Zurück“ führt
const ROUTES = [
  [/^#\/solo$/, soloView, 1, HOME], [/^#\/spielen\/(\d+)$/, playView, 1], [/^#\/spiel\/(\d+)$/, gameView, 1, HOME], [/^#\/rueckblick$/, reviewAnswersView, -1, ['#/profil', 'Profil']], [/^#\/lesen$/, readingView, 1, HOME],
  [/^#\/willkommen$/, welcomeView, -1], [/^#\/duelle$/, duelsView, 0], [/^#\/freunde$/, friendsView, 0, ['#/duelle', 'Duelle']], [/^#\/freund\/([\w-]+)$/, friendView, 0, ['#/freunde', 'Freunde']], [/^#\/fragen$/, questionsView, 2],
  [/^#\/frage\/(neu|\d+)$/, questionFormView, 2, ['#/fragen', 'Deine Fragen']], [/^#\/frage\/(neu)\/(\d+)\/(\d+)$/, questionFormView, 2, ['#/lesen', 'Bibellese']],
  [/^#\/profilbild$/, () => faceView(user, render), -1, ['#/profil', 'Profil']],
  [/^#\/pruefen$/, reviewView, 2, ['#/fragen', 'Deine Fragen']], [/^#\/profil$/, profileView, -1, HOME], [/^#\/meistern$/, masteryView, -1, ['#/profil', 'Profil']], [/^#\/statistik$/, statsView, -1, ['#/profil', 'Profil']],
];
// Die Leiste bleibt immer stehen; nur die Markierung gleitet zum gewählten Punkt.
const pill = h('i', { className: 'pill' });
const tabs = [['#/duelle', 'Duelle', 'friends'], ['#/', 'Spielen', 'play'], ['#/fragen', 'Fragen', 'question']].map(([href, name, symbol]) => {
  const count = h('span', { className: 'n', hidden: true });
  return { count, link: h('a', { href }, icon(symbol), name, count) };
});
nav.append(pill, ...tabs.map((t) => t.link));
function drawNav(active) {
  nav.hidden = !user;
  if (active >= 0) nav.style.setProperty('--at', active);
  pill.classList.toggle('off', active < 0);
  const counts = [(user?.myTurns ?? 0) + (user?.requests ?? 0), 0, user?.role !== 'user' && user?.toReview];
  if (user) badge(counts.reduce((n, c) => n + (c || 0), 0));
  tabs.forEach(({ link, count }, i) => {
    if (i === active) link.setAttribute('aria-current', 'page'); else link.removeAttribute('aria-current');
    count.hidden = !(counts[i] > 0);
    count.textContent = counts[i] > 0 ? String(counts[i]) : '';
  });
}
// Nicht aktualisieren, solange jemand etwas eintippt oder eine Rückfrage offen ist.
const busy = () => document.querySelector('dialog') || [...app.querySelectorAll('input:not([type=radio], [type=checkbox], [type=range]), textarea')].some((el) => el.value || el === document.activeElement);
function poll(ms) {
  const timer = setInterval(() => { if (!document.hidden && !busy()) render({ quiet: true }); }, ms);
  cleanup.push(() => clearInterval(timer));
}
const appear = () => { if (!matchMedia('(prefers-reduced-motion: reduce)').matches) app.animate([{ opacity: .3 }, { opacity: 1 }], { duration: 220, easing: 'ease-out' }); };
// Zuletzt gezeigte Hauptseiten: erscheinen beim Wechsel sofort und werden ausgetauscht, sobald neue Daten da sind.
const pages = new Map();
const TABS = ['#/', '#/duelle', '#/fragen', '#/profil'];
const KEEP = [...TABS, '#/statistik', '#/meistern'];
let shown = false; // war schon eine Seite zu sehen?
async function render(options) {
  let quiet = options?.quiet === true;
  const start = performance.now();
  let failed = false;
  const nr = ++current;
  cleanup.forEach((f) => f());
  cleanup = [];
  const hash = location.hash || '#/';
  document.body.classList.toggle('still', hash.startsWith('#/spielen')); // beim Antworten soll sich nichts bewegen
  const invite = hash.match(/^#\/einladung\/([\w-]+)$/);
  const found = ROUTES.map(([re, ...rest]) => [hash.match(re), ...rest]).find((r) => r[0]);
  const reset = hash === '#/passwort' && user;
  const active = PUBLIC[hash] ? -1 : found?.[2] ?? 1;
  let content;
  if (!user) pages.clear();
  try {
    drawNav(active);
    if (options?.moved && pages.has(hash)) {
      app.replaceChildren(...pages.get(hash));
      roll.scrollTo(0, 0);
      app.focus({ preventScroll: true });
      appear();
      use.pageWaited?.(start);
      quiet = true;
    }
    content = PUBLIC[hash] ? [backLink('#/', user ? 'Startseite' : 'Zur Anmeldung'), PUBLIC[hash]()] : reset ? resetView() : invite ? await inviteView(invite[1]) : !user ? authView() : found ? await found[1](...found[0].slice(1)) : await homeView();
  } catch (e) {
    if (nr !== current) return;
    if (e.login) { await turnOff(); await backend.logout(); user = null; return render(); }
    use.crashed?.(e);
    if (quiet) { poll(30000); return; }
    failed = true;
    content = h('div', { className: 'card' }, h('p', { className: 'error' }, e.message), h('div', { className: 'row' }, h('button', { onclick: render }, 'Erneut versuchen'), h('a', { href: '#/' }, 'Zur Startseite')));
  }
  if (nr !== current || !content) return;
  if (!hash.startsWith('#/spielen')) drawNav(active);
  const back = content.back ?? found?.[3];
  if (back && user) content = [backLink(...back), content];
  if (user && TABS.includes(hash) && hash !== '#/profil') content = [avatar(user.name, false, user.id, 'a', { href: '#/profil', 'aria-label': 'Dein Profil' }), content];
  const page = h('div', null, content, !/^#\/spielen/.test(hash) && footer());
  // Hat sich nichts geändert oder tippt gerade jemand, bleibt die Seite stehen (kein Ruckeln beim Scrollen).
  if (!quiet || (page.innerHTML !== app.innerHTML && !busy())) app.replaceChildren(...page.childNodes);
  if (user && KEEP.includes(hash)) pages.set(hash, [...app.childNodes]);
  if (!quiet) { if (options?.moved || options?.next) appear(); roll.scrollTo(0, 0); app.focus({ preventScroll: true }); }
  if (!quiet && !failed) { use.pageWaited?.(start, !shown); shown = true; }
}
addEventListener('hashchange', () => {
  fresh = user && /^#\/(profil|lesen|duelle|freunde|fragen|)$/.test(location.hash) ? refreshUser().catch(() => {}) : null;
  render({ moved: true });
});
// Langes Drücken auf Knöpfe und Menüpunkte soll weder ein Menü öffnen noch etwas verschieben.
// Smartphones bleiben im Hochformat. Das kann nur die installierte App unter Android; sonst bittet #hochkant ums Drehen.
if (Math.min(screen.width, screen.height) < 600) screen.orientation?.lock?.('portrait')?.catch(() => {});
addEventListener('touchstart', () => {}, { passive: true }); // Safari zeigt :active nur damit
for (const type of ['contextmenu', 'dragstart']) addEventListener(type, (e) => { if (e.target.closest?.('button, summary, a[href^="#"], label')) e.preventDefault(); });

// ---------- Neue Fassung holen ----------
// GitHub gibt allen Dateien denselben Zeitstempel. Ist er neuer als der dieser Seite, einmal alles frisch laden.
let checked = 0;
async function checkUpdate() {
  if (document.hidden || Date.now() - checked < 60000 || /^#\/spielen/.test(location.hash) || busy()) return;
  checked = Date.now();
  try {
    const live = Date.parse((await fetch(backend.BASE, { method: 'HEAD', cache: 'no-store' })).headers.get('last-modified'));
    if (!(live > Date.parse(document.lastModified))) return;
    const files = performance.getEntriesByType('resource').map((e) => e.name.split('#')[0]).filter((n) => n.startsWith(backend.BASE) && /\.(js|css)$/.test(n));
    await Promise.all([backend.BASE, ...new Set(files)].map((f) => fetch(f, { cache: 'reload' })));
    if (!/^#\/spielen/.test(location.hash) && !busy()) location.reload();
  } catch { /* offline: beim nächsten Mal */ }
}
// Direkt nach einem Neuladen nicht gleich noch einmal, sonst könnte es im Kreis gehen.
if (performance.getEntriesByType('navigation')[0]?.type === 'reload') checked = Date.now();
else if (!backend.arrivedWith) checkUpdate();
document.addEventListener('visibilitychange', checkUpdate);

try {
  if (!backend.arrivedWith && /^(#\/)?$/.test(location.hash) && await backend.signedIn()) { early = duelData(); early.catch(() => {}); }
  await refreshUser();
  if (backend.arrivedWith === 'recovery' && user) history.replaceState(null, '', '#/passwort');
  else if (backend.arrivedWith) {
    history.replaceState(null, '', '#/');
    toast(backend.arrivedWith === 'error' ? 'Dieser Link ist abgelaufen oder wurde schon benutzt.' : user ? 'Deine E-Mail-Adresse ist bestätigt.' : 'Bitte melde dich an.');
  }
  render();
  startPush((link) => { if (user) go(link); });
  if (user) refreshPush();
  startCounting(() => user);
} catch (e) {
  app.replaceChildren(h('p', { className: 'error' }, e.message), h('button', { onclick: () => location.reload() }, 'Neu laden'));
}
