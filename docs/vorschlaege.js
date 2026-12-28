// Vorschläge für falsche Antworten, ohne KI: erkennt Namen, Orte, Zahlen und Dinge in der richtigen Antwort
// und setzt Ähnliches aus der Bibel ein. Alles läuft im Browser, nichts wird verschickt.

// ---------- Namen ----------
// "A=B" sind Schreibweisen desselben Namens, "*A" wird erkannt, aber nie vorgeschlagen.
// art: nur innerhalb derselben Art wird auf andere Gruppen ausgewichen. hint: Frage deutet auf diese Gruppe hin.
const NAMES = [
  ['mann', 'at', 'Abraham=Abram, Isaak, Jakob, Esau, Josef=Joseph, Noah=Noa, Adam, Kain, Abel, Set=Seth, Henoch, Methusalah=Methusalem=Metuschelach, Lot, Laban, Ismael, Sem, Ham, Jafet=Japhet, Terach, Lamech, Melchisedek, Nahor, Betuel=Bethuel, Potifar=Potiphar'],
  ['mann', 'at', 'Ruben, Simeon, Levi, Juda, Dan, Naftali=Naphtali, Gad, Asser, Issaschar, Sebulon, Benjamin, Manasse, Ephraim'],
  ['mann', 'at', 'Mose, Aaron, Josua, Kaleb, Hur, Eleasar, Pinhas=Pinehas, Jitro=Jethro, Bileam, Balak, Korach=Korah, Nadab, Abihu, Bezalel, Achan'],
  ['mann', 'at', 'Gideon, Simson, Ehud, Otniel=Othniel, Schamgar=Samgar, Barak, Jeftah=Jephta, Tola, Jair, Ibzan, Elon, Abdon, Sisera, Boas'],
  ['mann', 'at', 'Saul, David, Salomo, Rehabeam, Jerobeam, Asa, Joschafat=Josaphat, Ahab, Jehu, Joasch=Joas, Usija=Ussija, Jotam, Ahas, Hiskia, Josia, Amon, Jojakim, Jojachin, Zedekia, Omri'],
  ['mann', 'at', 'Jonatan=Jonathan, Absalom, Joab, Abner, Uria=Urija, Isai, Eliab, Abinadab, Amnon, Adonija, Nabal, Ahitofel=Ahitophel, Zadok, Abjatar=Abjathar, Goliat=Goliath, Eli, Mefi-Boschet=Mephiboseth, Barsillai, Obed, Nabot=Naboth, Usa=Ussa'],
  ['mann', 'at', 'Samuel, Nathan, Elia, Elisa, Jesaja, Jeremia, Hesekiel, Daniel, Hosea, Joel, Amos, Obadja, Jona, Micha, Nahum, Habakuk, Zefanja=Zephanja, Haggai, Sacharja, Maleachi'],
  ['mann', 'at', 'Esra, Nehemia, Serubbabel, Mordechai=Mordokai, Haman, Hiob, Elifas=Eliphas, Bildad, Zofar=Zophar, Elihu, Schadrach=Sadrach, Meschach=Mesach, Abed-Nego=Abednego, Baruch, Gehasi, Naaman'],
  ['herrscher', 'at', 'Nebukadnezar, Kyrus=Kores, Darius, Belsazar, Ahasveros=Ahasverus, Artaxerxes=Artasasta, Sanherib, Salmanassar, Tiglat-Pileser=Tiglat-Pilesar, Neko=Necho, *Pharao'],
  ['mann', 'nt', 'Petrus=Simon Petrus=Kephas, Andreas, Jakobus, Johannes, Philippus, Bartholomäus, Thomas, Matthäus, Thaddäus, Matthias, Judas Iskariot=Judas, *Jesus=Jesus Christus=Christus'],
  ['mann', 'nt', 'Johannes der Täufer, Nikodemus, Josef von Arimathäa=Joseph von Arimathia, Lazarus, Zachäus, Bartimäus, Barabbas, Simon von Kyrene, Malchus, Zacharias, Simeon, Jairus, Nathanael'],
  ['herrscher', 'nt', 'Herodes, Pontius Pilatus=Pilatus, Kaiphas=Kajaphas, Hannas=Annas, Felix, Festus, Agrippa, Gallio'],
  ['mann', 'nt', 'Paulus=Saulus, Barnabas, Silas, Timotheus, Titus, Lukas, Markus, Stephanus, Apollos, Aquila, Kornelius, Hananias=Ananias, Philemon, Onesimus, Epaphras, Tychikus, Demas, Eutychus, Gamaliel, Agabus, Aristarchus, Trophimus, Gajus, Tertius, Demetrius, Theophilus'],
  ['frau', 'at', 'Eva, Sara=Sarai, Hagar, Rebekka, Rahel, Lea, Bilha, Silpa, Dina, Tamar, Ketura'],
  ['frau', 'at', 'Mirjam, Zippora, Rahab, Debora, Jael, Delila, Rut=Ruth, Noomi=Naemi, Orpa, Hanna, Peninna, Michal, Abigail=Abigajil, Batseba=Bathseba, Isebel, Atalja=Athalja, Hulda, Ester=Esther, Waschti=Vasthi, Gomer'],
  ['frau', 'nt', 'Maria, Marta=Martha, Elisabeth, Maria Magdalena, Salome, Johanna, Susanna, Hanna, Herodias, Lydia, Priszilla=Priska=Priscilla, Tabita=Tabitha=Dorkas, Phöbe, Saphira, Rhode, Damaris, Eunike, Lois'],
  ['engel', '', 'Gabriel, Michael, *Satan'],
  ['stadt', 'at', 'Jerusalem, Bethlehem, Hebron, Jericho, Ai, Bethel, Sichem, Gilgal, Silo, Beerscheba=Beerseba, Samaria, Gibeon, Sodom, Gomorra=Gomorrha, Gaza, Aschdod=Asdod, Mizpa, Jesreel, Dan'],
  ['stadt', 'at', 'Babel=Babylon, Ninive, Ur, Haran, Tyrus, Sidon, Damaskus, Susa, Tarsis=Tharsis, Joppe=Jafo, Hamat'],
  ['stadt', 'nt', 'Nazareth, Kapernaum, Bethanien, Kana, Bethsaida, Emmaus, Cäsarea, Chorazin, Nain, Tiberias, Sychar, Jericho, Jerusalem, Bethlehem'],
  ['stadt', 'nt', 'Rom, Korinth, Ephesus, Philippi, Thessalonich, Athen, Antiochia=Antiochien, Kolossä, Beröa, Lystra, Derbe, Ikonion=Ikonium, Troas, Tarsus, Milet, Smyrna, Pergamon=Pergamus, Thyatira, Sardes, Philadelphia, Laodizea=Laodicea'],
  ['land', '', 'Ägypten, Kanaan, Assyrien, Syrien=Aram, Edom, Moab, Ammon, Midian, Persien, Saba, Kusch, Uz, Israel, Juda, Gosen, Philistäa', /land|volk|reich|königin/i],
  ['land', 'nt', 'Galiläa, Judäa, Samaria, Mazedonien, Griechenland, Galatien, Zilizien=Cilicien, Kappadozien, Syrien, Arabien, Spanien', /land|gebiet|provinz/i],
  ['berg', '', 'Sinai, Horeb, Karmel, Tabor, Nebo, Zion, Morija, Ararat, Hermon, Garizim, Ebal, Gilboa, Ölberg', /berg/i],
  ['fluss', '', 'Jordan, Nil, Euphrat, Tigris, Jabbok, Arnon, Kischon=Kison, Kidron', /fluss|bach|wasser/i],
  ['insel', '', 'Malta, Kreta, Zypern, Patmos, Samothrake, Rhodos', /insel/i],
  ['ort', '', 'Gethsemane, Golgatha=Golgotha, Bethesda, Siloah', null],
];
const TRIBES = 'Ruben, Simeon, Levi, Juda, Dan, Naftali, Gad, Asser, Issaschar, Sebulon, Benjamin, Ephraim, Manasse';

