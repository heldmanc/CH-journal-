// Unit-Tests für die reinen Hilfsfunktionen in lib.js.
// Laufen mit TZ=Europe/Berlin (siehe package.json).
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../../lib.js';

const FRI = new Date(2026, 11, 18, 10, 20); // Freitag, 18.12.2026
const at = (txt, base = FRI) => { const w = L.parseWhen(txt, base); return w && { d: L.ymd(w.d), t: `${L.pad(w.d.getHours())}:${L.pad(w.d.getMinutes())}`, hasTime: w.hasTime }; };

describe('parseWhen: Wochentage', () => {
  test('„Samstag“ ist der kommende Samstag', () => assert.deepEqual(at('Samstag Papa anrufen'), { d: '2026-12-19', t: '09:00', hasTime: false }));
  test('„nächsten Samstag“ liegt in der kommenden Woche', () => assert.equal(at('nächsten Samstag Fahrrad').d, '2026-12-26'));
  test('„nächster Montag“ ist Montag der nächsten Woche', () => assert.equal(at('nächster Montag Meeting').d, '2026-12-21'));
  test('heutiger Wochentag ist heute', () => assert.equal(at('Freitag Sport').d, '2026-12-18'));
  test('„kommenden Dienstag“', () => assert.equal(at('kommenden Dienstag Arzt').d, '2026-12-22'));
});

describe('parseWhen: relative Tage', () => {
  test('heute', () => assert.equal(at('heute einkaufen').d, '2026-12-18'));
  test('morgen', () => assert.equal(at('morgen Zahnarzt').d, '2026-12-19'));
  test('übermorgen', () => assert.equal(at('übermorgen joggen').d, '2026-12-20'));
  test('„morgens“ ist kein Datum', () => assert.equal(at('morgens meditieren'), null));
});

describe('parseWhen: Uhrzeiten', () => {
  test('nur Uhrzeit heißt heute', () => assert.deepEqual(at('um 18:30 Sport'), { d: '2026-12-18', t: '18:30', hasTime: true }));
  test('„15 Uhr“', () => assert.equal(at('Samstag um 15 Uhr Papa anrufen').t, '15:00'));
  test('„9.30 Uhr“', () => assert.equal(at('morgen 9.30 Uhr Zahnarzt').t, '09:30'));
  test('„halb acht“', () => assert.equal(at('heute halb acht kochen').t, '07:30'));
  test('„um 7 Uhr abends“ wird 19 Uhr', () => assert.equal(at('übermorgen um 7 Uhr abends joggen').t, '19:00'));
  test('„um drei“', () => assert.equal(at('morgen um drei Kaffee').t, '03:00'));
  test('ungültige Uhrzeit ergibt keinen Termin', () => assert.equal(at('um 25 Uhr'), null));
  test('ungültige Uhrzeit mit Tag behält nur den Tag', () => assert.deepEqual(at('morgen um 25 Uhr'), { d: '2026-12-19', t: '09:00', hasTime: false }));
});

describe('parseWhen: Datumsangaben', () => {
  test('23.12.', () => assert.equal(at('am 23.12. Geschenke').d, '2026-12-23'));
  test('vergangenes Datum ohne Jahr springt ins nächste Jahr', () => assert.equal(at('am 5.1. Steuer').d, '2027-01-05'));
  test('mit Jahr', () => assert.equal(at('am 3.4.2027 Urlaub').d, '2027-04-03'));
  test('„5. Januar“', () => assert.equal(at('5. Januar Steuer').d, '2027-01-05'));
  test('„24. Dezember“', () => assert.equal(at('24. Dezember Familie').d, '2026-12-24'));
  test('Datum plus Uhrzeit', () => assert.deepEqual(at('23.12. um 14 Uhr Friseur'), { d: '2026-12-23', t: '14:00', hasTime: true }));
});

describe('parseWhen: ohne Zeitangabe', () => {
  for (const t of ['Bericht schreiben', 'Mit Philipp das QA2-Thema klären', '3 Kilo abnehmen', '']) test(JSON.stringify(t), () => assert.equal(at(t), null));
});

describe('whenLabel', () => {
  test('mit Uhrzeit', () => assert.equal(L.whenLabel(L.parseWhen('Samstag um 15 Uhr', FRI)), 'Sa., 19.12., 15:00 Uhr'));
  test('ohne Uhrzeit', () => assert.equal(L.whenLabel(L.parseWhen('Samstag', FRI)), 'Sa., 19.12.'));
});

