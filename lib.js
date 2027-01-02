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

// ---- Aufgaben aus gesprochenem Text erkennen (ohne KI, sofort nach der Aufnahme) ----
// Wortgrenzen, die auch mit Umlauten und ß funktionieren
const W = (src, f = 'iu') => new RegExp('(?<![\\p{L}\\p{N}])(?:' + src + ')(?![\\p{L}\\p{N}])', f);
const ACTION = 'anrufen|telefonieren|kaufen|einkaufen|besorgen|schreiben|aufschreiben|schicken|abschicken|verschicken|senden|mailen|bezahlen|zahlen|überweisen|buchen|reservieren|abholen|holen|bringen|vorbeibringen|zurückgeben|vorbereiten|erledigen|klären|fragen|nachfragen|melden|treffen|planen|aufräumen|putzen|waschen|gießen|reparieren|kündigen|beantragen|abgeben|einreichen|lernen|üben|lesen|machen|organisieren|vereinbaren|ausmachen|absagen|zusagen|bestellen|checken|prüfen|antworten|erinnern|recherchieren|aktualisieren|anmelden|abmelden|besuchen|gehen|fahren|kochen|backen|packen|sortieren|drucken|unterschreiben|tanken|ansprechen|besprechen|erstellen|nachholen|starten|beginnen|notieren|suchen|finden|kümmern|weitermachen|fertigmachen|abschließen|abstimmen|ändern|einladen|eintragen|herausfinden|installieren|kontaktieren|mitnehmen|reden|sprechen|spielen|trainieren|verkaufen|zurückrufen|grillen|joggen|laufen|schwimmen|meditieren|aufstehen|abnehmen|essen|einpacken|auspacken|anziehen|ausdrucken|abschalten';
const ACTION_RE = new RegExp('(?:' + ACTION + ')(?![\\p{L}])', 'iu');
const INTENT_RE = W('muss|müsste|sollte|soll|will|möchte|werde|plane|müssen|wollen|möchten|sollten|werden|habe? (?:ich )?vor|ich hab vor|nicht vergessen|denke? dran|daran denken|erinnere mich');
const SAY_RE = W('(?:muss|will|möchte|sollte) (?:ich )?(?:sagen|zugeben|gestehen|ehrlich sein)');
const PAST_RE = W('war|waren|warst|hatte|hatten|habe|hab|hat|haben|bin|bist|ist|sind|wurde|wurden|gewesen|konnte|konnten|durfte|wollte|wollten|musste|mussten|ging|gingen|gestern');
const ENDS_ACTION_RE = new RegExp('(?:' + ACTION + ')[\\s.,;:!?]*$', 'iu');
const KW_RE = /^(?:to-?dos?|aufgaben?|erinnerung|nicht vergessen|denke? dran|daran denken)\s*[:,]?\s*/iu;
const LEAD_RE = /^(?:ähm|äh|ehm|also|und|ach ja|achja|okay|ok|ja|so|dann noch|dann|außerdem|ah|oh|erstens|zweitens|drittens|viertens|zuerst|als erstes|als nächstes)[\s,]+/iu;
const SPLIT_RE = /\s*[,;]?\s+(?:und dann|und danach|und außerdem|und|danach|außerdem|sowie|dann noch)\s+|\s*[,;]\s+/iu;
const REMOVE = ['(?:ich|wir)\\s+(?:muss|müsste|sollte|soll|will|möchte|werde|plane|müssen|wollen|möchten|sollten|werden|gehe|gehen)', 'erstens|zweitens|drittens|viertens|fünftens|zuerst|als erstes|als nächstes', '(?:muss|müsste|sollte|soll|will|möchte|werde|plane|müssen|wollen|möchten|sollten|werden)(?:\\s+(?:ich|wir))?', 'hab(?:e)?\\s+(?:ich\\s+)?vor', 'ich\\s+hab(?:e)?\\s+vor', 'noch|unbedingt|mal|ähm|äh|eigentlich|halt|endlich|bitte|auch|dringend'].map(r => W(r, 'giu'));
const SEP = 'ab|an|auf|aus|ein|mit|nach|vor|zurück|weg|vorbei|fertig|los|her|hin|zu|um|durch|weiter';
const zuInf = t => t.replace(new RegExp('(?<![\\p{L}])(' + SEP + ')zu(\\p{L}{3,})(?![\\p{L}])', 'giu'), '$1$2').replace(W('zu\\s+(\\p{L}+en)', 'giu'), '$1');
const isAction = t => ACTION_RE.test(t) || !!parseWhen(t, new Date(2000, 0, 3));
function cleanTodo(t) {
  t = zuInf(t);
  for (const re of REMOVE) t = t.replace(re, ' ');
  t = t.replace(/^\s*ich\s+/iu, '').replace(/^[\s,.;:!?-]+|[\s,.;:!?-]+$/gu, '').replace(/\s{2,}/g, ' ').trim();
  if (t.length > 120) t = t.slice(0, 117).replace(/\s+\S*$/, '') + ' …';
  return t && t[0].toUpperCase() + t.slice(1);
}
// Nur ein Tätigkeitswort: „essen“ aus „Bananen, essen“
const VERB_RE = new RegExp('^(?:' + ACTION + ')[\\s.,;:!?]*$', 'iu');
function clauses(sentence) {
  const teile = sentence.split(new RegExp('(' + SPLIT_RE.source + ')', 'iu')), parts = [], out = [];
  for (let i = 0; i < teile.length; i += 2) if (teile[i]) parts.push({ p: teile[i], sep: parts.length ? teile[i - 1] : '' });
  const verb = p => p.toLowerCase().replace(/[^\p{L}]+$/u, '');
  let carry = '';
  parts.forEach(({ p, sep }, i) => {
    // Die Spracherkennung macht aus einer Sprechpause ein Komma oder „und“. Großgeschrieben ist es nur dann ein Tätigkeitswort, wenn es mehrmals vorkommt („Kino und Essen“ bleibt).
    const nurVerb = carry && VERB_RE.test(p) && (/^\p{Ll}/u.test(p) || parts.filter(x => verb(x.p) === verb(p)).length > 1);
    const cur = !carry ? p : nurVerb ? carry + ' ' + p[0].toLowerCase() + p.slice(1) : carry + (/\p{L}/u.test(sep) ? ' ' + sep.replace(/^[\s,;]+|\s+$/g, '') + ' ' : ', ') + p;
    if (isAction(p) || i === parts.length - 1) { out.push(cur); carry = ''; } else carry = cur;
  });
  return out;
}
const norm = t => String(t).toLowerCase().replace(/[äöüß]/g, c => ({ ä: 'ae', ö: 'oe', ü: 'ue', ß: 'ss' }[c]));
const STOP = new Set('ich will muss moechte sollte werde und mit das die der den dem des ein eine einen einem um uhr zu am an im in noch mal auch bitte fuer von beim zum zur'.split(' '));
const tokens = t => new Set(norm(t).split(/[^a-z0-9]+/).filter(w => w && !STOP.has(w)));
function sameTodo(a, b) {
  const A = tokens(a), B = tokens(b); if (!A.size || !B.size) return false;
  let n = 0; for (const w of A) if (B.has(w)) n++;
  return n / (A.size + B.size - n) >= 0.5;
}
/** Findet Vorhaben in einem (gesprochenen) Text und gibt sie als kurze To-dos zurück. */
function extractTodos(text) {
  const out = [];
  const add = t => { t = cleanTodo(t); if (t && (t.split(' ').length >= 2 || ACTION_RE.test(t)) && !out.some(o => sameTodo(o, t))) out.push(t); };
  for (let s of String(text || '').split(/(?<=[.!?])\s+|\n+/)) {
    s = s.trim(); let prev;
    do { prev = s; s = s.replace(LEAD_RE, ''); } while (s !== prev);
    if (!s) continue;
    const kw = s.match(KW_RE);
    if (kw) { for (const c of clauses(s.slice(kw[0].length))) add(c); continue; }
    if (SAY_RE.test(s)) continue;
    if (W('nicht|kein|keine|keinen|nie|niemals').test(s.replace(W('nicht vergessen'), ''))) continue;
    if (INTENT_RE.test(s)) { for (const c of clauses(s)) if (isAction(c) || /\p{L}{3,}(?:en|ern|eln)\W*$/u.test(c)) add(c); continue; }
    // Stichpunkt-Stil ohne „ich muss“: „Morgen Zahnarzt anrufen.“ — aber keine Erzählung in der Vergangenheit
    if (PAST_RE.test(s)) continue;
    for (const c of clauses(s)) if (ENDS_ACTION_RE.test(zuInf(c))) add(c);
  }
  return out;
}

