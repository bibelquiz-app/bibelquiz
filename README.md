# Bibelquiz

Quiz-Web-App, deren Fragen von den Spielern kommen. Jede Frage hat vier Antworten und eine
Bibelstelle, die nach dem Beantworten mit Link zu Bibleserver (Elberfelder und Schlachter 2000) erscheint.

- `docs/` – die Oberfläche, wird von GitHub Pages ausgeliefert (kein Build-Schritt)
- `supabase/datenbank.sql` – Tabellen, Regeln und Spiellogik für Supabase
- `test/` – automatische Tests und ein lokaler Nachbau von Supabase

## Einrichten

1. **Datenbank:** Inhalt von `supabase/datenbank.sql` im SQL Editor von Supabase einfügen, „Run“ klicken.
2. **Zugangsdaten:** Project URL und Publishable key stehen in `docs/config.js` (die URL auch in `docs/index.html`).
   Secret key und Datenbank-Passwort gehören nie in dieses Projekt.
3. **GitHub Pages:** Settings → Pages → „Deploy from a branch“, Branch `main`, Ordner `/docs`.
4. **Adresse eintragen:** In Supabase unter Authentication → URL Configuration die Adresse der App
   (z. B. `https://name.github.io/bibelquiz/`) als Site URL und als Redirect URL eintragen.
5. **Admin werden:** In der App registrieren, dann im SQL Editor: `select quiz.make_admin('DeinSpielername');`
6. Freiwillig: `supabase/beispielfragen.sql` ausführen, um gleich losspielen zu können.
7. **E-Mail:** Vor dem Start mit anderen in Supabase einen eigenen SMTP-Dienst eintragen.

## Regeln

- Neue Fragen werden einmal geprüft. Prüfer können eigene Fragen nicht selbst freigeben, Admins schon.
- Schwierigkeit: `(richtig + 10) / (beantwortet + 16)`. Ab 75 % leicht, unter 50 % schwer. Es zählt nur die
  erste Antwort je Spieler; Autor und Prüfer der Frage zählen nicht.
- Duell: 6 Runden mit je 3 Fragen, 30 Sekunden je Frage. Wer 7 Tage nicht zieht, verliert.
- Zahlen ändern: Abschnitt „Stellschrauben“ in `supabase/datenbank.sql`.

## Entwickeln

Node.js ab Version 20, dann `npm install`, `npm test` und `npm start` (App lokal mit Beispielkonten).

Schriften: Bricolage Grotesque und Onest, SIL Open Font License (`docs/fonts/OFL.txt`).