describe('Kalenderdatei (.ics)', () => {
  const start = new Date(2026, 11, 19, 15, 0);
  const txt = L.ics({ title: 'Papa anrufen; kurz, wichtig', desc: 'Zeile1\nZeile2', start, mins: 30, alarm: 15 });
  test('nutzt CRLF-Zeilenenden', () => assert.ok(txt.includes('\r\n') && !/[^\r]\n/.test(txt)));
  test('Beginn und Ende stimmen', () => { assert.match(txt, /DTSTART:20261219T150000\r\n/); assert.match(txt, /DTEND:20261219T153000\r\n/); });
  test('Sonderzeichen werden maskiert', () => assert.match(txt, /SUMMARY:Papa anrufen\\; kurz\\, wichtig/));
  test('Zeilenumbruch in der Beschreibung', () => assert.match(txt, /DESCRIPTION:Zeile1\\nZeile2/));
  test('Erinnerung 15 Minuten vorher', () => assert.match(txt, /TRIGGER:-PT15M/));
  test('Wiederholung', () => assert.match(L.ics({ title: 'x', start, rrule: 'FREQ=DAILY;COUNT=30' }), /RRULE:FREQ=DAILY;COUNT=30/));
  test('vollständiger Rahmen', () => { assert.ok(txt.startsWith('BEGIN:VCALENDAR')); assert.ok(txt.trim().endsWith('END:VCALENDAR')); assert.match(txt, /UID:.+@bullet-journal\.local/); });
});

describe('Kalenderwochen und Perioden', () => {
  test('KW 51 am 18.12.2026', () => assert.equal(L.isoW(FRI), 51));
  test('KW 53 am 31.12.2026', () => assert.equal(L.isoW(new Date(2026, 11, 31)), 53));
  test('KW 1 am 4.1.2027', () => assert.equal(L.isoW(new Date(2027, 0, 4)), 1));
  test('Montag der Woche', () => assert.equal(L.ymd(L.monday(FRI)), '2026-12-14'));
  test('Woche weiterschalten', () => assert.equal(L.shiftP('w', '2026-12-14', 1), '2026-12-21'));
  test('Monat über Jahresgrenze', () => assert.equal(L.shiftP('m', '2026-12', 1), '2027-01'));
  test('Jahr zurück', () => assert.equal(L.shiftP('y', '2026', -1), '2025'));
  test('Monatsende', () => assert.equal(L.ymd(L.pEnd('m', '2027-02')), '2027-02-28'));
  test('Wochenende', () => assert.equal(L.ymd(L.pEnd('w', '2026-12-14')), '2026-12-20'));
  test('Wochenlabel', () => assert.equal(L.pLabel('w', '2026-12-14'), 'KW 51 · 14.–20. Dezember'));
  test('Wochenlabel über Monatsgrenze', () => assert.equal(L.pLabel('w', '2026-12-28'), 'KW 53 · 28. Dez.–3. Januar'));
  test('Monatslabel', () => assert.equal(L.pLabel('m', '2027-03'), 'März 2027'));
  test('Tage im Februar', () => { assert.equal(L.dim(2028, 1), 29); assert.equal(L.dim(2027, 1), 28); });
});

describe('Sonstiges', () => {
  test('esc maskiert HTML', () => assert.equal(L.esc(`<a href="x">'&'</a>`), '&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;'));
  test('esc verträgt null', () => assert.equal(L.esc(null), ''));
  test('fileSafe entfernt gefährliche Zeichen', () => assert.equal(L.fileSafe('Papa/anrufen: <15 Uhr>?'), 'Papaanrufen 15 Uhr'));
  test('fileSafe hat einen Ersatznamen', () => assert.equal(L.fileSafe('///'), 'Termin'));
  test('fileSafe ersetzt Umlaute (Chrome-Download-Fehler)', () => assert.equal(L.fileSafe('Ziel prüfen: Größe & Maß'), 'Ziel pruefen Groesse Mass'));
  test('fileSafe entfernt Akzente', () => assert.equal(L.fileSafe('Café crème'), 'Cafe creme'));
  test('ymd/pd sind Umkehrfunktionen', () => assert.equal(L.ymd(L.pd('2026-02-28')), '2026-02-28'));
  test('uid ist eindeutig', () => assert.equal(new Set(Array.from({ length: 500 }, L.uid)).size, 500));
  test('mmss', () => assert.equal(L.mmss(75), '1:15'));
});
