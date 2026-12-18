// Reine Hilfsfunktionen ohne Browser-Abhängigkeit (Datum, Zeitangaben, Perioden, Kalenderdateien).
// Werden von app.js genutzt und in tests/unit automatisch geprüft.
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const pd = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d || 1); };
const addD = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const today = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
const monday = d => addD(d, -((d.getDay() + 6) % 7));
const isoW = d => { const t = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 3 - ((d.getDay() + 6) % 7)); const j = new Date(t.getFullYear(), 0, 4); return 1 + Math.round(((t - j) / 864e5 - 3 + ((j.getDay() + 6) % 7)) / 7); };
const mKey = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
const dim = (y, m) => new Date(y, m + 1, 0).getDate();
const uid = () => crypto.getRandomValues(new Uint32Array(2)).join('').slice(0, 12) + Date.now().toString(36).slice(-3);
const MON = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
const DOW = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
const fD = (d, o) => d.toLocaleDateString('de-DE', o);
const hm = ts => { const d = new Date(ts); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const mmss = s => `${Math.floor(s / 60)}:${pad(Math.round(s % 60))}`;
const curPeriod = (s, off) => {
  const t = today();
  if (s === 'w') return ymd(addD(monday(t), off * 7));
  if (s === 'm') return mKey(new Date(t.getFullYear(), t.getMonth() + off, 1));
  return String(t.getFullYear() + off);
};
const shiftP = (s, p, n) => s === 'w' ? ymd(addD(pd(p), 7 * n)) : s === 'm' ? mKey(new Date(+p.slice(0, 4), +p.slice(5, 7) - 1 + n, 1)) : String(+p + n);
const pLabel = (s, p) => {
  if (s === 'w') { const a = pd(p), b = addD(a, 6); return `KW ${isoW(a)} · ${a.getDate()}.${a.getMonth() !== b.getMonth() ? ' ' + MON[a.getMonth()].slice(0, 3) + '.' : ''}–${b.getDate()}. ${MON[b.getMonth()]}`; }
  if (s === 'm') return `${MON[+p.slice(5, 7) - 1]} ${p.slice(0, 4)}`;
  return p;
};
const pShort = (s, p) => s === 'w' ? `KW ${isoW(pd(p))}` : s === 'm' ? MON[+p.slice(5, 7) - 1] : p;
const pEnd = (s, p) => s === 'w' ? addD(pd(p), 6) : s === 'm' ? new Date(+p.slice(0, 4), +p.slice(5, 7), 0) : new Date(+p, 11, 31);
const SNAME = { w: 'Wochenziele', m: 'Monatsziele', y: 'Jahresziele' };
const SNEXT = { w: 'nächste Woche', m: 'nächsten Monat', y: 'nächstes Jahr' };

function icsEsc(s) { return String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n'); }
function ics({ title, desc = '', start, mins = 30, rrule = '', alarm = 0 }) {
  const f = d => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(d.getHours())}${pad(d.getMinutes())}00`;
  const now = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Bullet Journal//DE', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'BEGIN:VEVENT',
    `UID:${uid()}@bullet-journal.local`, `DTSTAMP:${now}`, `DTSTART:${f(start)}`, `DTEND:${f(new Date(start.getTime() + mins * 6e4))}`,
    `SUMMARY:${icsEsc(title)}`];
  if (desc) L.push(`DESCRIPTION:${icsEsc(desc)}`);
  if (rrule) L.push(`RRULE:${rrule}`);
  L.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${icsEsc(title)}`, `TRIGGER:-PT${alarm}M`, 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR');
  return L.join('\r\n') + '\r\n';
}
// Dateinamen nur aus ASCII: Chrome ersetzt Namen mit Umlauten sonst durch „download“
const fileSafe = s => String(s).replace(/[äÄöÖüÜß]/g, c => ({ ä: 'ae', Ä: 'Ae', ö: 'oe', Ö: 'Oe', ü: 'ue', Ü: 'Ue', ß: 'ss' }[c])).normalize('NFKD').replace(/[^A-Za-z0-9 ._-]+/g, '').replace(/\s+/g, ' ').trim().slice(0, 40) || 'Termin';
// ---- Datum/Uhrzeit aus gesprochenem Text (Deutsch) ----
const WD = { sonntag: 0, montag: 1, dienstag: 2, mittwoch: 3, donnerstag: 4, freitag: 5, samstag: 6, sonnabend: 6 };
const MN = { januar: 0, jan: 0, februar: 1, feb: 1, märz: 2, maerz: 2, april: 3, apr: 3, mai: 4, juni: 5, jun: 5, juli: 6, jul: 6, august: 7, aug: 7, september: 8, sept: 8, sep: 8, oktober: 9, okt: 9, november: 10, nov: 10, dezember: 11, dez: 11 };
const NUMW = { eins: 1, ein: 1, zwei: 2, drei: 3, vier: 4, fünf: 5, sechs: 6, sieben: 7, acht: 8, neun: 9, zehn: 10, elf: 11, zwölf: 12 };
function parseWhen(txt, base) {
  const t = ' ' + String(txt).toLowerCase().replace(/\s+/g, ' ') + ' ';
  const b = new Date(base || Date.now()); b.setHours(0, 0, 0, 0);
  let day = null, time = null, m;
  // Datum: 23.12.(2026)  |  23. Dezember (2026)
  if ((m = t.match(/[^\d](\d{1,2})\.\s?(\d{1,2})\.(\d{2,4})?(?!\d)/)) && +m[2] >= 1 && +m[2] <= 12) {
    let y = m[3] ? +m[3] : b.getFullYear(); if (y < 100) y += 2000;
    day = new Date(y, +m[2] - 1, +m[1]); if (!m[3] && day < b) day.setFullYear(y + 1);
  } else if ((m = t.match(new RegExp('[^\\d](\\d{1,2})\\.?\\s+(' + Object.keys(MN).join('|') + ')\\b\\.?(\\s+(\\d{4}))?')))) {
    const y = m[4] ? +m[4] : b.getFullYear(); day = new Date(y, MN[m[2]], +m[1]); if (!m[4] && day < b) day.setFullYear(y + 1);
  } else if ((m = t.match(/(nächsten|nächste|nächster|kommenden|kommende|kommender|diesen|diese|dieser|am|ab)?\s?(montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonnabend|sonntag)/))) {
    const wd = WD[m[2]];
    if (/^(nächst|kommend)/.test(m[1] || '')) day = addD(addD(monday(b), 7), (wd + 6) % 7);
    else day = addD(b, (wd - b.getDay() + 7) % 7);
  } else if (/ übermorgen /.test(t)) day = addD(b, 2);
  else if (/ heute (früh|morgen|abend|mittag|nachmittag)/.test(t) || / heute /.test(t)) day = b;
  else if (/ morgen /.test(t)) day = addD(b, 1);
  // Uhrzeit: 15:30 | 15.30 Uhr | 15 Uhr | um 15 | halb drei
  if ((m = t.match(/(\d{1,2}):(\d{2})/))) time = [+m[1], +m[2]];
  else if ((m = t.match(/(\d{1,2})(?:\.(\d{2}))?\s?uhr/))) time = [+m[1], +(m[2] || 0)];
  else if ((m = t.match(/ um (\d{1,2})(?![\d.])/))) time = [+m[1], 0];
  else if ((m = t.match(/ halb (\w+)/)) && (NUMW[m[1]] || +m[1])) time = [(NUMW[m[1]] || +m[1]) - 1, 30];
  else if ((m = t.match(/ um (eins|zwei|drei|vier|fünf|sechs|sieben|acht|neun|zehn|elf|zwölf)\b/))) time = [NUMW[m[1]], 0];
  if (time) {
    if (time[0] > 23 || time[1] > 59) time = null;
    else if (time[0] < 8 && / (nachmittag|abend|abends|nachmittags)/.test(t)) time[0] += 12;
  }
  if (!day && !time) return null;
  const d = new Date(day || b); if (time) d.setHours(time[0], time[1]); else d.setHours(9, 0);
  return { d, hasTime: !!time };
}
const whenLabel = w => fD(w.d, { weekday: 'short', day: 'numeric', month: 'numeric' }) + (w.hasTime ? ', ' + pad(w.d.getHours()) + ':' + pad(w.d.getMinutes()) + ' Uhr' : '');
const BYDAY = { 1: 'MO', 2: 'MO,TH', 3: 'MO,WE,FR', 4: 'MO,TU,TH,SA', 5: 'MO,TU,WE,TH,FR', 6: 'MO,TU,WE,TH,FR,SA' };

export { esc, pad, ymd, pd, addD, today, monday, isoW, mKey, dim, uid, MON, DOW, fD, hm, mmss, curPeriod, shiftP, pLabel, pShort, pEnd, SNAME, SNEXT, icsEsc, ics, fileSafe, WD, MN, NUMW, parseWhen, whenLabel, BYDAY };
