-- Bibelquiz: komplette Datenbank für Supabase.
-- Einmal im SQL Editor einfügen und ausführen. Erneutes Ausführen bricht ab, ohne etwas zu löschen.
--
-- Aufbau: Alle Tabellen sind für die App gesperrt (RLS ohne Freigaben). Sie erreicht die Daten nur
-- über die Funktionen im Abschnitt "Schnittstelle". Das Schema "quiz" enthält interne Helfer.
begin;

create schema quiz;

-- ---------- Tabellen ----------
create table public.players (
  id uuid primary key,
  name text not null,
  name_key text not null unique,
  role text not null default 'user' check (role in ('user', 'reviewer', 'admin')),
  invite_code text not null unique default encode(uuid_send(gen_random_uuid()), 'hex'),
  deleted boolean not null default false,
  created_at timestamptz not null default now()
);
create table public.verse_counts (
  book smallint not null, chapter smallint not null, verses smallint not null,
  primary key (book, chapter)
);
create table public.questions (
  id bigint generated always as identity primary key,
  type text not null default 'choice4',
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'retired')),
  text text not null,
  options text[] not null,
  correct_option smallint not null,             -- 0 bis 3
  explanation text not null default '',
  book smallint not null, chapter smallint not null, verse_from smallint not null, verse_to smallint not null,
  category text not null,
  author_id uuid not null references public.players(id),
  reviewer_id uuid references public.players(id),
  review_note text not null default '',
  answered integer not null default 0,
  correct integer not null default 0,
  created_at timestamptz not null default now()
);
create index on public.questions (status, category);
create index on public.questions (author_id);
create table public.games (
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('solo', 'duel')),
  p1 uuid not null references public.players(id),
  p2 uuid references public.players(id),
  rounds smallint not null,
  status text not null default 'active' check (status in ('active', 'done')),
  forfeited_by uuid references public.players(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.games (p1, status);
create index on public.games (p2, status);
-- Zwischen zwei Spielern läuft höchstens ein Duell.
create unique index one_active_duel on public.games (least(p1, p2), greatest(p1, p2)) where kind = 'duel' and status = 'active';
create table public.game_questions (
  id bigint generated always as identity primary key,
  game_id bigint not null references public.games(id) on delete cascade,
  round smallint not null, pos smallint not null,
  category text not null,
  question_id bigint not null references public.questions(id),
  unique (game_id, round, pos)
);
create table public.plays (
  id bigint generated always as identity primary key,
  game_question_id bigint not null references public.game_questions(id) on delete cascade,
  question_id bigint not null references public.questions(id),
  user_id uuid not null references public.players(id),
  option_order smallint[] not null,             -- gemischte Reihenfolge der Antworten
  served_at timestamptz not null default now(),
  answered_at timestamptz,
  chosen_option smallint,
  correct boolean,
  unique (game_question_id, user_id)
);
create index on public.plays (user_id, question_id);
create table public.friendships (
  from_id uuid not null references public.players(id) on delete cascade,
  to_id uuid not null references public.players(id) on delete cascade,
  accepted boolean not null default false,
  primary key (from_id, to_id)
);
create table public.reports (
  question_id bigint not null references public.questions(id) on delete cascade,
  user_id uuid not null references public.players(id) on delete cascade,
  reason text not null,
  created_at timestamptz not null default now(),
  primary key (question_id, user_id)
);

alter table public.players enable row level security;
alter table public.verse_counts enable row level security;
alter table public.questions enable row level security;
alter table public.games enable row level security;
alter table public.game_questions enable row level security;
alter table public.plays enable row level security;
alter table public.friendships enable row level security;
alter table public.reports enable row level security;
revoke all on public.players, public.verse_counts, public.questions, public.games, public.game_questions,
  public.plays, public.friendships, public.reports from public, anon, authenticated;

-- Verse je Kapitel, Bücher 1 bis 66 (deutsche Zählung)
insert into public.verse_counts
select b.nr, c.nr, c.verses::smallint from (values
  (1, array[31,25,24,26,32,22,24,22,29,32,32,20,18,24,21,16,27,33,38,18,34,24,20,67,34,35,46,22,35,43,54,33,20,31,29,43,36,30,23,23,57,38,34,34,28,34,31,22,33,26]),
  (2, array[22,25,22,31,23,30,29,28,35,29,10,51,22,31,27,36,16,27,25,26,37,30,33,18,40,37,21,43,46,38,18,35,23,35,35,38,29,31,43,38]),
  (3, array[17,16,17,35,26,23,38,36,24,20,47,8,59,57,33,34,16,30,37,27,24,33,44,23,55,46,34]),
  (4, array[54,34,51,49,31,27,89,26,23,36,35,16,33,45,41,35,28,32,22,29,35,41,30,25,19,65,23,31,39,17,54,42,56,29,34,13]),
  (5, array[46,37,29,49,33,25,26,20,29,22,32,31,19,29,23,22,20,22,21,20,23,29,26,22,19,19,26,69,29,20,30,52,29,12]),
  (6, array[18,24,17,24,15,27,26,35,27,43,23,24,33,15,63,10,18,28,51,9,45,34,16,33]),
  (7, array[36,23,31,24,31,40,25,35,57,18,40,15,25,20,20,31,13,31,30,48,25]),
  (8, array[22,23,18,22]),
  (9, array[28,36,21,22,12,21,17,22,27,27,15,25,23,52,35,23,58,30,24,42,16,23,28,23,44,25,12,25,11,31,13]),
  (10, array[27,32,39,12,25,23,29,18,13,19,27,31,39,33,37,23,29,32,44,26,22,51,39,25]),
  (11, array[53,46,28,20,32,38,51,66,28,29,43,33,34,31,34,34,24,46,21,43,29,54]),
  (12, array[18,25,27,44,27,33,20,29,37,36,20,22,25,29,39,20,41,37,37,21,26,20,37,20,30]),
  (13, array[54,55,24,43,41,66,40,40,44,14,47,41,14,17,29,43,27,17,19,8,30,19,32,31,31,32,34,21,30]),
  (14, array[18,17,17,22,14,42,22,18,31,19,23,16,23,14,19,14,19,34,11,37,20,12,21,27,28,23,9,27,36,27,21,33,25,33,27,23]),
  (15, array[11,70,13,24,17,22,28,36,15,44]),
  (16, array[11,20,38,17,19,19,73,18,37,40,36,47,31]),
  (17, array[22,23,15,17,14,14,10,17,32,3]),
  (18, array[22,13,26,21,27,30,21,22,35,22,20,25,28,22,35,22,16,21,29,29,34,30,17,25,6,14,23,28,25,31,40,22,33,37,16,33,24,41,30,32,26,17]),
  (19, array[6,12,9,9,13,11,18,10,21,18,7,9,7,7,5,11,15,51,15,10,14,32,6,10,22,12,14,9,11,13,25,11,22,23,28,13,40,23,14,18,14,12,5,27,18,12,10,15,21,23,21,11,7,9,24,14,12,12,18,14,9,13,12,11,14,20,8,36,37,6,24,20,28,23,11,13,21,72,13,20,17,8,19,13,14,17,7,19,53,17,16,16,5,23,11,13,12,9,9,5,8,29,22,35,45,48,43,14,31,7,10,10,9,8,18,19,2,29,176,7,8,9,4,8,5,6,5,6,8,8,3,18,3,3,21,26,9,8,24,14,10,8,12,15,21,10,20,14,9,6]),
  (20, array[33,22,35,27,23,35,27,36,18,32,31,28,25,35,33,33,28,24,29,30,31,29,35,34,28,28,27,28,27,33,31]),
  (21, array[18,26,22,17,19,12,29,17,18,20,10,14]),
  (22, array[17,17,11,16,16,12,14,14]),
  (23, array[31,22,26,6,30,13,25,23,20,34,16,6,22,32,9,14,14,7,25,6,17,25,18,23,12,21,13,29,24,33,9,20,24,17,10,22,38,22,8,31,29,25,28,28,25,13,15,22,26,11,23,15,12,17,13,12,21,14,21,22,11,12,19,11,25,24]),
  (24, array[19,37,25,31,31,30,34,23,25,25,23,17,27,22,21,21,27,23,15,18,14,30,40,10,38,24,22,17,32,24,40,44,26,22,19,32,21,28,18,16,18,22,13,30,5,28,7,47,39,46,64,34]),
  (25, array[22,22,66,22,22]),
  (26, array[28,10,27,17,17,14,27,18,11,22,25,28,23,23,8,63,24,32,14,44,37,31,49,27,17,21,36,26,21,26,18,32,33,31,15,38,28,23,29,49,26,20,27,31,25,24,23,35]),
  (27, array[21,49,33,34,30,29,28,27,27,21,45,13]),
  (28, array[9,25,5,19,15,11,16,14,17,15,11,15,15,10]),
  (29, array[20,27,5,21]),
  (30, array[15,16,15,13,27,14,17,14,15]),
  (31, array[21]),
  (32, array[16,11,10,11]),
  (33, array[16,13,12,14,14,16,20]),
  (34, array[14,14,19]),
  (35, array[17,20,19]),
  (36, array[18,15,20]),
  (37, array[15,23]),
  (38, array[17,17,10,14,11,15,14,23,17,12,17,14,9,21]),
  (39, array[14,17,24]),
  (40, array[25,23,17,25,48,34,29,34,38,42,30,50,58,36,39,28,27,35,30,34,46,46,39,51,46,75,66,20]),
  (41, array[45,28,35,41,43,56,37,38,50,52,33,44,37,72,47,20]),
  (42, array[80,52,38,44,39,49,50,56,62,42,54,59,35,35,32,31,37,43,48,47,38,71,56,53]),
  (43, array[51,25,36,54,47,71,53,59,41,42,57,50,38,31,27,33,26,40,42,31,25]),
  (44, array[26,47,26,37,42,15,60,40,43,48,30,25,52,28,41,40,34,28,41,38,40,30,35,27,27,32,44,31]),
  (45, array[32,29,31,25,21,23,25,39,33,21,36,21,14,23,33,27]),
  (46, array[31,16,23,21,13,20,40,13,27,33,34,31,13,40,58,24]),
  (47, array[24,17,18,18,21,18,16,24,15,18,33,21,14]),
  (48, array[24,21,29,31,26,18]),
  (49, array[23,22,21,32,33,24]),
  (50, array[30,30,21,23]),
  (51, array[29,23,25,18]),
  (52, array[10,20,13,18,28]),
  (53, array[12,17,18]),
  (54, array[20,15,16,16,25,21]),
  (55, array[18,26,17,22]),
  (56, array[16,15,15]),
  (57, array[25]),
  (58, array[14,18,19,16,14,20,28,13,28,39,40,29,25]),
  (59, array[27,26,18,17,20]),
  (60, array[25,25,22,19,14]),
  (61, array[21,22,18]),
  (62, array[10,29,24,21,21]),
  (63, array[13]),
  (64, array[15]),
  (65, array[25]),
  (66, array[20,29,22,11,14,17,17,13,21,11,19,18,18,20,8,21,18,24,21,15,27,21])
) as b(nr, counts), unnest(b.counts) with ordinality as c(verses, nr);

-- ---------- Stellschrauben ----------
create function quiz.seconds() returns int language sql immutable as 'select 30';        -- Sekunden je Frage
create function quiz.duel_rounds() returns int language sql immutable as 'select 6';     -- Runden im Duell
create function quiz.per_round() returns int language sql immutable as 'select 3';       -- Fragen je Runde
create function quiz.solo_length() returns int language sql immutable as 'select 10';    -- Fragen beim Alleinspielen

-- Schwierigkeit: Anteil richtiger Antworten. Neue Fragen starten mit 16 gedachten Antworten, 10 davon richtig (= mittel).
create function quiz.rate(answered int, correct int) returns numeric language sql immutable as
  'select (correct + 10.0) / (answered + 16.0)';
create function quiz.level(answered int, correct int) returns text language sql immutable as
  $$ select case when (correct + 10.0) / (answered + 16.0) >= 0.75 then 'leicht'
                 when (correct + 10.0) / (answered + 16.0) < 0.5 then 'schwer' else 'mittel' end $$;
create function quiz.category(book int) returns text language sql immutable as
  $$ select case when book <= 5 then 'mose' when book <= 17 then 'geschichte' when book <= 22 then 'weisheit'
                 when book <= 39 then 'propheten' when book <= 43 then 'evangelien' else 'apostel' end $$;

-- ---------- Konten ----------
create function quiz.fail(message text) returns void language plpgsql as
  $$ begin raise exception '%', message using errcode = 'P0001'; end $$;

create function quiz.me() returns public.players language plpgsql stable set search_path = '' as $$
declare p public.players;
begin
  select * into p from public.players where id = auth.uid() and not deleted;
  if p.id is null then raise exception 'Bitte melde dich an.' using errcode = 'P0001', hint = 'login'; end if;
  return p;
end $$;
create function quiz.reviewer() returns public.players language plpgsql stable set search_path = '' as $$
declare p public.players := quiz.me();
begin
  if p.role = 'user' then perform quiz.fail('Dafür fehlt dir die Berechtigung.'); end if;
  return p;
end $$;
create function quiz.admin() returns public.players language plpgsql stable set search_path = '' as $$
declare p public.players := quiz.me();
begin
  if p.role <> 'admin' then perform quiz.fail('Dafür fehlt dir die Berechtigung.'); end if;
  return p;
end $$;

create function quiz.name_ok(p_name text) returns boolean language sql immutable as
  $$ select coalesce(p_name ~ '^[[:alnum:]ÄÖÜäöüß._-]{3,20}$', false) $$;

-- Neues Konto in der Anmeldung → Spieler anlegen.
create function quiz.on_signup() returns trigger language plpgsql security definer set search_path = '' as $$
declare v text := btrim(new.raw_user_meta_data->>'name');
begin
  if not quiz.name_ok(v) or exists (select 1 from public.players where name_key = lower(v)) then
    v := 'Spieler-' || substr(replace(new.id::text, '-', ''), 1, 10);
  end if;
  insert into public.players (id, name, name_key) values (new.id, v, lower(v));
  return new;
end $$;
create trigger quiz_signup after insert on auth.users for each row execute function quiz.on_signup();

-- Konto gelöscht → Name verschwindet, freigegebene Fragen bleiben anonym im Spiel.
create function quiz.on_delete() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.games set status = 'done', forfeited_by = old.id where status = 'active' and old.id in (p1, p2);
  delete from public.friendships where old.id in (from_id, to_id);
  delete from public.reports where user_id = old.id;
  delete from public.questions where author_id = old.id and status in ('pending', 'rejected');
  update public.players set name = 'Gelöschtes Konto', name_key = '#' || id, role = 'user', deleted = true where id = old.id;
  return old;
end $$;
create trigger quiz_delete after delete on auth.users for each row execute function quiz.on_delete();

-- Für dich im SQL Editor:  select quiz.make_admin('DeinSpielername');
create function quiz.make_admin(p_name text) returns text language plpgsql set search_path = '' as $$
begin
  update public.players set role = 'admin' where name_key = lower(btrim(p_name)) and not deleted;
  return case when found then p_name || ' ist jetzt Admin.' else 'Diesen Spielernamen gibt es nicht. Bitte zuerst in der App registrieren.' end;
end $$;

-- ---------- Fragen ----------
create function quiz.clean(t text) returns text language sql immutable as $$ select btrim(regexp_replace(coalesce(t, ''), '\s+', ' ', 'g')) $$;

-- Prüft eine Eingabe und liefert sie als Zeile zurück.
create function quiz.parse_question(p jsonb) returns public.questions language plpgsql stable set search_path = '' as $$
declare q public.questions; v_max int;
begin
  q.text := quiz.clean(p->>'text');
  if length(q.text) not between 10 and 300 then perform quiz.fail('Die Frage braucht 10 bis 300 Zeichen.'); end if;
  if jsonb_typeof(p->'options') is distinct from 'array' or jsonb_array_length(p->'options') <> 4 then perform quiz.fail('Es braucht genau 4 Antworten.'); end if;
  select array_agg(quiz.clean(o) order by n) into q.options from jsonb_array_elements_text(p->'options') with ordinality as x(o, n);
  if exists (select 1 from unnest(q.options) o where length(o) not between 1 and 120) then perform quiz.fail('Jede Antwort braucht 1 bis 120 Zeichen.'); end if;
  if (select count(distinct lower(o)) from unnest(q.options) o) <> 4 then perform quiz.fail('Die 4 Antworten müssen sich unterscheiden.'); end if;
  if coalesce(p->>'correct', '') !~ '^[0-3]$' then perform quiz.fail('Bitte markiere die richtige Antwort.'); end if;
  q.correct_option := (p->>'correct')::smallint;
  q.explanation := quiz.clean(p->>'explanation');
  if length(q.explanation) > 500 then perform quiz.fail('Die Erklärung darf höchstens 500 Zeichen haben.'); end if;
  if exists (select 1 from unnest(array['book', 'chapter', 'verseFrom', 'verseTo']) k where coalesce(p->>k, '') !~ '^\d{1,3}$') then perform quiz.fail('Diese Bibelstelle gibt es nicht.'); end if;
  q.book := (p->>'book')::smallint; q.chapter := (p->>'chapter')::smallint;
  q.verse_from := (p->>'verseFrom')::smallint; q.verse_to := (p->>'verseTo')::smallint;
  select verses into v_max from public.verse_counts c where c.book = q.book and c.chapter = q.chapter;
  if v_max is null or q.verse_from < 1 or q.verse_to < q.verse_from or q.verse_to > v_max then perform quiz.fail('Diese Bibelstelle gibt es nicht.'); end if;
  if q.verse_to - q.verse_from > 14 then perform quiz.fail('Bitte grenze die Bibelstelle auf höchstens 15 Verse ein.'); end if;
  q.category := quiz.category(q.book);
  return q;
end $$;
create function quiz.write_question(p_id bigint, v public.questions) returns void language sql set search_path = '' as $$
  update public.questions set text = v.text, options = v.options, correct_option = v.correct_option, explanation = v.explanation,
    book = v.book, chapter = v.chapter, verse_from = v.verse_from, verse_to = v.verse_to, category = v.category where id = p_id
$$;
-- Vollansicht mit Lösung: nur für Autor und Prüfende.
create function quiz.question_json(q public.questions) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('id', q.id, 'text', q.text, 'options', to_jsonb(q.options), 'correct', q.correct_option, 'explanation', q.explanation,
    'category', q.category, 'status', q.status, 'reviewNote', q.review_note, 'book', q.book, 'chapter', q.chapter,
    'verseFrom', q.verse_from, 'verseTo', q.verse_to, 'level', quiz.level(q.answered, q.correct), 'answered', q.answered,
    'correctCount', q.correct, 'authorId', q.author_id, 'author', (select name from public.players where id = q.author_id))
$$;

-- ---------- Spielablauf ----------
create function quiz.finished(p_game bigint, p_round int, p_user uuid) returns boolean language sql stable set search_path = '' as $$
  select not exists (select 1 from public.game_questions gq where gq.game_id = p_game and gq.round = p_round
    and not exists (select 1 from public.plays p where p.game_question_id = gq.id and p.user_id = p_user and p.answered_at is not null))
$$;

-- Wer dran ist, beendet die offene Runde des Gegners, wählt die nächste Kategorie und legt damit vor.
create function quiz.turn(g public.games, out phase text, out player uuid, out round int) language plpgsql stable set search_path = '' as $$
declare n int; v_first uuid; v_second uuid;
begin
  if g.status = 'done' then phase := 'done'; return; end if;
  if g.kind = 'solo' then phase := 'play'; player := g.p1; round := 0; return; end if;
  select max(gq.round) into n from public.game_questions gq where gq.game_id = g.id;
  if n is not null then
    v_first := case when n % 2 = 0 then g.p1 else g.p2 end;
    v_second := case when n % 2 = 0 then g.p2 else g.p1 end;
    phase := 'play'; round := n;
    if not quiz.finished(g.id, n, v_first) then player := v_first; return; end if;
    if not quiz.finished(g.id, n, v_second) then player := v_second; return; end if;
  end if;
  round := coalesce(n + 1, 0);
  phase := 'choose';
  player := case when round % 2 = 0 then g.p1 else g.p2 end;
end $$;

-- Lädt ein eigenes Spiel, sperrt es bis zum Ende der Anfrage und beendet es nach 7 Tagen ohne Zug.
create function quiz.load_game(p_id bigint, p_user uuid) returns public.games language plpgsql set search_path = '' as $$
declare g public.games;
begin
  select * into g from public.games where id = p_id and p_user in (p1, p2) for update;
  if g.id is null then perform quiz.fail('Dieses Spiel gibt es nicht.'); end if;
  if g.kind = 'duel' and g.status = 'active' and g.updated_at < now() - interval '7 days' then
    update public.games set status = 'done', forfeited_by = (quiz.turn(g)).player where id = g.id returning * into g;
  end if;
  return g;
end $$;

create function quiz.unused(p_game bigint) returns setof public.questions language sql stable set search_path = '' as $$
  select * from public.questions q where q.status = 'approved'
    and q.id not in (select question_id from public.game_questions where game_id = p_game)
$$;
-- Bis zu 3 Kategorien; gleiche Runde, gleiche Auswahl (Neuladen würfelt nicht neu).
create function quiz.choices(p_game bigint, p_round int) returns text[] language sql stable set search_path = '' as $$
  select coalesce(array_agg(category), array['gemischt']) from (
    select category from quiz.unused(p_game) group by category having count(*) >= quiz.per_round()
    order by md5(p_game || ':' || p_round || ':' || category) limit 3) c
$$;

create function quiz.marks(p_game bigint, p_round int, p_user uuid, p_visible boolean) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_agg(case when p.answered_at is null then 'null'::jsonb when p_visible then to_jsonb(p.correct) else '"verdeckt"'::jsonb end order by gq.pos)
  from public.game_questions gq left join public.plays p on p.game_question_id = gq.id and p.user_id = p_user
  where gq.game_id = p_game and gq.round = p_round
$$;
create function quiz.score(p_game bigint, p_user uuid) returns int language sql stable set search_path = '' as $$
  select count(*)::int from public.plays p join public.game_questions gq on gq.id = p.game_question_id
  where gq.game_id = p_game and p.user_id = p_user and p.correct
$$;
create function quiz.result(g public.games, p_user uuid) returns text language sql stable set search_path = '' as $$
  select case when g.status <> 'done' or g.kind <> 'duel' then null
    when g.forfeited_by is not null then case when g.forfeited_by = p_user then 'lost' else 'won' end
    else case sign(quiz.score(g.id, p_user) - quiz.score(g.id, case when g.p1 = p_user then g.p2 else g.p1 end))
      when 1 then 'won' when -1 then 'lost' else 'draw' end end
$$;

create function quiz.game_json(g public.games, p_user uuid) returns jsonb language plpgsql stable set search_path = '' as $$
declare t record; v_other uuid; v_list jsonb; v_theirs int := 0;
begin
  select * into t from quiz.turn(g);
  if g.kind = 'duel' then v_other := case when g.p1 = p_user then g.p2 else g.p1 end; end if;
  -- Das Ergebnis des Gegners erscheint erst, wenn man die Runde selbst gespielt hat.
  select coalesce(jsonb_agg(jsonb_build_object('category', r.category, 'mine', quiz.marks(g.id, r.round, p_user, true),
      'theirs', case when v_other is null then '[]'::jsonb else quiz.marks(g.id, r.round, v_other, r.visible) end) order by r.round), '[]'::jsonb)
    into v_list
    from (select round, min(category) as category, g.status = 'done' or quiz.finished(g.id, round, p_user) as visible
          from public.game_questions where game_id = g.id group by round) r;
  if v_other is not null then
    select count(*) into v_theirs from public.plays p join public.game_questions gq on gq.id = p.game_question_id
      where gq.game_id = g.id and p.user_id = v_other and p.correct and (g.status = 'done' or quiz.finished(g.id, gq.round, p_user));
  end if;
  return jsonb_build_object('id', g.id, 'kind', g.kind, 'rounds', g.rounds,
    'perRound', case when g.kind = 'solo' then (select count(*) from public.game_questions where game_id = g.id) else quiz.per_round() end,
    'opponent', (select jsonb_build_object('id', id, 'name', name) from public.players where id = v_other),
    'list', v_list, 'mine', quiz.score(g.id, p_user), 'theirs', v_theirs, 'done', g.status = 'done',
    'result', quiz.result(g, p_user), 'forfeited', g.forfeited_by is not null, 'myTurn', coalesce(t.player = p_user, false),
    'phase', t.phase, 'round', t.round,
    'choices', case when t.phase = 'choose' and t.player = p_user then to_jsonb(quiz.choices(g.id, t.round)) end);
end $$;

-- Schließt eine Frage ab. Für die Schwierigkeit zählt nur die erste Begegnung und nie, wer die Lösung schon kennt.
create function quiz.close_play(g public.games, p public.plays, p_option int, p_counts boolean) returns boolean language plpgsql set search_path = '' as $$
declare q public.questions; v_correct boolean; v_last int;
begin
  select * into q from public.questions where id = p.question_id;
  v_correct := coalesce(p_option = q.correct_option, false);
  update public.plays set answered_at = now(), chosen_option = p_option, correct = v_correct where id = p.id;
  if p_counts and p.user_id <> q.author_id and p.user_id is distinct from q.reviewer_id
    and not exists (select 1 from public.plays x where x.user_id = p.user_id and x.question_id = q.id and x.id <> p.id and x.answered_at is not null) then
    update public.questions set answered = answered + 1, correct = correct + v_correct::int where id = q.id;
  end if;
  select max(round) into v_last from public.game_questions where game_id = g.id;
  update public.games set updated_at = now(),
    status = case when v_last + 1 >= g.rounds and quiz.finished(g.id, v_last, g.p1) and (g.p2 is null or quiz.finished(g.id, v_last, g.p2)) then 'done' else status end
    where id = g.id;
  return v_correct;
end $$;

-- ---------- Schnittstelle: nur diese Funktionen kann die App aufrufen ----------
create function public.name_available(p_name text) returns boolean language sql stable security definer set search_path = '' as $$
  select quiz.name_ok(btrim(p_name)) and not exists (select 1 from public.players where name_key = lower(btrim(p_name)))
$$;
create function public.invite_name(p_code text) returns text language sql stable security definer set search_path = '' as $$
  select name from public.players where invite_code = p_code and not deleted
$$;

create function public.get_me() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u public.players := quiz.me();
begin
  return jsonb_build_object('id', u.id, 'name', u.name, 'role', u.role, 'inviteCode', u.invite_code,
    'stats', (select jsonb_build_object('answered', count(*), 'correct', count(*) filter (where correct)) from public.plays where user_id = u.id and answered_at is not null)
      || (select jsonb_build_object('duels', count(*), 'won', count(*) filter (where quiz.result(g, u.id) = 'won')) from public.games g where kind = 'duel' and status = 'done' and u.id in (p1, p2)),
    'toReview', case when u.role = 'user' then 0 else (select count(*) from public.questions where status = 'pending')
      + (select count(distinct r.question_id) from public.reports r join public.questions q on q.id = r.question_id where q.status = 'approved') end);
end $$;
create function public.get_progress() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u public.players := quiz.me();
begin
  return (select jsonb_agg(jsonb_build_object('id', c.id, 'total', coalesce(x.total, 0), 'known', coalesce(x.known, 0)) order by c.n)
    from unnest(array['mose', 'geschichte', 'weisheit', 'propheten', 'evangelien', 'apostel']) with ordinality as c(id, n)
    left join (select q.category, count(*) total, count(*) filter (where exists (select 1 from public.plays p where p.question_id = q.id and p.user_id = u.id and p.correct)) known
      from public.questions q where q.status = 'approved' group by q.category) x on x.category = c.id);
end $$;
create function public.delete_account() returns void language plpgsql security definer set search_path = '' as $$
declare u public.players := quiz.me();
begin
  delete from auth.users where id = u.id;
end $$;

-- Freunde
create function quiz.are_friends(a uuid, b uuid) returns boolean language sql stable set search_path = '' as $$
  select exists (select 1 from public.friendships where accepted and ((from_id = a and to_id = b) or (from_id = b and to_id = a)))
$$;
create function public.get_friends() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u public.players := quiz.me();
begin
  return (with f as (select p.id, p.name, p.name_key, f.accepted, f.from_id = u.id as outgoing from public.friendships f
      join public.players p on p.id = case when f.from_id = u.id then f.to_id else f.from_id end where u.id in (f.from_id, f.to_id))
    select jsonb_build_object(
      'friends', coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name) order by name_key) filter (where accepted), '[]'),
      'incoming', coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name) order by name_key) filter (where not accepted and not outgoing), '[]'),
      'outgoing', coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name) order by name_key) filter (where not accepted and outgoing), '[]')) from f);