// ---- Spracherkennung absichern ----
// Whisper „erfindet“ bei Stille oder Rauschen typische Sätze (aus Untertiteln gelernt).
const HALLU = [/untertitel/i, /amara\.org/i, /zdf/i, /fürs zuschauen|für's zuschauen|danke(?:schön)? fürs zusehen/i, /thanks? (?:you )?for watching/i, /voice\s*passed/i, /subtitles? by/i, /^\s*[\[(].*[\])]\s*$/, /^bis zum nächsten mal\.?$/i, /^(?:tschüss|ciao)\.?$/i];
/** true, wenn der erkannte Text sehr wahrscheinlich keine echte Sprache ist. */
function isHallucination(text) {
  const t = String(text || '').trim();
  if (!/\p{L}{2,}/u.test(t)) return true;
  return HALLU.some(re => re.test(t));
}
/** Steht in einem mitgeschriebenen Text etwas wirklich Gesagtes? Ein erfundener Satz in einer Pause verwirft nicht den Rest */
const hatSprache = text => !isHallucination(text) || (String(text || '').match(/\S[\s\S]*?(?:[.!?](?=\s|$)|$)/g) || []).some(s => !isHallucination(s) && (s.match(/\p{L}{2,}/gu) || []).length >= 3);   // „BR 2018“ hinter „Untertitelung.“ ist keine Sprache
/** true, wenn die Aufnahme (16 kHz, -1..1) praktisch still ist. */
function isSilent(pcm) {
  if (!pcm?.length) return true;
  let sum = 0; for (let i = 0; i < pcm.length; i++) sum += pcm[i] * pcm[i];
  return Math.sqrt(sum / pcm.length) < 0.005;
}

// ---- Version & Fehlerbericht ----
// Muss zum Cache-Namen in sw.js passen (Unit-Test prüft das)
const VERSION = 'v19';
/** Link zu einem vorausgefüllten GitHub-Issue. Es wird erst gesendet, wenn man auf GitHub selbst auf „Submit“ tippt. */
function issueUrl(repo, title, body) {
  const b = String(body).length > 6000 ? String(body).slice(0, 6000) + '\n…(gekürzt)' : String(body);
  return `https://github.com/${repo}/issues/new?` + new URLSearchParams({ labels: 'diagnose', title, body: b });
}

// ---- Fehler lesbar machen (Issue #1: „[object Object]“) ----
function errText(err) {
  if (err == null) return 'unbekannter Fehler';
  if (typeof err === 'string') return err;
  const msg = typeof err.message === 'string' && err.message ? err.message : '';
  if (msg) return err.name && err.name !== 'Error' && !msg.startsWith(err.name) ? `${err.name}: ${msg}` : msg;
  try { const j = JSON.stringify(err); if (j && j !== '{}') return j; } catch {}
  try { const keys = Object.keys(err); if (keys.length) return keys.map(k => `${k}=${String(err[k]).slice(0, 60)}`).join(', '); } catch {}
  return Object.prototype.toString.call(err) === '[object Object]' ? 'Fehler ohne Beschreibung' : String(err);
}

export { errText, VERSION, issueUrl, isHallucination, hatSprache, isSilent, extractTodos, sameTodo, esc, pad, ymd, pd, addD, today, monday, isoW, mKey, dim, uid, MON, DOW, fD, hm, mmss, curPeriod, shiftP, pLabel, pShort, pEnd, SNAME, SNEXT, icsEsc, ics, fileSafe, WD, MN, NUMW, parseWhen, whenLabel, BYDAY };