// ---------- Dinge ----------
// Geschlecht, Einzahl, Mehrzahl; "m!" = schwach gebeugt (den Löwen); ohne Mehrzahl: "–".
const THINGS = {
  tierVieh: 'm Esel Esel, n Kamel Kamele, n Pferd Pferde, n Schaf Schafe, n Lamm Lämmer, m Widder Widder, m Stier Stiere, m! Ochse Ochsen, f Ziege Ziegen, n Kalb Kälber, f Eselin Eselinnen, f Kuh Kühe',
  tierWild: 'm! Löwe Löwen, m! Bär Bären, m Wolf Wölfe, m Fuchs Füchse, m Hirsch Hirsche, m! Leopard Leoparden, f Schlange Schlangen, m Skorpion Skorpione, m Fisch Fische',
  tierVogel: 'f Taube Tauben, m! Rabe Raben, m Adler Adler, m Sperling Sperlinge, f Wachtel Wachteln, m Hahn Hähne, f Henne Hennen, m Storch Störche, m Geier Geier',
  tierKlein: 'f Heuschrecke Heuschrecken, f Ameise Ameisen, f Biene Bienen, f Mücke Mücken, f Fliege Fliegen, m Frosch Frösche, f Spinne Spinnen, m Wurm Würmer, f Motte Motten',
  pflanzen: 'm Feigenbaum Feigenbäume, m Ölbaum Ölbäume, m Weinstock Weinstöcke, m Dornbusch Dornbüsche, f Zeder Zedern, f Palme Palmen, f Terebinthe Terebinthen, f Eiche Eichen, m Mandelbaum Mandelbäume, m Granatapfelbaum Granatapfelbäume, m Maulbeerbaum Maulbeerbäume, f Zypresse Zypressen, f Lilie Lilien, f Distel Disteln',
  zweige: 'm Ölzweig Ölzweige, m Feigenzweig Feigenzweige, m Palmzweig Palmzweige, m Mandelzweig Mandelzweige, m Zedernzweig Zedernzweige, m Ysopzweig Ysopzweige',
  holz: 'n Akazienholz –, n Zedernholz –, n Zypressenholz –, n Olivenholz –, n Eichenholz –',
  speisen: 'n Brot Brote, m Wein –, n Wasser –, n Öl –, m Honig –, f Milch –, n Salz –, m Essig –, n Fleisch –, m Käse –, n Manna –, n Mehl –',
  fruechte: 'f Weintraube Weintrauben, f Feige Feigen, f Olive Oliven, m Granatapfel Granatäpfel, f Dattel Datteln, f Mandel Mandeln',
  stoffe: 'n Gold –, n Silber –, n Eisen –, n Kupfer –, f Bronze –, n Holz –, m Ton –, m Staub –, n Elfenbein –, m Weihrauch –, f Myrrhe –, f Narde –, m Balsam –, m Purpur –, n Leinen –',
  berufe: 'm Fischer Fischer, m! Hirte Hirten, m Zöllner Zöllner, m Zimmermann Zimmerleute, m Töpfer Töpfer, m Schmied Schmiede, m Zeltmacher Zeltmacher, m Arzt Ärzte, m Schreiber Schreiber, m Mundschenk Mundschenke, m Bäcker Bäcker, m Weber Weber, m Winzer Winzer, m Priester Priester, m! Soldat Soldaten, m Baumeister Baumeister, m Jäger Jäger, m Händler Händler, m König Könige, m! Prophet Propheten, m Richter Richter, m Silberschmied Silberschmiede, m Torhüter Torhüter, m Hauptmann Hauptleute',
  gegenstaende: 'n Schwert Schwerter, m Speer Speere, m Bogen Bögen, f Schleuder Schleudern, m Schild Schilde, m Stab Stäbe, m Stein Steine, m Hammer Hämmer, f Keule Keulen, f Axt Äxte, m Dolch Dolche, n Messer Messer, m Pfeil Pfeile, m Helm Helme',
  haus: 'm Krug Krüge, m Becher Becher, n Netz Netze, m Mantel Mäntel, f Lampe Lampen, f Schale Schalen, n Seil Seile, f Fackel Fackeln, m Korb Körbe, m Ring Ringe, f Krone Kronen, f Kette Ketten, f Schriftrolle Schriftrollen, f Leiter Leitern, f Waage Waagen, n Fell Felle, n Tuch Tücher, m Vorhang Vorhänge, m Leuchter Leuchter',
  instrumente: 'f Harfe Harfen, f Flöte Flöten, f Pauke Pauken, f Zither Zithern, f Trompete Trompeten, f Posaune Posaunen, f Zimbel Zimbeln',
  orte: 'm Berg Berge, m Garten Gärten, m Brunnen Brunnen, m Weinberg Weinberge, m Tempel Tempel, m Palast Paläste, m Turm Türme, m Fluss Flüsse, m See Seen, m Acker Äcker, m Stall Ställe, f Höhle Höhlen, f Wüste Wüsten, f Zisterne Zisternen, f Grube Gruben, f Synagoge Synagogen, f Stadt Städte, n Gefängnis Gefängnisse, n Zelt Zelte, n Feld Felder, n Tal Täler, n Dorf Dörfer, n Grab Gräber, n Haus Häuser, n Schiff Schiffe',
  natur: 'f Sonne Sonnen, m Mond Monde, m Stern Sterne, f Wolke Wolken, m Regenbogen Regenbögen, m Blitz Blitze, m Donner –, m Sturm Stürme, m Regen –, n Feuer –, n Erdbeben Erdbeben, m Hagel –, m Nebel –, m Tau –, m Schnee –, f Finsternis –',
  koerper: 'm Arm Arme, m Fuß Füße, m Mund Münder, m Finger Finger, m Kopf Köpfe, m Bart Bärte, f Hand Hände, f Zunge Zungen, f Stirn –, f Schulter Schultern, f Hüfte Hüften, f Ferse Fersen, f Rippe Rippen, n Auge Augen, n Ohr Ohren, n Knie Knie, n Haar Haare',
  werte: 'f Liebe –, f Hoffnung –, f Weisheit –, f Geduld –, f Gerechtigkeit –, f Freude –, f Treue –, f Barmherzigkeit –, f Demut –, f Gnade –, f Wahrheit –, f Sanftmut –, m Friede –, m Glaube –, m Mut –, m Fleiß –, m Gehorsam –, m Reichtum –',
  suenden: 'm Hochmut –, m Neid –, m Zorn –, m Geiz –, m Hass –, m Streit –, m Stolz –, m Unglaube –, f Lüge Lügen, f Habsucht –, f Trägheit –, f Eitelkeit –, f Furcht –',
  familie: 'm Vater Väter, m Bruder Brüder, m Sohn Söhne, m Onkel Onkel, m Schwiegervater Schwiegerväter, m! Neffe Neffen, m Großvater Großväter, f Mutter Mütter, f Schwester Schwestern, f Tochter Töchter, f Frau Frauen, f Tante Tanten, f Schwiegermutter Schwiegermütter, f Schwiegertochter Schwiegertöchter, f Magd Mägde, m Knecht Knechte',
  voelker: 'm Philister Philister, m Ägypter Ägypter, m Moabiter Moabiter, m Ammoniter Ammoniter, m Midianiter Midianiter, m Amalekiter Amalekiter, m Edomiter Edomiter, m Kanaaniter Kanaaniter, m Assyrer Assyrer, m Babylonier Babylonier, m Perser Perser, m Hetiter Hetiter, m Jebusiter Jebusiter, m Römer Römer, m Grieche Griechen, m Samariter Samariter',
  gruppen: 'm Pharisäer Pharisäer, m Sadduzäer Sadduzäer, m Levit Leviten, m Apostel Apostel, m Engel Engel, m Jünger Jünger',
  feste: 'n Passah –, n Purim –, n Laubhüttenfest –, n Wochenfest –, n Pfingsten –, m Versöhnungstag –',
};
const COLORS = 'Weiß, Schwarz, Rot, Blau, Grün, Gelb, Purpur';