end $$;
create function quiz.befriend(p_from uuid, p_to uuid, p_accepted boolean) returns void language plpgsql set search_path = '' as $$
begin
  if p_from = p_to then perform quiz.fail('Das bist du selbst.'); end if;
  update public.friendships set accepted = true where from_id = p_to and to_id = p_from;
  if found then return; end if;
  insert into public.friendships values (p_from, p_to, p_accepted)
    on conflict (from_id, to_id) do update set accepted = public.friendships.accepted or excluded.accepted;
end $$;
create function public.request_friend(p_name text) returns void language plpgsql security definer set search_path = '' as $$
declare u public.players := quiz.me(); v_other uuid;
begin
  if (select count(*) from public.friendships where from_id = u.id and not accepted) >= 50 then perform quiz.fail('Du hast sehr viele offene Anfragen. Bitte warte, bis einige beantwortet sind.'); end if;
  select id into v_other from public.players where name_key = lower(btrim(p_name)) and not deleted;
  if v_other is null then perform quiz.fail('Diesen Namen gibt es nicht.'); end if;
  perform quiz.befriend(u.id, v_other, false);
end $$;
create function public.accept_friend(p_id uuid) returns void language plpgsql security definer set search_path = '' as $$
declare u public.players := quiz.me();
begin
  update public.friendships set accepted = true where from_id = p_id and to_id = u.id;
  if not found then perform quiz.fail('Diese Anfrage gibt es nicht mehr.'); end if;
