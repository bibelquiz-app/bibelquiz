import assert from 'node:assert/strict';
import { before, test } from 'node:test';
import { books, passage } from '../docs/bibel.js';
import { openDatabase } from './datenbank.mjs';

let D;
const ids = {};
const as = (name) => (fn, args) => D.rpc(ids[name], fn, args);
const join = async (name) => { ids[name] = await D.addUser(`${name}@example.org`, name); return as(name); };
const fails = (promise, pattern) => assert.rejects(promise, (e) => pattern.test(e.message));
const question = (n, extra) => ({ text: `Testfrage Nummer ${n}?`, options: ['b', 'richtig', 'c', 'd'], correct: 1, book: 43, chapter: 3, verseFrom: 16, verseTo: 16, ...extra });
const right = async (play) => (await D.query('select array_position(p.option_order, q.correct_option) r from plays p join questions q on q.id = p.question_id where p.id = $1', [play]))[0].r;
before(async () => { D = await openDatabase(); });

test('Bibelstellen in App und Datenbank stimmen überein', async () => {
  const rows = await D.query('select book, chapter, verses from verse_counts order by 1, 2');
  assert.deepEqual(rows.map((r) => r.verses), books.flatMap((b) => b.verses));
  assert.equal(passage({ book: 46, chapter: 13, verseFrom: 4, verseTo: 7 }).url, 'https://www.bibleserver.com/ELB.SLT/1.Korinther13,4-7');
  assert.equal(passage({ book: 29, chapter: 4, verseFrom: 1, verseTo: 1 }).reference, 'Joel 4,1');
});

test('Schwierigkeit wandert mit den Antworten', async () => {
  const level = async (a, c) => (await D.query('select quiz.level($1::int, $2::int) l', [a, c]))[0].l;
  assert.deepEqual([await level(0, 0), await level(1, 0), await level(10, 10), await level(10, 1)], ['mittel', 'mittel', 'leicht', 'schwer']);
});

test('Tabellen und interne Funktionen sind von außen gesperrt', async () => {
  await join('Spion');
  const tables = (await D.query(`select tablename t, rowsecurity r from pg_tables where schemaname = 'public'`));
  assert.equal(tables.length, 8);
  for (const role of ['anon', 'authenticated']) {
    for (const { t, r } of tables) {
      assert.equal(r, true);
      for (const right of ['select', 'insert', 'update', 'delete']) assert.equal((await D.query('select has_table_privilege($1, $2, $3) x', [role, `public.${t}`, right]))[0].x, false);
    }
    assert.equal((await D.query(`select has_schema_privilege($1, 'quiz', 'usage') x`, [role]))[0].x, false);
  }
  const open = await D.query(`select proname from pg_proc where pronamespace = 'public'::regnamespace and has_function_privilege('anon', oid, 'execute') order by 1`);
  assert.deepEqual(open.map((o) => o.proname), ['invite_name', 'name_available']);
  await fails(D.rpc(null, 'get_me'), /permission denied/);
  for (const fn of ['get_review', 'get_team']) await fails(as('Spion')(fn), /Berechtigung/);
  await fails(as('Spion')('set_reviewer', { p_name: 'Spion', p_reviewer: true }), /Berechtigung/);
});