// ---------- Zahlen ----------
const ONES = ['', 'ein', 'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht', 'neun', 'zehn', 'elf', 'zwölf', 'dreizehn', 'vierzehn', 'fünfzehn', 'sechzehn', 'siebzehn', 'achtzehn', 'neunzehn'];
const TENS = ['', '', 'zwanzig', 'dreißig', 'vierzig', 'fünfzig', 'sechzig', 'siebzig', 'achtzig', 'neunzig'];
function word(n) {
  if (n >= 1000) return (n < 2000 ? '' : word(Math.floor(n / 1000))) + 'tausend' + (n % 1000 ? word(n % 1000) : '');
  if (n >= 100) return (n < 200 ? '' : ONES[Math.floor(n / 100)]) + 'hundert' + (n % 100 ? word(n % 100) : '');
  if (n < 20) return ONES[n];
  return (n % 10 ? `${ONES[n % 10]}und` : '') + TENS[Math.floor(n / 10)];
}
const ORDINALS = ['', 'erst', 'zweit', 'dritt', 'viert', 'fünft', 'sechst', 'siebt', 'acht', 'neunt', 'zehnt', 'elft', 'zwölft', 'dreizehnt', 'vierzehnt', 'fünfzehnt', 'zwanzigst', 'dreißigst', 'vierzigst', 'fünfzigst', 'hundertst'];
const ORDINAL_VALUES = [...Array(16).keys(), 20, 30, 40, 50, 100];
const WORDS = new Map();
for (let n = 2; n < 1000; n++) WORDS.set(word(n), n);
for (let n = 1; n < 1000; n++) WORDS.set(word(n * 1000), n * 1000);
WORDS.set('einhundert', 100).set('eintausend', 1000);
const TYPICAL = [2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 14, 15, 20, 24, 30, 40, 50, 60, 70, 80, 90, 100, 120, 150, 200, 300, 400, 500, 600, 700, 800, 1000, 1200, 1500, 2000, 3000, 4000, 5000, 7000, 10000, 12000, 20000, 30000, 40000, 50000, 70000, 100000, 120000, 144000, 200000, 300000, 600000];