end $$;
create function public.remove_friend(p_id uuid) returns void language plpgsql security definer set search_path = '' as $$
declare u public.players := quiz.me();
begin
  delete from public.friendships where (from_id = p_id and to_id = u.id) or (from_id = u.id and to_id = p_id);
end $$;
create function public.accept_invite(p_code text) returns void language plpgsql security definer set search_path = '' as $$
declare u public.players := quiz.me(); v_other uuid;
begin
  select id into v_other from public.players where invite_code = p_code and not deleted;
  if v_other is null then perform quiz.fail('Dieser Einladungslink ist ungültig.'); end if;
  perform quiz.befriend(v_other, u.id, true);
end $$;

-- Spielen
create function public.get_games() returns jsonb language plpgsql security definer set search_path = '' as $$
declare u public.players := quiz.me(); r record; v jsonb := '[]';
begin
  for r in select id from public.games where kind = 'duel' and u.id in (p1, p2) order by status, updated_at desc limit 30 loop
    v := v || jsonb_build_array(quiz.game_json(quiz.load_game(r.id, u.id), u.id));
  end loop;
  return v;
end $$;
create function public.get_game(p_id bigint) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u public.players := quiz.me();
begin
  return quiz.game_json(quiz.load_game(p_id, u.id), u.id);
