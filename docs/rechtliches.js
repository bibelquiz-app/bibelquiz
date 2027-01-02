import { EMAIL, NAME, ORT, STRASSE } from './betreiber.js';
import { h } from './lib.js';

const lines = (...parts) => parts.flatMap((p, i) => (i ? [h('br'), p] : [p]));
const mail = () => h('a', { href: `mailto:${EMAIL}` }, EMAIL);
const address = () => h('p', null, lines(NAME || '[Name fehlt noch]', STRASSE || '[Straße und Hausnummer fehlen noch]', ORT || '[Postleitzahl und Ort fehlen noch]'));
const out = (href, text) => h('a', { href, target: '_blank', rel: 'noopener noreferrer' }, text);
const section = (title, ...body) => [h('h2', null, title), ...body.map((b) => (typeof b === 'string' ? h('p', null, b) : b))];
const list = (...items) => h('ul', null, items.map((i) => h('li', null, i)));

export const footer = () => h('footer', null, h('a', { href: '#/impressum' }, 'Impressum'), h('a', { href: '#/datenschutz' }, 'Datenschutz'));

export const imprintView = () => h('div', { className: 'legal' },
  h('h1', null, 'Impressum'),
  section('Anbieter', address()),
  section('Kontakt', h('p', null, 'E-Mail: ', mail())),
  section('Über dieses Angebot',
    'Das Bibelquiz ist ein privates, kostenloses Angebot ohne Werbung. Die Fragen stammen von den Spielerinnen und Spielern und werden vor der Aufnahme einmal geprüft. Fehler kannst du nach jeder Antwort über „Fehler melden“ mitteilen.',
    'Die Links zu den Bibelstellen führen zu bibleserver.com. Für die Inhalte dort ist der jeweilige Anbieter verantwortlich.'),
  section('Schriften', 'Bricolage Grotesque und Onest, SIL Open Font License 1.1.'));