const shuffle = (list) => list.map((x) => [Math.random(), x]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
const capital = (text, like) => (/^\p{Lu}/u.test(like) ? text[0].toUpperCase() + text.slice(1) : text);

/** Zahlen ähnlicher Größe; bei krummen Zahlen auch krumme, damit die richtige nicht auffällt. */
function numbersNear(n) {
  const round = shuffle(TYPICAL.filter((x) => x !== n && x >= n / 4 && x <= n * 4)).sort((a, b) => Math.round(Math.abs(Math.log(a / n)) * 1.5) - Math.round(Math.abs(Math.log(b / n)) * 1.5));
  if (n <= 24 || n % 10 === 0) return round;
  const odd = [-0.31, -0.22, -0.14, -0.08, 0.06, 0.13, 0.24, 0.37].map((f) => Math.round(n * (1 + f)) + (Math.round(n * f) % 10 === 0 ? 1 : 0));
  return [...shuffle([...new Set(odd)].filter((x) => x !== n && x > 1)), ...round];
}
function numberIdeas(answer) {
  const found = [...answer.matchAll(/(?<![\p{L}\d.,])(\d{1,3}(?:[. \u00a0]\d{3})+|\d+)(?![\d\p{L}]|[.,]\d|\. ?\p{Lu})|(?<!\p{L})(\p{L}+)(?!\p{L})/gu)].map((m) => {
    if (m[1]) return { at: m.index, text: m[1], n: Number(m[1].replace(/\D/g, '')), show: (x) => (/\D/.test(m[1]) || (x >= 10000) ? x.toLocaleString('de-DE') : String(x)) };
    const low = m[2].toLowerCase();
    const times = low.endsWith('mal') && (low === 'einmal' ? 1 : WORDS.get(low.slice(0, -3)));
    if (times) return { at: m.index, text: m[2], n: times, show: (x) => capital(`${word(x)}mal`, m[2]) };
    if (WORDS.has(low)) return { at: m.index, text: m[2], n: WORDS.get(low), show: (x) => capital(word(x), m[2]) };
    const ord = low.match(/^(.+?)(e[nrs]?)$/);
    const i = ord ? ORDINALS.indexOf(ord[1]) : -1;
    if (i > 0) return { at: m.index, text: m[2], n: ORDINAL_VALUES[i], show: (x) => (ORDINAL_VALUES.includes(x) && x ? capital(ORDINALS[ORDINAL_VALUES.indexOf(x)] + ord[2], m[2]) : null), ordinal: true };
    return null;
  }).filter((x) => x && x.n > 0);
  if (!found.length) return null;
  const first = found[0].n;
  const most = /psalm\s*$/i.test(answer.slice(0, found[0].at)) ? 150 : Infinity;
  const near = (first === 1 ? shuffle([2, 3, 4, 5, 7]) : found[0].ordinal && first <= 12 ? shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12].filter((x) => x !== first)) : numbersNear(first)).filter((x) => x <= most);
  return near.map((x) => replaceAll(answer, found.map((f) => {
    // Mehrere verschiedene Zahlen wachsen im selben Verhältnis mit.
    const value = f.n === first ? x : TYPICAL.reduce((a, b) => (Math.abs(b - f.n * x / first) < Math.abs(a - f.n * x / first) ? b : a));
    return { ...f, to: f.show(value) };
  }))).filter(Boolean);
}
/** Setzt die Fundstellen neu ein; null, wenn eine davon keinen Ersatz hat. */
function replaceAll(text, spots) {
  let out = '';
  let pos = 0;
  for (const s of spots) {
    if (s.to == null) return null;
    out += text.slice(pos, s.at) + s.to;
    pos = s.at + s.text.length;
  }
  return out + text.slice(pos);
}