end $$;
create function public.start_solo(p_level text, p_category text) returns bigint language plpgsql security definer set search_path = '' as $$
declare u public.players := quiz.me(); v_ids bigint[]; v_game bigint;
begin
  -- Ungesehene Fragen zuerst, eigene zuletzt; im Durchgang wird es schwerer.
  select array_agg(id order by rate desc) into v_ids from (
    select q.id, quiz.rate(q.answered, q.correct) as rate from public.questions q
    left join (select question_id, max(served_at) as last from public.plays where user_id = u.id group by question_id) s on s.question_id = q.id
    where q.status = 'approved' and (coalesce(p_level, '') = '' or quiz.level(q.answered, q.correct) = p_level)
      and (coalesce(p_category, '') = '' or q.category = p_category)
    order by q.author_id = u.id, s.last nulls first, random() limit quiz.solo_length()) x;
  if v_ids is null then perform quiz.fail('Dafür gibt es noch keine geprüften Fragen. Wähle etwas anderes oder schlage selbst eine vor.'); end if;
  insert into public.games (kind, p1, rounds) values ('solo', u.id, 1) returning id into v_game;
  insert into public.game_questions (game_id, round, pos, category, question_id)
    select v_game, 0, n - 1, coalesce(nullif(p_category, ''), 'gemischt'), q from unnest(v_ids) with ordinality as x(q, n);
  return v_game;