export const privacyView = () => h('div', { className: 'legal' },
  h('h1', null, 'Datenschutz'),
  h('div', { className: 'card' }, h('h3', null, 'Kurz gesagt'), list(
    'Wir brauchen von dir nur eine E-Mail-Adresse, ein Passwort und einen Spielernamen.',
    'Andere sehen deinen Spielernamen, aber nie deine E-Mail-Adresse.',
    'Es gibt keine Werbung und keine Auswertung deines Verhaltens zu Werbezwecken.',
    'Du kannst dein Konto jederzeit selbst im Profil löschen.')),
  section('Für Kinder und Eltern',
    'Bist du unter 16? Dann frag bitte zuerst deine Eltern, ob du dich anmelden darfst. Nimm einen Spielernamen, der nicht dein echter Name ist, und schreibe keine persönlichen Dinge wie Adresse, Schule oder Telefonnummer in deine Fragen.',
    h('p', null, 'Eltern können jederzeit nachfragen, welche Daten ihres Kindes gespeichert sind, oder das Konto löschen lassen. Dafür genügt eine E-Mail an ', mail(), '. Im Quiz gibt es keinen Chat und keine privaten Nachrichten.')),
  section('Wer ist verantwortlich?', address(), h('p', null, 'E-Mail: ', mail())),
  section('Welche Daten wir speichern', list(
    'Konto: E-Mail-Adresse, Passwort (nur verschlüsselt als Prüfwert, niemand kann es lesen), Spielername, Zeitpunkt der Anmeldung',
    'Spiel: deine Spiele und Antworten mit Zeitpunkt, Punkte, Freundesliste, laufende Suche nach einem Gegner und Herausforderungen zu Duellen, wer dich eingeladen hat, ob du die App auf dem Startbildschirm nutzt, Lob für Fragen und gemerkte Fragen',
    'Mitteilungen, falls du sie einschaltest: die Zustelladresse und die Schlüssel deines Geräts und welche Mitteilungen du möchtest',
    'Bibellese: welche Kapitel du als gelesen abhakst, mit Datum, und falls du einen Leseplan nutzt: welcher es ist und welche Abschnitte du abgehakt hast',
    'Profilbild, falls du eines auswählst: ein Symbol mit Farbe oder ein eigenes Bild. Die App verkleinert das Bild schon auf deinem Gerät und entfernt dabei Angaben wie den Aufnahmeort. Du kannst es jederzeit ändern oder löschen; mit deinem Konto wird es auch gelöscht.',
    'Beiträge: Fragen, die du vorschlägst, und Fehler, die du meldest'),
    'Wir brauchen diese Daten, damit du dich anmelden, spielen und deinen Fortschritt sehen kannst (Art. 6 Abs. 1 Buchstabe b DSGVO). Ohne sie kannst du das Quiz nicht nutzen. Wie oft eine Frage richtig beantwortet wird, werten wir aus, um ihre Schwierigkeit zu berechnen (Art. 6 Abs. 1 Buchstabe f DSGVO). Unser Interesse dabei ist ein faires Quiz.'),
  section('Wer was sieht', list(
    'Unter der Lösung einer Frage, die du eingereicht hast, steht für alle dein Spielername.',
    'Was du als gelesen abhakst, sieht kein anderer Spieler.',
    'Alle angemeldeten Spieler sehen deinen Spielernamen und deine Punkte (insgesamt und in dieser Woche) in der Rangliste und können dich von dort zu einem Duell herausfordern. Außerdem kannst du als zufälliger Gegner vorgeschlagen werden; dabei sieht die andere Person deinen Spielernamen und deine Stufe. Beides kannst du im Profil unter „Konto“ abschalten.',
    'Freunde sehen deinen Spielernamen, eure Duelle gegeneinander samt Statistik, deinen Beitrag zum gemeinsamen Wochenziel, dein Ergebnis der Tagesrunde, deinen Rekord bei „Wie weit kommst du?“ sowie deine Stufe, Punkte, Serie und wie viel Prozent deiner Antworten richtig waren.',
    'Dein Profilbild ist freiwillig. Ein Symbol erscheint sofort neben deinem Spielernamen, zum Beispiel in der Rangliste und in Duellen. Ein eigenes Bild schaut sich der Betreiber vorher an; erst nach der Freigabe sehen es andere: deine Freunde auch groß, alle anderen nur klein. Bist du unter 16, nimm bitte kein Foto von dir.',
    'Wer deinen Einladungslink hat, sieht deinen Spielernamen.',
    'Wer Fragen prüft, sieht bei einem Vorschlag den Spielernamen, bei Fehlermeldungen nur den Text.',
    'Der Betreiber kann die gespeicherten Daten einsehen, soweit das für den Betrieb nötig ist, aber keine Passwörter.')),
  section('Technische Dienstleister',
    h('p', null, h('b', null, 'GitHub Pages'), ' (GitHub, Inc., USA) liefert die Seiten der App aus. GitHub speichert dabei die IP-Adresse aller Besucher aus Sicherheitsgründen. Mehr dazu in der ', out('https://docs.github.com/de/site-policy/privacy-policies/github-general-privacy-statement', 'Datenschutzerklärung von GitHub'), '.'),
    h('p', null, h('b', null, 'Supabase'), ' betreibt Anmeldung und Datenbank. Die Datenbank steht in Frankfurt am Main. In technischen Protokollen werden auch IP-Adressen erfasst. Mehr dazu in der ', out('https://supabase.com/privacy', 'Datenschutzerklärung von Supabase'), '.'),
    h('p', null, h('b', null, 'Google (Gmail)'), ' verschickt die E-Mails zur Anmeldung und für ein neues Passwort. Dabei verarbeitet Google deine E-Mail-Adresse. Mehr dazu in der ', out('https://policies.google.com/privacy?hl=de', 'Datenschutzerklärung von Google'), '.'),
    'Wir nutzen diese Dienste, um das Quiz sicher und zuverlässig anbieten zu können (Art. 6 Abs. 1 Buchstabe b und f DSGVO). Bei allen dreien können Daten auch außerhalb der EU verarbeitet werden, vor allem in den USA. Nach Angaben der Anbieter geschieht das auf Grundlage der dafür vorgesehenen Regelungen, etwa der Standardvertragsklauseln der EU. Näheres steht in den verlinkten Erklärungen.'),
  section('Mitteilungen aufs Gerät',
    'Mitteilungen bekommst du nur, wenn du sie selbst einschaltest (Einwilligung, Art. 6 Abs. 1 Buchstabe a DSGVO, § 25 Abs. 1 TDDDG). Bist du unter 16, frag bitte zuerst deine Eltern. Im Profil kannst du sie jederzeit wieder ausschalten; dann löschen wir die Zustelladresse deines Geräts.',
    'Zugestellt werden sie vom Dienst deines Browsers oder Geräts: Apple, Google, Mozilla oder Microsoft. Er erfährt, dass und wann dein Gerät eine Mitteilung vom Bibelquiz bekommt. Den Inhalt kann er nicht lesen, weil wir ihn verschlüsseln. Auch diese Anbieter können Daten außerhalb der EU verarbeiten.'),
  section('Speicher in deinem Browser', 'Die App speichert in deinem Browser, dass du angemeldet bist, ob Fragen vorgelesen werden sollen, welche Schwierigkeit und welches Aussehen du gewählt hast, ob du Mitteilungen möchtest, ob du beim Zählen der Nutzung nicht mitmachen willst, und kurzzeitig eine offene Einladung. Das ist nötig, damit sie funktioniert (§ 25 Abs. 2 TDDDG). Cookies zur Werbung oder Auswertung gibt es nicht.'),
  section('Wie die App genutzt wird',
    'Damit wir die App verbessern können, zählen wir, wie oft welche Seiten und Knöpfe benutzt werden und mit welcher Art von Gerät (zum Beispiel „iPhone, als App“) und Bildschirmgröße. Außerdem zählen wir, wo technische Fehler auftreten und wie lange etwas lädt. Gespeichert werden nur Tagessummen ohne Namen, höchstens 400 Tage lang. Deine Antworten und Texte gehören nicht dazu.',
    'Damit niemand doppelt zählt, merkt sich die Datenbank bis zum Ende des Tages, welche Knöpfe, Seiten, Geräte und Fehler bei dir schon gezählt sind. In der folgenden Nacht wird das gelöscht. Andere Anbieter bekommen diese Zahlen nicht, und wir erstellen kein Profil von dir.',
    'Grundlage ist unser Interesse an einer App, die sich gut bedienen lässt (Art. 6 Abs. 1 Buchstabe f DSGVO). Du kannst jederzeit widersprechen: Schalte dazu im Profil unter „Konto“ das Feld „Beim Verbessern helfen“ aus.'),
  section('Vorlesen', 'Wenn du „Vorlesen“ einschaltest, spricht eine Stimme, die auf deinem Gerät vorhanden ist. Wir nehmen nichts auf und bekommen davon nichts mit.'),
  section('Links zu Bibleserver', 'Erst wenn du auf einen Link zu einer Bibelstelle klickst, erfährt bibleserver.com deine IP-Adresse. Vorher werden keine Daten dorthin übertragen.'),
  section('Wie lange wir speichern', 'Wir speichern deine Daten, bis du dein Konto löschst. Deine Bibellese kannst du jederzeit selbst zurücksetzen; 7 Tage lang lässt sie sich wiederherstellen, danach wird sie gelöscht. Beim Löschen verschwinden E-Mail-Adresse, Zugang, Spielername, Freundesliste, Punkte, Bibellese und Fragen, die noch nicht freigegeben sind. Freigegebene Fragen und deine bisherigen Antworten bleiben ohne deinen Namen erhalten, damit das Quiz und die Duelle anderer weiter funktionieren.'),
  section('Deine Rechte',
    h('p', null, 'Du kannst Auskunft über deine Daten verlangen, sie berichtigen, löschen oder einschränken lassen und sie in einem gängigen Format erhalten. Du kannst auch einer Verarbeitung widersprechen, die auf unserem Interesse beruht (Art. 15 bis 21 DSGVO). Schreib dafür an ', mail(), '.'),
    'Außerdem kannst du dich bei einer Datenschutz-Aufsichtsbehörde beschweren, zum Beispiel bei der deines Bundeslandes.'),
  h('p', { className: 'small muted' }, 'Stand: Januar 2027'));