// ---------- Wörterbuch ----------
const index = new Map(); // kleingeschriebene Form → Fundstellen
const put = (form, hit) => { const key = form.toLowerCase(); index.set(key, [...(index.get(key) ?? []), { ...hit, form }]); };
const nameGroups = [...NAMES, ['stamm', '', TRIBES, /stamm|stämme/i], ['farbe', '', COLORS, /farb/i]].map(([art, time, list, hint]) => {
  const group = { art, time, hint, name: true };
  group.items = list.split(', ').map((raw) => {
    const forms = raw.replace('*', '').split('=');
    return { forms, main: forms[0], group, hidden: raw.startsWith('*') };
  });
  for (const item of group.items) for (const f of item.forms) { put(f, { item, kind: 'name' }); if (!/[sxzß]$/.test(f)) put(`${f}s`, { item, kind: 'genitiv' }); }
  return group;
});
const thingGroups = [];
for (const [name, list] of Object.entries(THINGS)) {
  const group = { items: [], topic: name, art: name.startsWith('tier') ? 'tier' : name };
  thingGroups.push(group);
  for (const raw of list.split(', ')) {
    const [g, one, many] = raw.split(' ');
    const item = { gender: g[0], main: one, forms: [one], one, many: many === '–' ? null : many, group };
    item.other = g.endsWith('!') ? item.many : one; // Wen- und Wem-Form
    item.dative = item.many && (/[ns]$/.test(item.many) ? item.many : `${item.many}n`);
    group.items.push(item);
    for (const f of new Set([one, item.other, item.many, item.dative])) if (f) put(f, { item, kind: 'ding' });
  }
}
const pattern = new RegExp(`(?<![\\p{L}-])(?:${[...index.keys()].sort((a, b) => b.length - a.length).join('|')})(?![\\p{L}-])`, 'giu');
const ARTICLE = /(?<!\p{L})(der|die|das|den|dem|des|ein|eine|einen|einem|einer|eines|vom|zum|zur|beim|am|im|ins|ans|(?:kein|mein|dein|sein|ihr|unser)(?:e[nmrs]?)?)(?!\p{L})/giu;