end $$;
create function public.start_duel(p_opponent uuid) returns bigint language plpgsql security definer set search_path = '' as $$
declare u public.players := quiz.me(); v_rounds int; v_old bigint; v_game bigint;
begin
  if not quiz.are_friends(u.id, p_opponent) then perform quiz.fail('Ihr müsst erst befreundet sein.'); end if;
  select id into v_old from public.games where kind = 'duel' and status = 'active' and u.id in (p1, p2) and p_opponent in (p1, p2);
  if v_old is not null and (quiz.load_game(v_old, u.id)).status = 'active' then perform quiz.fail('Zwischen euch läuft schon ein Duell.'); end if;
  select least(quiz.duel_rounds(), count(*) / quiz.per_round()) into v_rounds from public.questions where status = 'approved';
  if v_rounds = 0 then perform quiz.fail('Für ein Duell braucht es mindestens ' || quiz.per_round() || ' geprüfte Fragen.'); end if;
  insert into public.games (kind, p1, p2, rounds) values ('duel', u.id, p_opponent, v_rounds) returning id into v_game;
  return v_game;
exception when unique_violation then
  raise exception 'Zwischen euch läuft schon ein Duell.' using errcode = 'P0001';
end $$;
create function public.choose_category(p_id bigint, p_category text) returns void language plpgsql security definer set search_path = '' as $$
declare u public.players := quiz.me(); g public.games := quiz.load_game(p_id, u.id); t record; v_ids bigint[];
begin
  select * into t from quiz.turn(g);
  if t.phase <> 'choose' or t.player <> u.id then perform quiz.fail('Du bist gerade nicht mit Wählen dran.'); end if;
  if not coalesce(p_category = any (quiz.choices(g.id, t.round)), false) then perform quiz.fail('Diese Kategorie steht nicht zur Wahl.'); end if;
  -- Bevorzugt Fragen, die beide noch nicht kennen und die keiner von beiden geschrieben hat.
  select array_agg(id) into v_ids from (select q.id from quiz.unused(g.id) q where p_category in ('gemischt', q.category)
    order by q.author_id in (g.p1, g.p2), (select count(distinct p.user_id) from public.plays p where p.question_id = q.id and p.user_id in (g.p1, g.p2)), random()
    limit quiz.per_round()) x;
  if coalesce(cardinality(v_ids), 0) < quiz.per_round() then
    -- Nur wenn während des Duells Fragen aus dem Spiel genommen wurden: vorzeitig werten.
    update public.games set status = 'done', rounds = t.round where id = g.id;
    return;
  end if;
  insert into public.game_questions (game_id, round, pos, category, question_id)
    select g.id, t.round, n - 1, p_category, q from unnest(v_ids) with ordinality as x(q, n);
  update public.games set updated_at = now() where id = g.id;
