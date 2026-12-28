-- Freiwillig: 24 Beispielfragen zum Ausprobieren. Sie werden dem ersten Admin zugeordnet.
-- Wieder entfernen: im Bereich "Prüfen" gibt es dafür keinen Knopf; setze in der Tabelle "questions" status auf 'retired'.
insert into public.questions (text, options, correct_option, book, chapter, verse_from, verse_to, category, status, author_id)
select v.t, v.o, v.r, v.b, v.c, v.f, v.z, quiz.category(v.b), 'approved', a.id
from (values
  ('Wie heißt der Berg, auf dem Mose die Zehn Gebote empfing?', array['Zion', 'Karmel', 'Sinai', 'Tabor'], 2, 2, 19, 20, 20),
  ('Woraus machte Gott nach 1. Mose 2 den Menschen?', array['Aus Wasser', 'Aus einer Rippe', 'Aus Licht', 'Aus einem Erdenkloß'], 3, 1, 2, 7, 7),
  ('Wie viele Söhne hatte Jakob?', array['Sieben', 'Zwölf', 'Drei', 'Zehn'], 1, 1, 35, 22, 26),
  ('Wie lange dauerte der Regen der Sintflut?', array['150 Tage und Nächte', '12 Tage und Nächte', '40 Tage und Nächte', '7 Tage und Nächte'], 2, 1, 7, 12, 12),
  ('Mit welcher Waffe besiegte David Goliat?', array['Mit einem Bogen', 'Mit einer Schleuder', 'Mit einem Speer', 'Mit einer Keule'], 1, 9, 17, 49, 50),
  ('Welche Stadt fiel, nachdem das Volk sie umrundet und Posaunen geblasen hatte?', array['Hebron', 'Sichem', 'Jericho', 'Ai'], 2, 6, 6, 20, 20),
  ('Worum bat Salomo Gott im Traum zu Gibeon?', array['Um langes Leben', 'Um den Tod seiner Feinde', 'Um Reichtum', 'Um ein gehorsames Herz'], 3, 11, 3, 9, 9),
  ('Mit wie vielen Männern zog Gideon gegen die Midianiter?', array['70', '300', '10.000', '1.000'], 1, 7, 7, 7, 7),
  ('Womit wird der HERR in Psalm 23 verglichen?', array['Mit einem König', 'Mit einer Burg', 'Mit einem Hirten', 'Mit einem Adler'], 2, 19, 23, 1, 1),
  ('Was ist nach dem Psalm meines Fußes Leuchte?', array['Dein Name', 'Deine Sonne', 'Deine Güte', 'Dein Wort'], 3, 19, 119, 105, 105),
  ('Aus welchem Land kam Hiob?', array['Midian', 'Uz', 'Edom', 'Moab'], 1, 18, 1, 1, 1),
  ('Von welchem Tier soll der Faule lernen?', array['Vom Esel', 'Von der Biene', 'Vom Ochsen', 'Von der Ameise'], 3, 20, 6, 6, 6),
  ('In welche Stadt sollte Jona gehen?', array['Damaskus', 'Tharsis', 'Ninive', 'Babel'], 2, 32, 1, 2, 2),
  ('Wohin wurde Daniel geworfen, weil er weiter zu Gott betete?', array['In den Feuerofen', 'Ins Meer', 'In die Löwengrube', 'In eine Zisterne'], 2, 27, 6, 17, 17),
  ('Was sah Hesekiel auf einem weiten Feld liegen?', array['Schwerter', 'Goldene Schalen', 'Steintafeln', 'Totengebeine'], 3, 26, 37, 1, 2),
  ('Welchen Beruf hatte Amos, bevor er Prophet wurde?', array['Hirte', 'Fischer', 'Schmied', 'Schreiber'], 0, 30, 7, 14, 15),
  ('In welcher Stadt wurde Jesus geboren?', array['Bethlehem', 'Kapernaum', 'Nazareth', 'Jerusalem'], 0, 40, 2, 1, 1),
  ('Was verwandelte Jesus auf der Hochzeit zu Kana in Wein?', array['Milch', 'Wasser', 'Öl', 'Essig'], 1, 43, 2, 9, 9),
  ('Auf welchen Baum stieg Zachäus, um Jesus zu sehen?', array['Auf eine Palme', 'Auf einen Maulbeerbaum', 'Auf einen Feigenbaum', 'Auf einen Ölbaum'], 1, 42, 19, 4, 4),
  ('Wie viele Körbe voll blieben bei der Speisung der Fünftausend übrig?', array['Drei', 'Sieben', 'Fünf', 'Zwölf'], 3, 40, 14, 20, 21),
  ('Auf dem Weg in welche Stadt begegnete Saulus dem auferstandenen Jesus?', array['Damaskus', 'Rom', 'Antiochien', 'Ephesus'], 0, 44, 9, 3, 5),
  ('Welche ist nach Paulus die größte unter Glaube, Hoffnung und Liebe?', array['Der Glaube', 'Die Liebe', 'Alle sind gleich groß', 'Die Hoffnung'], 1, 46, 13, 13, 13),
  ('Auf welcher Insel war Johannes, als er die Offenbarung empfing?', array['Malta', 'Kreta', 'Zypern', 'Patmos'], 3, 66, 1, 9, 9),
  ('Was verkaufte Lydia, die Paulus in Philippi traf?', array['Töpferwaren', 'Purpur', 'Fische', 'Salben'], 1, 44, 16, 14, 14)
) as v(t, o, r, b, c, f, z)
cross join (select id from public.players where role = 'admin' and not deleted order by created_at limit 1) a;
select count(*) || ' Fragen sind jetzt im Spiel.' as ergebnis from public.questions where status = 'approved';