/** Welche Form eines Dings steht da? Liefert eine Funktion, die ein anderes Ding in dieselbe Form bringt. */
function shape(item, text, before, question) {
  const article = [...before.matchAll(ARTICLE)].at(-1)?.[1].toLowerCase();
  const toMany = /(?<!\p{L})(mit|von|aus|bei|zu|unter|vor|auf|in|an)\s+(\p{L}+\s+)?$/iu.test(before) || /^wem/i.test(question);
  const low = text.toLowerCase();
  const is = (f) => f?.toLowerCase() === low;
  const plural = item.many && (is(item.many) || is(item.dative)) && (!article ? true : article === 'die' ? item.gender !== 'f' || !is(item.one)
    : article === 'den' ? item.gender !== 'm' || (!is(item.one) && !is(item.other)) || /^wem/i.test(question) : /^(der|(kein|mein|dein|sein|ihr|unser)en?)$/.test(article) && !is(item.one) && !is(item.other));
  if (plural && (article || !is(item.one))) {
    const dative = (!is(item.many) || /n$/.test(item.many)) && (article === 'den' || (!article && toMany));
    return (x) => (dative || !is(item.many) ? x.dative : x.many);
  }
  const base = !article || /^(der|die|das|ein|eine|kein|mein|dein|sein|ihr|unser)$/.test(article);
  return (x) => (article && x.gender !== item.gender ? null : base ? x.one : x.other);
}

const same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * Ideen für falsche Antworten, beste zuerst. avoid: Texte, die nicht vorkommen sollen.
 * book: Nummer des Buchs (ab 40 Neues Testament), falls schon gewählt.
 */