end $$;
-- Nächste offene Frage, ohne Lösung; startet die Uhr.
create function public.next_question(p_id bigint) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u public.players := quiz.me(); g public.games := quiz.load_game(p_id, u.id); t record; gq public.game_questions; p public.plays; q public.questions; v_missed int := 0;
begin
  loop
    select * into t from quiz.turn(g);
    if t.phase <> 'play' or t.player <> u.id then return jsonb_build_object('over', true, 'missed', v_missed); end if;
    select x.* into gq from public.game_questions x where x.game_id = g.id and x.round = t.round
      and not exists (select 1 from public.plays y where y.game_question_id = x.id and y.user_id = u.id and y.answered_at is not null) order by x.pos limit 1;
    select * into p from public.plays where game_question_id = gq.id and user_id = u.id;
    exit when p.id is null or now() <= p.served_at + make_interval(secs => quiz.seconds() + 3);
    -- Seite verlassen und Zeit abgelaufen: falsch, zählt aber nicht für die Schwierigkeit.
    perform quiz.close_play(g, p, null, false);
    v_missed := v_missed + 1;
    select * into g from public.games where id = g.id;
  end loop;
  if p.id is null then
    insert into public.plays (game_question_id, question_id, user_id, option_order)
      values (gq.id, gq.question_id, u.id, (select array_agg(n::smallint order by random()) from generate_series(0, 3) n)) returning * into p;
  end if;
  select * into q from public.questions where id = gq.question_id;
  return jsonb_build_object('playId', p.id, 'type', q.type, 'text', q.text, 'category', q.category, 'level', quiz.level(q.answered, q.correct),
    'options', (select jsonb_agg(jsonb_build_object('id', n, 'text', q.options[o + 1]) order by n) from unnest(p.option_order) with ordinality as x(o, n)),
    'nr', gq.pos + 1, 'of', (select count(*) from public.game_questions where game_id = g.id and round = t.round),
    'msLeft', greatest(0, floor(extract(epoch from p.served_at + make_interval(secs => quiz.seconds()) - now()) * 1000)),
    'seconds', quiz.seconds(), 'missed', v_missed);