test('Vom Vorschlag über Prüfung bis zum Duell', async () => {
  const [anna, ben, pia] = [await join('Anna'), await join('Ben'), await join('Pia')];
  assert.equal(await D.rpc(null, 'name_available', { p_name: 'ANNA' }), false);
  assert.equal(await D.rpc(null, 'name_available', { p_name: 'Jürgen_1' }), true);
  await D.query(`update players set role = 'reviewer' where name = 'Pia'`);

  await fails(anna('submit_question', { p_question: question(0, { verseFrom: 99, verseTo: 99 }) }), /Bibelstelle/);
  await fails(anna('submit_question', { p_question: question(0, { options: ['a', 'A', 'c', 'd'] }) }), /unterscheiden/);
  await fails(anna('submit_question', { p_question: question(0, { options: null }) }), /4 Antworten/);
  await fails(anna('submit_question', { p_question: question(0, { correct: -1 }) }), /markiere/);
  const own = await pia('submit_question', { p_question: question(99) });
  const review = (id, action, note = '', q = null) => pia('review_question', { p_id: id, p_action: action, p_note: note, p_question: q });
  await fails(review(own, 'approve'), /jemand anderes/);
  await pia('withdraw_question', { p_id: own });
  await fails(ben('start_solo', { p_level: '', p_category: '' }), /keine geprüften/);

  const q1 = await anna('submit_question', { p_question: question(1) });
  await fails(review(q1, 'reject'), /begründe/);
  await review(q1, 'reject', 'Unklar');
  await fails(ben('revise_question', { p_id: q1, p_question: question(1) }), /nicht mehr ändern/);
  await anna('revise_question', { p_id: q1, p_question: question(1) });
  await review(q1, 'approve', '', question(1, { text: 'Vom Prüfer verbessert?' }));
  await fails(anna('revise_question', { p_id: q1, p_question: question(1) }), /nicht mehr ändern/);

  // Solo: Lösung wird erst nach der Antwort verraten
  const solo = await ben('start_solo', { p_level: 'mittel', p_category: 'evangelien' });
  await fails(anna('get_game', { p_id: solo }), /gibt es nicht/);
  const shown = await ben('next_question', { p_id: solo });
  assert.equal(shown.text, 'Vom Prüfer verbessert?');
  assert.doesNotMatch(JSON.stringify(shown), /correct|book|chapter/i);
  assert.equal((await ben('next_question', { p_id: solo })).playId, shown.playId);
  await fails(ben('answer_question', { p_id: solo, p_play: shown.playId, p_option: 7 }), /gehört nicht/);
  const res = await ben('answer_question', { p_id: solo, p_play: shown.playId, p_option: await right(shown.playId) });
  assert.deepEqual([res.correct, res.chapter, shown.options[res.correctOptionId - 1].text], [true, 3, 'richtig']);
  await fails(ben('answer_question', { p_id: solo, p_play: shown.playId, p_option: 1 }), /schon beantwortet|nicht offen/);
  assert.equal((await ben('get_game', { p_id: solo })).done, true);
  const count = async () => (await D.query('select answered, correct from questions where id = $1', [q1]))[0];
  assert.deepEqual(await count(), { answered: 1, correct: 1 });

  // Wiederholung und Autorin zählen nicht; zu spät ist falsch; Verlassen wird übersprungen
  for (const who of [ben, anna]) {
    const g = await who('start_solo', { p_level: '', p_category: '' });
    const n = await who('next_question', { p_id: g });
    await D.query(`update plays set served_at = now() - interval '60 seconds' where id = $1`, [n.playId]);
    const a = await who('answer_question', { p_id: g, p_play: n.playId, p_option: await right(n.playId) });
    assert.deepEqual([a.correct, a.late], [false, true]);
  }
  const left = await pia('start_solo', { p_level: '', p_category: '' });
  const n = await pia('next_question', { p_id: left });
  await D.query(`update plays set served_at = now() - interval '60 seconds' where id = $1`, [n.playId]);
  assert.deepEqual(await pia('next_question', { p_id: left }), { over: true, missed: 1 });
  assert.equal((await count()).answered, 1);

  await fails(as('Spion')('report_question', { p_id: q1, p_reason: 'Tippfehler' }), /beantwortet hast/);
  await ben('report_question', { p_id: q1, p_reason: 'Tippfehler' });
  assert.deepEqual((await pia('get_review')).reported[0].reports, ['Tippfehler']);
  await pia('resolve_reports', { p_id: q1, p_retire: false });

  for (let i = 2; i <= 18; i++) await review(await anna('submit_question', { p_question: question(i, i > 10 ? { book: 1, chapter: 1, verseFrom: 1, verseTo: 1 } : {}) }), 'approve');

  await fails(anna('start_duel', { p_opponent: ids.Ben }), /befreundet/);
  await anna('request_friend', { p_name: 'ben' });
  await fails(anna('start_duel', { p_opponent: ids.Ben }), /befreundet/);
  assert.equal((await ben('get_friends')).incoming[0].name, 'Anna');
  await ben('accept_friend', { p_id: ids.Anna });
  const duel = await anna('start_duel', { p_opponent: ids.Ben });
  await fails(ben('start_duel', { p_opponent: ids.Anna }), /läuft schon/);
  const playRound = async (who, good) => {
    for (let i = 0; i < 3; i++) {
      const x = await who('next_question', { p_id: duel });
      assert.equal((await who('answer_question', { p_id: duel, p_play: x.playId, p_option: good ? await right(x.playId) : null })).correct, good);
    }
    assert.equal((await who('next_question', { p_id: duel })).over, true);
  };
  await fails(ben('choose_category', { p_id: duel, p_category: 'mose' }), /nicht mit Wählen/);
  for (let r = 0; r < 6; r++) {
    const [first, second] = r % 2 ? [[ben, false], [anna, true]] : [[anna, true], [ben, false]];
    const v = await first[0]('get_game', { p_id: duel });
    assert.deepEqual([v.phase, v.myTurn, v.round], ['choose', true, r]);
    await first[0]('choose_category', { p_id: duel, p_category: v.choices[0] });
    assert.equal((await second[0]('next_question', { p_id: duel })).over, true);
    await playRound(...first);
    const hidden = await second[0]('get_game', { p_id: duel });
    assert.deepEqual(hidden.list[r].theirs, ['verdeckt', 'verdeckt', 'verdeckt']);
    if (second[0] === ben) assert.equal(hidden.theirs, r * 3); // Punktestand verrät nichts vorab
    await playRound(...second);
  }
  const end = await anna('get_game', { p_id: duel });
  assert.deepEqual([end.done, end.result, end.mine, end.theirs], [true, 'won', 18, 0]);
  assert.equal((await D.query('select count(distinct question_id)::int n from game_questions where game_id = $1', [duel]))[0].n, 18);
  assert.deepEqual((await ben('get_progress')).map((p) => p.total), [8, 0, 0, 0, 10, 0]);
  assert.deepEqual([(await anna('get_me')).stats.won, (await ben('get_me')).stats.won], [1, 0]);

  // Wer 7 Tage nicht zieht, verliert – und ein neues Duell ist wieder möglich
  await anna('start_duel', { p_opponent: ids.Ben });
  await D.query(`update games set updated_at = now() - interval '8 days' where status = 'active' and kind = 'duel'`);
  const d3 = await ben('start_duel', { p_opponent: ids.Anna });
  assert.equal((await ben('get_games')).filter((g) => g.result === 'won').length, 1);

  // Konto löschen: Fragen bleiben, Name verschwindet, das Zugangs-Token ist wertlos
  await anna('delete_account');
  await fails(anna('get_me'), /melde dich an/);
  assert.equal((await D.query(`select count(*)::int n from players where name = 'Anna'`))[0].n, 0);
  assert.equal((await D.query(`select count(*)::int n from auth.users where email = 'Anna@example.org'`))[0].n, 0);
  const after = await ben('get_game', { p_id: d3 });
  assert.deepEqual([after.opponent.name, after.result], ['Gelöschtes Konto', 'won']);
  assert.equal((await D.query(`select count(*)::int n from questions where status = 'approved'`))[0].n, 18);
});

test('Einladungslink, doppelter Name, Admin und Beispielfragen', async () => {
  const carla = await join('Carla');
  const dirk = await join('Dirk');
  const code = (await carla('get_me')).inviteCode;
  assert.equal(await D.rpc(null, 'invite_name', { p_code: code }), 'Carla');
  await dirk('accept_invite', { p_code: code });
  assert.equal((await carla('get_friends')).friends[0].name, 'Dirk');
  ids.Zweite = await D.addUser('c2@example.org', 'carla');
  assert.match((await as('Zweite')('get_me')).name, /^Spieler-/);
  assert.match((await D.query(`select quiz.make_admin('carla') m`))[0].m, /jetzt Admin/);
  await carla('set_reviewer', { p_name: 'Dirk', p_reviewer: true });
  assert.equal((await dirk('get_me')).role, 'reviewer');
  const before = (await D.query('select count(*)::int n from questions'))[0].n;
  await D.samples();
  assert.equal((await D.query('select count(*)::int n from questions'))[0].n, before + 24);
});