export function wrongAnswers({ question = '', answer, book = 0, avoid = [] }) {
  answer = answer.trim();
  const ok = (list) => { const seen = [answer, ...avoid]; return list.filter((t) => t && t.length <= 120 && !seen.some((s) => same(s, t)) && seen.push(t)); };
  const numbers = numberIdeas(answer);
  if (numbers) return ok(numbers);

  const time = book ? (book >= 40 ? 'nt' : 'at') : '';
  const spots = [];
  for (const m of answer.matchAll(pattern)) {
    let hits = index.get(m[0].toLowerCase());
    // „arme“ oder „weiß“ mitten im Satz sind keine Dinge.
    if (!/^\p{Lu}/u.test(m[0])) hits = hits.filter((x) => x.kind !== 'ding' && m[0].length > 4);
    // Gleiches Wort in mehreren Gruppen: Die Frage entscheidet, dann das Testament, sonst die erste Gruppe.
    const rate = (x) => (x.item.group.art === 'farbe' ? -1 : 0) + (x.item.group.hint?.test(question) ? 4 : 0) + (time && x.item.group.time === time ? 2 : 0) + (/^(wo|wohin|woher|aus welche|in welche)/i.test(question) === ['stadt', 'land', 'berg', 'fluss', 'insel'].includes(x.item.group.art) ? 1 : 0);
    const hit = [...hits].sort((a, b) => rate(b) - rate(a))[0];
    if (hit) spots.push({ at: m.index, text: m[0], hit });
  }
  // Dinge nur in kurzen Antworten tauschen, die damit enden: „Auf einem Esel“, aber nicht „Weiß wie Schnee“.
  // Bei Aussagen über Gott nie, sonst entstünde aus „Das Lamm Gottes“ etwas Unpassendes.
  const last = spots.at(-1);
  const plain = last && last.at + last.text.length === answer.replace(/[.!?]$/, '').length && answer.split(/\s+/).length <= 5 && !/(?<!\p{L})wie(?!\p{L})/iu.test(answer);
  const holy = (text) => /(?<!\p{L})(gott|gottes|herrn?|jesus?|jesu|christus|christi|heiligen?|geist(es)?)(?!\p{L})/iu.test(text);
  const thing = (x) => x.hit.kind === 'ding';
  if (!last || (spots.some(thing) && (!plain || holy(answer) || (holy(question) && spots.some((x) => x.hit.item.group.topic === 'familie'))))) return [];

  const taken = `${question} ${answer}`.toLowerCase();
  const usable = (x) => !x.hidden && !x.forms.some((f) => new RegExp(`(?<!\\p{L})${f.toLowerCase()}s?(?!\\p{L})`, 'u').test(taken));
  // Für jede Fundstelle eine Liste passender Ersatzwörter; erst aus derselben Gruppe, dann aus verwandten.
  for (const s of spots) {
    const { item, kind } = s.hit;
    const own = item.group;
    const wider = (own.name ? nameGroups : thingGroups).filter((g) => g !== own && g.art === own.art).sort((a, b) => (b.time === own.time) - (a.time === own.time));
    const into = kind === 'ding' ? shape(item, s.text, answer.slice(0, s.at), question) : kind === 'genitiv' ? (x) => (/[sxzß]$/.test(x.main) ? null : `${x.main}s`) : (x) => x.main;
    const near = shuffle(own.items.filter(usable)).map(into).filter(Boolean);
    s.pool = [...new Set([...near, ...wider.flatMap((g) => shuffle(g.items.filter(usable)).map(into).filter(Boolean))])];
  }
  // Gleiche Wörter gleich ersetzen, verschiedene verschieden.
  const ideas = [];
  for (let i = 0; i < Math.max(...spots.map((s) => s.pool.length)); i++) {
    const used = new Map();
    const next = spots.map((s, j) => {
      const key = s.text.toLowerCase();
      if (!used.has(key)) used.set(key, s.pool.slice((i * (spots.length > 1 ? 1 : 0) + (spots.length > 1 ? j : i)) % (s.pool.length || 1)).concat(s.pool).find((w) => ![...used.values()].includes(w)) ?? null);
      return { ...s, to: used.get(key) };
    });
    ideas.push(replaceAll(answer, next));
  }
  return ok(ideas);
}
