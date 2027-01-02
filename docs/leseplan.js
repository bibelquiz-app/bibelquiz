// Leseplan: jeden Lesetag ein paar Abschnitte zum Abhaken. Der Plan zählt Lesetage statt Kalendertage, so gerät niemand in Rückstand.
import { books, passage } from './bibel.js';
import { rpc } from './backend.js';
import { action, ask, h, icon, toast } from './lib.js';

/** [Buch, Kapitel, Vers, bis Kapitel, bis Vers] → „Matthäus 5,21–32“ oder „1. Mose 3–4“ */
function portion([book, c1, v1, c2, v2]) {
  const b = books[book - 1], whole = v1 === 1 && v2 === b.verses[c2 - 1];
  const text = b.verses.length === 1 ? (whole ? '' : ` ${v1}–${v2}`) : whole ? ` ${c1}${c2 > c1 ? `–${c2}` : ''}` : c1 === c2 ? ` ${c1},${v1}–${v2}` : ` ${c1},${v1} – ${c2},${v2}`;
  return { name: b.name + text, url: passage({ book, chapter: c1, verseFrom: v1, verseTo: c1 === c2 ? v2 : b.verses[c1 - 1] }).url };
}
export const planLine = (p) => (p.finished === p.days ? 'Leseplan ganz geschafft' : p.left ? `Tag ${p.day}: noch ${p.left} ${p.left === 1 ? 'Abschnitt' : 'Abschnitte'}` : `Tag ${p.day} ist geschafft`);

// Gehört in die Kachel des Plans, damit auch bei mehreren Plänen klar ist, wozu es gehört.
const about = (p) => h('details', { className: 'about small' }, h('summary', null, h('b', null, 'Mehr über diesen Plan'), icon('down')),
  h('h3', null, 'So liest du mit dem Plan'), h('ul', { className: 'notes' }, p.notes.map(([name, text]) => h('li', null, h('b', null, name), ' ', text))),
  h('h3', null, 'Woher der Plan kommt'), h('dl', { className: 'origin' }, p.origin.map(([name, text]) => h('div', null, h('dt', null, name), h('dd', null, text)))));

/** play(Tag, Text): Runde mit Fragen zu den abgehakten Abschnitten; first: schon geladener Stand; changed(Bibellese): nach jedem Haken, damit Startseite und Übersicht stimmen. */
export function planView(first, changed, play) {
  const box = h('div', { className: 'plan' });
  const show = (p) => box.replaceChildren(...(p.day ? day(p) : p.plans.map(intro)));
  const open = async (to) => show(await rpc('get_plan', { p_day: to }));

  const intro = (p) => {
    let { pace } = p.options[0];
    const facts = h('ul', { className: 'facts', 'aria-live': 'polite' });
    const draw = () => facts.replaceChildren(...[...p.options.find((o) => o.pace === pace).facts.map((text, i) => [i ? 'tick' : 'book', text]), ['play', 'Du kannst jederzeit beginnen']].map(([sign, text]) => h('li', null, icon(sign), h('span', null, text))));
    draw();
    return h('div', { className: 'card start' }, h('h2', null, p.title), h('p', null, p.about),
      p.options.length > 1 && h('div', { className: 'chips boards', role: 'group', 'aria-label': 'Dauer' }, p.options.map((o) => h('label', null, h('input', { type: 'radio', name: `pace-${p.plan}`, checked: o.pace === pace, onchange: () => { pace = o.pace; draw(); } }), h('span', null, o.name)))),
      facts, about(p),
      h('button', { className: 'wide go', onclick: action(async () => { const n = await rpc('start_plan', { p_plan: p.plan, p_pace: pace }); show(n); changed(null, n); }) }, 'Plan beginnen'));
  };
  const day = (p) => {
    const turn = (to, sign, label) => h('button', { className: 'plain turnpage', 'aria-label': label, disabled: to < 1 || to > p.days, onclick: action(() => open(to)) }, icon(sign));
    const tick = (nr, done) => action(async () => {
      const n = await rpc('tick_plan', { p_day: p.day, p_nr: nr, p_done: done });
      show(n);
      changed(n.reading, n);
      if (done && !n.left) toast(n.finished === n.days ? 'Du hast den ganzen Plan gelesen!' : `Tag ${p.day} ist geschafft!`);
    });
    const all = p.finished === p.days;
    const some = p.parts.find((x) => x.done);
    const text = some && { book: some.at[0], from: some.at[1], to: some.at[3] };
    return [h('div', { className: 'card' },
      h('div', { className: 'planhead' }, turn(p.day - 1, 'back', 'Tag davor'), h('h2', null, `Tag ${p.day} `, h('span', { className: 'muted' }, `von ${p.days}`)), turn(p.day + 1, 'next', 'Nächster Tag')),
      h('ul', { className: 'parts' }, [...p.parts].sort((a, b) => (b.at[0] >= 40) - (a.at[0] >= 40)).map((x) => { // Neues Testament zuerst
        const { name, url } = portion(x.at);
        return h('li', null, h('a', { href: url, target: '_blank', rel: 'noopener', 'aria-label': `${name} lesen` }, h('span', null, name), icon('out')),
          h('button', { className: 'tick', 'aria-pressed': String(x.done), 'aria-label': `${name} gelesen`, onclick: tick(x.nr, !x.done) }, icon('tick')));
      })),
      some && (p.questions ? h('button', { className: 'wide go', onclick: action(() => play(p.day, text)) }, p.questions === 1 ? '1 Frage dazu beantworten' : `${p.questions} Fragen dazu beantworten`)
        : p.questions === 0 && h('p', { className: 'small muted center' }, 'Zum Gelesenen gibt es noch keine Fragen. ', h('a', { href: `#/frage/neu/${text.book}/${text.from}` }, 'Weißt du eine?'))),
      all ? h('p', { className: 'notice' }, 'Du hast den ganzen Plan gelesen. Herzlichen Glückwunsch!')
        : p.left ? h('button', { className: `wide ${p.questions ? 'plain' : ''}`, onclick: tick(null, true) }, 'Alle als gelesen abhaken')
          : h('button', { className: `wide ${p.questions ? '' : 'go'}`, onclick: action(() => open(p.next)) }, `Weiter mit Tag ${p.next}`),
      p.left > 0 && p.left < p.parts.length && h('p', { className: 'small muted center' }, 'Der Tag zählt schon als gelesen.')),
    h('div', { className: 'card' }, h('div', { className: 'row small' }, h('b', null, p.title), h('span', { className: 'muted' }, `${p.finished} geschafft`)), h('progress', { max: p.days, value: p.finished, 'aria-label': 'Geschaffte Lesetage' }), about(p)),
    h('p', { className: 'center' }, h('button', { className: 'link', onclick: action(async () => {
      if (!all && !await ask('Den Leseplan beenden? Deine Haken im Plan werden gelöscht. Gelesene Kapitel und deine Lese-Serie bleiben.', 'Beenden')) return;
      const n = await rpc('stop_plan');
      show(n);
      changed(null, null);
    }) }, 'Plan beenden'))];
  };
  show(first);
  return box;
}