end $$;
create function public.answer_question(p_id bigint, p_play bigint, p_option int) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u public.players := quiz.me(); g public.games := quiz.load_game(p_id, u.id); p public.plays; q public.questions; v_late boolean; v_correct boolean;
begin
  select x.* into p from public.plays x join public.game_questions gq on gq.id = x.game_question_id where x.id = p_play and x.user_id = u.id and gq.game_id = g.id;
  if p.id is null or g.status = 'done' then perform quiz.fail('Diese Frage ist nicht offen.'); end if;
  if p.answered_at is not null then perform quiz.fail('Diese Frage hast du schon beantwortet.'); end if;
  if p_option not between 1 and 4 then perform quiz.fail('Diese Antwort gehört nicht zur Frage.'); end if;
  v_late := now() > p.served_at + make_interval(secs => quiz.seconds() + 3);
  v_correct := quiz.close_play(g, p, case when not v_late then p.option_order[p_option] end, true);
  select * into q from public.questions where id = p.question_id;
  return jsonb_build_object('correct', v_correct, 'late', v_late, 'questionId', q.id, 'correctOptionId', array_position(p.option_order, q.correct_option),
    'book', q.book, 'chapter', q.chapter, 'verseFrom', q.verse_from, 'verseTo', q.verse_to, 'explanation', q.explanation,
    'level', quiz.level(q.answered, q.correct), 'percent', case when q.answered >= 5 then round(100.0 * q.correct / q.answered) end);
end $$;
create function public.give_up(p_id bigint) returns void language plpgsql security definer set search_path = '' as $$
declare u public.players := quiz.me(); g public.games := quiz.load_game(p_id, u.id);
begin
  if g.status = 'done' then perform quiz.fail('Das Spiel ist schon beendet.'); end if;
  update public.games set status = 'done', forfeited_by = u.id, updated_at = now() where id = g.id;
end $$;

-- Fragen vorschlagen
create function public.my_questions() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u public.players := quiz.me();
begin
  return (select coalesce(jsonb_agg(quiz.question_json(q) order by q.id desc), '[]') from public.questions q where q.author_id = u.id);
end $$;
create function public.submit_question(p_question jsonb) returns bigint language plpgsql security definer set search_path = '' as $$
declare u public.players := quiz.me(); v public.questions := quiz.parse_question(p_question); v_id bigint;
begin
  if (select count(*) from public.questions where author_id = u.id and status = 'pending') >= 30 then perform quiz.fail('Du hast schon 30 Fragen in der Prüfung. Bitte warte, bis einige geprüft sind.'); end if;
  insert into public.questions (text, options, correct_option, explanation, book, chapter, verse_from, verse_to, category, author_id)
    values (v.text, v.options, v.correct_option, v.explanation, v.book, v.chapter, v.verse_from, v.verse_to, v.category, u.id) returning id into v_id;
  return v_id;
end $$;
create function public.revise_question(p_id bigint, p_question jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare u public.players := quiz.me();
begin
  perform 1 from public.questions where id = p_id and author_id = u.id and status in ('pending', 'rejected') for update;
  if not found then perform quiz.fail('Diese Frage lässt sich nicht mehr ändern.'); end if;
  perform quiz.write_question(p_id, quiz.parse_question(p_question));
  update public.questions set status = 'pending', reviewer_id = null where id = p_id;
end $$;
create function public.withdraw_question(p_id bigint) returns void language plpgsql security definer set search_path = '' as $$
declare u public.players := quiz.me();
begin
  delete from public.questions where id = p_id and author_id = u.id and status in ('pending', 'rejected');
  if not found then perform quiz.fail('Diese Frage lässt sich nicht mehr zurückziehen.'); end if;
end $$;
create function public.report_question(p_id bigint, p_reason text) returns void language plpgsql security definer set search_path = '' as $$
declare u public.players := quiz.me(); v text := left(quiz.clean(p_reason), 300);
begin
  if length(v) < 5 then perform quiz.fail('Bitte beschreibe kurz, was nicht stimmt.'); end if;
  if not exists (select 1 from public.plays where user_id = u.id and question_id = p_id and answered_at is not null) then perform quiz.fail('Du kannst nur Fragen melden, die du beantwortet hast.'); end if;
  insert into public.reports (question_id, user_id, reason) values (p_id, u.id, v) on conflict (question_id, user_id) do update set reason = excluded.reason;
end $$;

-- Prüfen
create function public.get_review() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform quiz.reviewer();
  return jsonb_build_object(
    'pending', (select coalesce(jsonb_agg(quiz.question_json(q) || jsonb_build_object('similar', (select coalesce(jsonb_agg(s.text), '[]') from (
        select text from public.questions x where x.status = 'approved' and x.book = q.book and x.chapter = q.chapter limit 5) s)) order by q.id), '[]')
      from (select * from public.questions where status = 'pending' order by id limit 50) q),
    'reported', (select coalesce(jsonb_agg(quiz.question_json(q) || jsonb_build_object('reports', (select jsonb_agg(reason order by created_at) from public.reports where question_id = q.id)) order by q.id), '[]')
      from public.questions q where q.status = 'approved' and exists (select 1 from public.reports where question_id = q.id)));
end $$;
create function public.review_question(p_id bigint, p_action text, p_note text, p_question jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare u public.players := quiz.reviewer(); q public.questions; v_note text := left(btrim(coalesce(p_note, '')), 500);
begin
  select * into q from public.questions where id = p_id for update;
  if q.status is distinct from 'pending' then perform quiz.fail('Diese Frage wurde schon geprüft.'); end if;
  if q.author_id = u.id and u.role <> 'admin' then perform quiz.fail('Eigene Fragen muss jemand anderes prüfen.'); end if;
  if p_action = 'approve' then
    if p_question is not null then perform quiz.write_question(p_id, quiz.parse_question(p_question)); end if;
    update public.questions set status = 'approved', reviewer_id = u.id, review_note = v_note where id = p_id;
  elsif p_action = 'reject' then
    if v_note = '' then perform quiz.fail('Bitte begründe kurz, was nicht passt.'); end if;
    update public.questions set status = 'rejected', reviewer_id = u.id, review_note = v_note where id = p_id;
  else perform quiz.fail('Unbekannte Aktion.');
  end if;
end $$;
create function public.resolve_reports(p_id bigint, p_retire boolean) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform quiz.reviewer();
  delete from public.reports where question_id = p_id;
  if p_retire then update public.questions set status = 'retired' where id = p_id and status = 'approved'; end if;
end $$;

-- Prüf-Team
create function public.get_team() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform quiz.admin();
  return (select coalesce(jsonb_agg(jsonb_build_object('name', name, 'role', role) order by name_key), '[]') from public.players where role <> 'user');
end $$;
create function public.set_reviewer(p_name text, p_reviewer boolean) returns void language plpgsql security definer set search_path = '' as $$
declare o public.players;
begin
  perform quiz.admin();
  select * into o from public.players where name_key = lower(btrim(p_name)) and not deleted;
  if o.id is null then perform quiz.fail('Diesen Namen gibt es nicht.'); end if;
  if o.role = 'admin' then perform quiz.fail('Admins lassen sich hier nicht ändern.'); end if;
  update public.players set role = case when p_reviewer then 'reviewer' else 'user' end where id = o.id;
end $$;

-- ---------- Rechte ----------
revoke all on schema quiz from public, anon, authenticated;
revoke all on all functions in schema quiz from public, anon, authenticated;
do $$
declare f text;
begin
  foreach f in array array['get_me()', 'get_progress()', 'delete_account()', 'get_friends()', 'request_friend(text)', 'accept_friend(uuid)', 'remove_friend(uuid)',
    'accept_invite(text)', 'get_games()', 'get_game(bigint)', 'start_solo(text, text)', 'start_duel(uuid)', 'choose_category(bigint, text)', 'next_question(bigint)',
    'answer_question(bigint, bigint, int)', 'give_up(bigint)', 'my_questions()', 'submit_question(jsonb)', 'revise_question(bigint, jsonb)', 'withdraw_question(bigint)',
    'report_question(bigint, text)', 'get_review()', 'review_question(bigint, text, text, jsonb)', 'resolve_reports(bigint, boolean)', 'get_team()', 'set_reviewer(text, boolean)'] loop
    execute 'revoke all on function public.' || f || ' from public, anon';
    execute 'grant execute on function public.' || f || ' to authenticated';
  end loop;
end $$;
revoke all on function public.name_available(text), public.invite_name(text) from public;
grant execute on function public.name_available(text), public.invite_name(text) to anon, authenticated;

commit;
notify pgrst, 'reload schema';
select 'Fertig! Die Bibelquiz-Datenbank ist eingerichtet.' as ergebnis;
