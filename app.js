// Bullet Journal — privat, verschlüsselt, lokal.
// Alle Einträge liegen AES-256-verschlüsselt in IndexedDB auf diesem Gerät.
// Der Schlüssel entsteht aus deinem Passwort und existiert nur im Arbeitsspeicher, solange die App entsperrt ist.
import * as AI from './ai.js';
import * as HOMESRV from './home.js';
import './feedback-client.js';
import { createGespraech, saetze } from './sprechen.js';
import { createMitschreiben } from './mitschreiben.js';
import { errText, VERSION, issueUrl, extractTodos, sameTodo, isHallucination, hatSprache, isSilent, esc, pad, ymd, pd, addD, today, monday, isoW, mKey, dim, uid, MON, DOW, fD, hm, mmss, curPeriod, shiftP, pLabel, pShort, pEnd, SNAME, SNEXT, icsEsc, ics, fileSafe, WD, MN, NUMW, parseWhen, whenLabel, BYDAY } from './lib.js';

const $ = (s, r = document) => r.querySelector(s);
const enc = new TextEncoder(), dec = new TextDecoder();

const ICON = {
  mic: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>',
  stop: '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7"/></svg>',
  today: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="17" rx="3"/><path d="M3 9h18M8 2v4M16 2v4"/><circle cx="12" cy="15" r="2" fill="currentColor"/></svg>',
  book: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 4h11a3 3 0 0 1 3 3v14H7a3 3 0 0 1-3-3z"/><path d="M4 18a3 3 0 0 1 3-3h11"/></svg>',
  goal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/></svg>',
  grid: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><path d="M15 17.5l2 2 4-4"/></svg>',
  flag: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M5 21V4h11l-2 4 2 4H5"/></svg>',
  gear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
  lock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>'
};
const TABS = [['heute', 'Heute', 'today'], ['buch', 'Tagebuch', 'book'], ['plan', 'Planen', 'goal']];

// ---------------- Speicher (IndexedDB) ----------------
const idb = (() => {
  let p;
  const db = () => p || (p = new Promise((res, rej) => {
    const r = indexedDB.open('bujo', 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('kv'); r.result.createObjectStore('audio'); };
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  }));
  const tx = async (store, mode, fn) => { const d = await db(); return new Promise((res, rej) => { const t = d.transaction(store, mode); const r = fn(t.objectStore(store)); t.oncomplete = () => res(r?.result); t.onerror = () => rej(t.error); }); };
  return {
    get: (s, k) => tx(s, 'readonly', o => o.get(k)),
    set: (s, k, v) => tx(s, 'readwrite', o => o.put(v, k)),
    del: (s, k) => tx(s, 'readwrite', o => o.delete(k)),
    keys: s => tx(s, 'readonly', o => o.getAllKeys()),
    clear: s => tx(s, 'readwrite', o => o.clear())
  };
})();

// ---------------- Verschlüsselung ----------------
let KEY = null;
const b64 = buf => { const u = buf instanceof Uint8Array ? buf : new Uint8Array(buf); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
const ub64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
async function deriveRaw(pw, salt, iter) {
  const k = await crypto.subtle.importKey('raw', enc.encode(pw), 'PBKDF2', false, ['deriveBits']);
  return crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: iter, hash: 'SHA-256' }, k, 256);
}
const rawKey = raw => crypto.subtle.importKey('raw', raw, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
const derive = async (pw, salt, iter) => rawKey(await deriveRaw(pw, salt, iter));

// ---------------- Face ID / Fingerabdruck (Passkey mit PRF) ----------------
// Mit PRF liefert der Passkey ein Geheimnis, mit dem der Tagebuch-Schlüssel verschlüsselt abgelegt wird.
// Ohne Biometrie kommt niemand an diesen Schlüssel.
const PRF_SALT = new TextEncoder().encode('bullet-journal-prf-v1-salt-000000');
const hasWebAuthn = !!(window.PublicKeyCredential && navigator.credentials?.create);
async function bioAvailable() { try { return hasWebAuthn && await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable(); } catch { return false; } }
const BIO_NAME = /iPhone|iPad|Mac/.test(navigator.userAgent) ? 'Face ID / Touch ID' : 'Fingerabdruck / Gesichtserkennung';
async function bioAssert(id, prf) {
  const a = await navigator.credentials.get({ publicKey: { challenge: crypto.getRandomValues(new Uint8Array(32)), rpId: location.hostname, allowCredentials: [{ type: 'public-key', id }], userVerification: 'required', timeout: 60000, extensions: prf ? { prf: { eval: { first: PRF_SALT } } } : {} } });
  return a.getClientExtensionResults?.().prf?.results?.first || null;
}
async function bioEnable(pw) {
  const raw = await deriveRaw(pw, META.salt, META.iter || ITER);
  await unseal(META.check, await rawKey(raw)); // prüft das Passwort
  const cred = await navigator.credentials.create({ publicKey: {
    challenge: crypto.getRandomValues(new Uint8Array(32)),
    rp: { name: 'Bullet Journal', id: location.hostname },
    user: { id: crypto.getRandomValues(new Uint8Array(16)), name: META.user || 'journal', displayName: META.user || 'Bullet Journal' },
    pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
    authenticatorSelection: { authenticatorAttachment: 'platform', residentKey: 'preferred', userVerification: 'required' },
    timeout: 60000, extensions: { prf: { eval: { first: PRF_SALT } } } } });
  const id = new Uint8Array(cred.rawId);
  let out = cred.getClientExtensionResults?.().prf?.results?.first || null;
  if (!out && cred.getClientExtensionResults?.().prf?.enabled !== false) { try { out = await bioAssert(id, true); } catch {} }
  if (out) {
    const wk = await rawKey(out instanceof ArrayBuffer ? out : out.buffer);
    const box = await seal(raw, wk);
    await idb.set('kv', 'bio', { id, mode: 'prf', iv: box.iv, ct: box.ct });
  } else {
    // Gerät kann kein PRF: Biometrie sichert den gespeicherten Sitzungsschlüssel ab
    await idb.set('kv', 'bio', { id, mode: 'gate' });
    await idb.set('kv', 'session', KEY);
  }
}
async function bioUnlock() {
  const b = await idb.get('kv', 'bio'); if (!b) throw new Error('nicht eingerichtet');
  const out = await bioAssert(b.id, b.mode === 'prf');
  let key;
  if (b.mode === 'prf') {
    if (!out) throw new Error('kein Schlüssel');
    const raw = await unseal({ iv: b.iv, ct: b.ct }, await rawKey(out instanceof ArrayBuffer ? out : out.buffer));
    key = await rawKey(raw);
  } else { key = await idb.get('kv', 'session'); if (!key) throw new Error('Bitte einmal mit Passwort anmelden.'); }
  await unseal(META.check, key);
  KEY = key; const st = await idb.get('kv', 'state'); S = norm(st ? await unsealJSON(st) : null);
}
async function seal(bytes, key = KEY) { const iv = crypto.getRandomValues(new Uint8Array(12)); return { iv, ct: await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, bytes) }; }
const unseal = (b, key = KEY) => crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.iv }, key, b.ct);
const sealJSON = (o, key) => seal(enc.encode(JSON.stringify(o)), key);
const unsealJSON = async (b, key) => JSON.parse(dec.decode(await unseal(b, key)));
const ITER = 400000;

// ---------------- Zustand ----------------
let S = null, META = null;
const ui = { reportShownNow: true, live: {}, pipe: {}, tab: 'heute', d: 0, gs: 'w', go: 0, ts: 'w', to: 0, lt: 'task', q: '', edit: null, talk: null, cal: null, rtedit: null, sure: null, busy: {}, rec: null, play: null, dlg: null };
const blank = () => ({ v: 1, todos: [], routines: [], checks: {}, goals: [], challenges: [], log: {}, entries: [], set: { ai: true, model: defaultModel(), stt: 'base', autoStt: true, autoSum: true, voice: '', v2: true, v3: true, keepAudio: false }, draft: '' });
// Modell passend zum Gerät: Handys mit wenig Arbeitsspeicher bekommen das kleine Modell
function defaultModel() {
  // Handys immer das kleine Modell: Chrome meldet höchstens 8 GB, das sagt über freien Speicher wenig
  return /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) ? 'light' : 'std';
}
function norm(s) {
  const b = blank(); s = s && typeof s === 'object' ? s : {};
  for (const k in b) if (s[k] == null) s[k] = b[k];
  const old = s.set || {};
  s.set = { ...b.set, ...old };
  if (!old.v3) {
    s.set.v3 = true;
    // Auf Handys sprengen großes Sprachmodell und große Spracherkennung den Speicher (Seite lädt neu)
    if (/Android|iPhone|iPad|iPod/i.test(navigator.userAgent)) { if (!old.modelChosen) s.set.model = 'light'; if (s.set.stt === 'small') s.set.stt = 'base'; }
  }
  if (!old.v2) { s.set.v2 = true; s.set.ai = true; s.set.autoStt = true; s.set.autoSum = true; s.set.model = old.model === 'big' ? 'std' : defaultModel(); }
  return s;
}
// Speichert sofort nach jeder Änderung; schnelle Folgeänderungen werden zusammengefasst.
let saveT = 0, saving = Promise.resolve(), savePending = false, saveRun = null;
function save() {
  savePending = true;
  if (!saveRun) saveRun = (async () => {
    while (savePending && KEY && S) {
      savePending = false;
      const snap = JSON.stringify(S), key = KEY;
      try { await idb.set('kv', 'state', await seal(enc.encode(snap), key)); } catch (e) { toast('Speichern fehlgeschlagen: ' + e.message); }
    }
    saveRun = null;
  })();
  saving = saveRun;
}
function flushSave() { if (savePending || saveRun) { save(); return saveRun || Promise.resolve(); } return Promise.resolve(); }
addEventListener('pagehide', () => { sprichStop(); noteLeave(); flushSave(); });
const undo = [];
// Technische Zustandsänderung ohne Rückgängig-Eintrag (z. B. Zwischenspeicher)
function quiet(fn) { fn(); save(); }
function mut(fn, noRender) { undo.push(JSON.stringify(S)); if (undo.length > 30) undo.shift(); fn(); save(); if (!noRender) render(); }
function setStatus(t) { const e = $('#st'); if (e) e.textContent = t; }
let toastT = 0;
function toast(t) { let e = $('.toast'); if (!e) { e = document.createElement('div'); e.className = 'toast'; e.setAttribute('role', 'status'); document.body.append(e); } e.textContent = t; clearTimeout(toastT); toastT = setTimeout(() => e.remove(), 3500); }

// ---------------- Perioden ----------------
// ---------------- Routinen-Helfer ----------------
const isChk = (rid, d) => !!S.checks[rid]?.[d];
const weekCount = (rid, monKey) => { let n = 0; for (let i = 0; i < 7; i++) if (isChk(rid, ymd(addD(pd(monKey), i)))) n++; return n; };
function streak(rid) {
  let d = today(); if (!isChk(rid, ymd(d))) d = addD(d, -1);
  let n = 0; while (isChk(rid, ymd(d))) { n++; d = addD(d, -1); }
  return n;
}
const TGT = n => n === 7 ? 'täglich' : `${n}× pro Woche`;

// ---------------- Kalender (.ics) ----------------
function download(name, data, type) {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const a = document.createElement('a'); a.href = url; a.download = name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
function mkTodo(text, ts, src, origin = 'user') {
  const w = parseWhen(text, new Date(ts || Date.now()));
  return { id: uid(), text, done: false, at: w ? w.d.getTime() : null, hasTime: !!w?.hasTime, cal: null, src: src || null, origin, ts: Date.now() };
}
// Der erkannte Text liegt nur als verschlüsselter Zwischenspeicher (e.tmp) im Eintrag,
// bis Aufgaben und Zusammenfassung fertig sind; dann wird er gelöscht. Stürzt die App vorher ab,
// macht sie beim nächsten Start damit weiter. Der Dialog bleibt nur im Arbeitsspeicher.
const memChat = {};
const textOf = e => e.tmp || e.text || ''; // e.text nur noch bei alten Einträgen
const clearTmp = id => quiet(() => { const c = entryById(id); if (c) { delete c.tmp; delete c.resumeTries; } });
const chatOf = e => memChat[e.id] || (memChat[e.id] = []);
// Merker für Absturzerkennung: steht er beim nächsten Start noch da, ist die App mittendrin abgestürzt
const mark = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch {} };
// Sichtbarer Verarbeitungsstand je Eintrag (stt, todo, ai: run | ok | err | skip | nogpu)
const pipe = (id, p) => { ui.pipe[id] = { ...(ui.pipe[id] || {}), ...p }; renderSoft(); };
// Fehlerberichte gehen als GitHub-Issue an dieses Repo (Claude liest sie dort)
const REPO = 'heldmanc/CH-journal-';
const reportTitle = () => `Diagnose ${VERSION}: ${diag.length ? diag[diag.length - 1].slice(20, 90) : 'Bericht'}`;
const reportUrl = () => issueUrl(REPO, reportTitle(), '<!-- Automatischer Bericht aus der App. Enthält keine Einträge. Optional unten beschreiben, was passiert ist. -->\n\n```\n' + diagText() + '\n```\n\nWas ist passiert?\n');
// Fehlerprotokoll für die Diagnose (nur Fehlermeldungen, nie Inhalte)
const diag = (() => { try { return JSON.parse(localStorage.getItem('bujo.diag') || '[]'); } catch { return []; } })();
// Spuren: jeder Verarbeitungsschritt wird sofort (synchron, absturzsicher) notiert — nur Technik, nie Inhalte
const trailLog = (() => { try { return JSON.parse(localStorage.getItem('bujo.trail') || '[]'); } catch { return []; } })();
function trail(m) {
  trailLog.push(`${new Date().toTimeString().slice(0, 8)} ${m}`);
  while (trailLog.length > 30) trailLog.shift();
  try { localStorage.setItem('bujo.trail', JSON.stringify(trailLog)); } catch {}
}
AI.setTrail(trail);
// App verlassen, während etwas läuft? Dann ist ein abgebrochener Schritt kein Absturz.
const working = () => Object.keys(ui.busy).length > 0 || AI.st.stt === 'loading' || AI.st.llm === 'loading';
function noteLeave() { if (working()) { mark('bujo.left', Date.now()); trail('App verlassen während der Verarbeitung'); } }
// Nach neuen Fehlern einmal nachfragen (gemerkt wird nur die Anzahl schon gemeldeter Fehler)
const reported = () => +(localStorage.getItem('bujo.reported') || 0);
const reportPending = () => diag.length > reported() && !ui.reportShownNow;
function reportDone() { try { localStorage.setItem('bujo.reported', String(diag.length)); } catch {} }
function logErr(step, err) {
  if (err?.offline) return trail(`${step}: Mac nicht erreichbar`); // kein Programmfehler
  diag.push(`${new Date().toISOString().slice(0, 19)} ${step}: ${errText(err).slice(0, 200)}`);
  trail(`FEHLER ${step}`);
  while (diag.length > 15) { diag.shift(); try { localStorage.setItem('bujo.reported', String(Math.max(0, reported() - 1))); } catch {} }
  try { localStorage.setItem('bujo.diag', JSON.stringify(diag)); } catch {}
  autoReport();
}
// Auf dem Heimserver gehen neue Fehler von selbst an GitHub (nur Technik). Klappt das nicht, fragt die App wie bisher.
let reportT = 0;
function autoReport(ms = 2500) {
  if (!HOMESRV.HOME) return;
  clearTimeout(reportT);
  reportT = setTimeout(async () => {
    if (!KEY || diag.length <= reported()) return;
    const n = diag.length;
    if (await HOMESRV.report(reportTitle(), diagText())) { try { localStorage.setItem('bujo.reported', String(n)); } catch {} if (KEY) { renderSoft(); toast('Der Fehler wurde automatisch gemeldet.'); } }
  }, ms);
}
// Sofort nach der Aufnahme: Vorhaben aus dem Text als Aufgaben übernehmen (ohne KI).
// Muss innerhalb von mut() laufen. Gibt die Zahl neuer Aufgaben zurück.
function addAutoTodos(e, text) {
  if (!text || e.ruled) return 0;
  e.ruled = true;
  let n = 0;
  for (const t of extractTodos(text)) if (!S.todos.some(x => x.src === e.id && sameTodo(x.text, t))) { S.todos.push(mkTodo(t, e.ts, e.id, 'auto')); n++; }
  return n;
}
// Nach der KI-Zusammenfassung: bessere Formulierungen übernehmen, fehlende Aufgaben ergänzen, nichts doppelt.
function mergeAiTodos(e, tasks) {
  let n = 0;
  for (const t of tasks) {
    const ex = S.todos.find(x => x.src === e.id && sameTodo(x.text, t));
    if (ex) {
      if (ex.origin === 'auto' && !ex.done && !ex.cal) { const w = parseWhen(t, new Date(e.ts)); ex.text = t; if (w) { ex.at = w.d.getTime(); ex.hasTime = w.hasTime; } ex.origin = 'ai'; }
    } else if (!e.logged) { S.todos.push(mkTodo(t, e.ts, e.id, 'ai')); n++; }
  }
  e.logged = true;
  return n;
}
const todoToast = n => n && toast(n === 1 ? '1 Aufgabe übernommen' : `${n} Aufgaben übernommen`);

// ---------------- Audio ----------------
async function storeAudio(id, blob) { const b = await seal(await blob.arrayBuffer()); b.mime = blob.type; await idb.set('audio', id, b); }
async function loadAudio(id) { const b = await idb.get('audio', id); if (!b) return null; return new Blob([await unseal(b)], { type: b.mime || 'audio/webm' }); }

let player = null;
async function play(id) {
  if (player) { player.a.pause(); URL.revokeObjectURL(player.url); const was = player.id; player = null; ui.play = null; renderSoft(); if (was === id) return; }
  const blob = await loadAudio(id); if (!blob) return toast('Keine Aufnahme gefunden.');
  const url = URL.createObjectURL(blob); const a = new Audio(url);
  player = { a, url, id }; ui.play = id; renderSoft();
  a.onended = () => { if (player?.id === id) { URL.revokeObjectURL(url); player = null; ui.play = null; renderSoft(); } };
  a.play().catch(() => toast('Wiedergabe nicht möglich.'));
}

// ---------------- Aufnahme ----------------
const canRec = !!(navigator.mediaDevices?.getUserMedia && window.MediaRecorder);
let rec = null;
let recStarting = false;
async function startRec(target) {
  sprichStop();
  if (rec) return stopRec();
  if (recStarting) return;
  recStarting = true; ui.rec = 'starting:' + target; renderSoft();
  // Keine KI auf dem Handy während der Aufnahme laden: Mikrofon + Modell gleichzeitig bringen Handys an die Speichergrenze
  let mit = null, stream = null, text = '';
  if (HOMESRV.HOME && target === 'entry' && S.set.ai && S.set.autoStt) {   // auf dem Heimserver läuft der Text schon beim Sprechen mit
    HOMESRV.prepare();
    mit = createMitschreiben({ hoere: (pcm, signal) => HOMESRV.transcribe(pcm, { signal, ms: 45000 }), onText: t => { text = t; if (rec?.mit === mit) rec.text = t; zeigMit(); }, onWeg: () => { trail('Mitschreiben beendet, Mac nicht erreichbar'); if (rec?.mit === mit) rec.weg = true; zeigMit(); } });
  }
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    if (mit && !await mit.an(stream)) { mit = null; trail('Mitschreiben geht nicht, Text kommt nach der Aufnahme'); }
    if (!KEY || document.hidden) { stream.getTracks().forEach(t => t.stop()); mit?.verwirf(); recStarting = false; ui.rec = null; return KEY && render(); }   // inzwischen gesperrt oder App verlassen
    const mime = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm', 'audio/ogg;codecs=opus'].find(m => MediaRecorder.isTypeSupported?.(m)) || '';
    const mr = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
    const chunks = [];
    mr.ondataavailable = e => e.data?.size && chunks.push(e.data);
    rec = { mr, stream, chunks, t0: Date.now(), target, mit, text, timer: setInterval(tickRec, 500) };
    mr.onstop = () => finishRec(rec);
    mr.start(1000); mit?.los();
    recStarting = false; ui.rec = target; render();
  } catch (e) {
    mit?.verwirf(); stream?.getTracks().forEach(t => t.stop()); if (rec) { clearInterval(rec.timer); rec = null; }
    recStarting = false; ui.rec = null; render();
    toast(e?.name === 'NotAllowedError' ? 'Bitte erlaube den Zugriff aufs Mikrofon (Schloss-Symbol neben der Adresse).' : 'Mikrofon nicht verfügbar: ' + (e.message || e.name));
  }
}
// Einmal tippen: Aufnahme starten / beenden. Doppelt tippen während der Aufnahme: beenden und Dialog mit Rückfragen öffnen.
let tapT = 0;
function micTap(target) {
  if (!rec) return startRec(target);
  if (Date.now() - rec.t0 < 1000) return; // versehentliche Doppel-Tipps beim Start ignorieren
  if (tapT) { clearTimeout(tapT); tapT = 0; rec.dialog = true; return stopRec(); }
  tapT = setTimeout(() => { tapT = 0; stopRec(); }, 380);
}
function tickRec() { const el = $('#rect'); if (el && rec) el.textContent = 'Aufnahme läuft · ' + mmss((Date.now() - rec.t0) / 1000); }
/** Was vom Gesagten schon erkannt ist. Nur im Speicher, bis der Eintrag ausgewertet ist */
const mitText = () => [rec?.text, rec?.weg && 'Der Mac ist gerade nicht erreichbar. Sprich ruhig weiter, die Aufnahme läuft.'].filter(Boolean).join('\n');
function zeigMit() { const el = $('#mit'); if (el) { el.textContent = mitText(); el.scrollTop = el.scrollHeight; } }
function stopRec() { if (rec && rec.mr.state !== 'inactive') rec.mr.stop(); }
async function finishRec(r) {
  clearInterval(r.timer); r.mit?.halt(); r.stream.getTracks().forEach(t => t.stop());
  const blob = new Blob(r.chunks, { type: r.mr.mimeType || 'audio/webm' });
  const dur = (Date.now() - r.t0) / 1000;
  rec = null; ui.rec = null;
  if (!KEY) return r.mit?.verwirf();
  if (!blob.size) { r.mit?.verwirf(); render(); return toast('Es kam kein Ton an. Prüfe, ob das Mikrofon erlaubt ist.'); }
  if (r.target === 'entry') {
    const e = { id: uid(), date: ymd(addD(today(), ui.d)), ts: Date.now(), audio: true, dur };
    await storeAudio(e.id, blob);
    mut(() => S.entries.push(e));
    if (S.set.ai && S.set.autoStt) runSTT(e.id, blob, { dialog: r.dialog, mit: r.mit, text: r.text });
    else { r.mit?.verwirf(); if (r.dialog) toast('Für den Dialog die lokale KI in den Einstellungen einschalten.'); }
  } else {
    render();
    if (!S.set.ai) return toast('Für Sprache im Dialog bitte zuerst die lokale KI einrichten.');
    const id = r.target.slice(5);
    ui.busy[id] = 'Wandle Sprache in Text um …'; renderSoft();
    let t = '';
    try { const pcm = await AI.toPCM(blob); await AI.loadSTT(S.set.stt); t = await AI.transcribe(pcm); }
    catch (e) { toast('Spracherkennung: ' + e.message); }
    delete ui.busy[id];
    const e = S.entries.find(x => x.id === id), box = $('#talkin'), prev = box?.value.trim() || '';
    if (e && t) { chatOf(e).push({ role: 'user', content: (prev ? prev + ' ' : '') + t }); talkStep(id); }
    else renderSoft();
  }
}

// ---------------- KI-Funktionen ----------------
const SYS = 'Du bist ein ruhiger, aufmerksamer Begleiter für ein privates Tagebuch. Antworte immer auf Deutsch und duze mich. /no_think';
const SYS_TALK = `Du bist ein systemischer Gesprächspartner für mein privates Tagebuch. Du arbeitest mit Systemtheorie und systemischen Fragetechniken.
So arbeitest du:
- Betrachte mein Anliegen als Teil eines Systems: beteiligte Personen, Rollen, Erwartungen, Regeln, Kontexte (Arbeit, Familie, Freunde, ich selbst).
- Suche Wechselwirkungen, Kreisläufe und Muster statt einfacher Ursache-Wirkung. Frag z. B.: Was passiert davor, was danach? Wer reagiert wie darauf?
- Nutze zirkuläre Fragen (Wie würde X das sehen?), hypothetische Fragen, Skalierungsfragen (0–10), die Wunderfrage, Fragen nach Ausnahmen (Wann ist es anders?), nach Ressourcen und nach dem guten Grund oder Nutzen eines Problems.
- Biete höchstens eine vorsichtige Hypothese an und frag, ob sie passt.
- Stelle pro Antwort nur eine, höchstens zwei Fragen. Halte dich kurz (unter 110 Wörtern). Keine Ratschläge von oben herab, keine Diagnosen.
- Wenn ich von Krisen, Selbstverletzung oder Suizidgedanken spreche: geh behutsam darauf ein und nenne die TelefonSeelsorge (0800 111 0 111, rund um die Uhr, kostenlos) und den Notruf 112.
Antworte immer auf Deutsch und duze mich. /no_think`;

async function ensureLLM() {
  if (!S.set.ai) { toast('Schalte die lokale KI in den Einstellungen ein.'); throw new Error('KI nicht eingerichtet'); }
  return startLLM();
}
// Merkt sich, ob das Laden des Modells die App abstürzen ließ (zu wenig Arbeitsspeicher)
const TRY = 'bujo.llmTry';
function startLLM() {
  try { localStorage.setItem(TRY, S.set.model); } catch {}
  const p = AI.loadLLM(S.set.model);
  p.then(() => { try { localStorage.removeItem(TRY); } catch {} }, () => { try { localStorage.removeItem(TRY); } catch {} });
  return p;
}
// Lädt beide Modelle nacheinander (schont den Arbeitsspeicher)
async function prepareAI() {
  try { await AI.loadSTT(S.set.stt); } catch {}
  const g = await AI.gpuInfo();
  if (g.ok && S.set.autoSum) { try { await startLLM(); toast('Die KI ist bereit.'); } catch {} }
  ui.firstDl = false;
}
let crashed = null, safeMode = false, sttCrashed = null, procCrashed = null;
try { crashed = localStorage.getItem(TRY); localStorage.removeItem(TRY); } catch {}
let leftApp = null;
try { leftApp = localStorage.getItem('bujo.left'); localStorage.removeItem('bujo.left'); } catch {}
try { sttCrashed = localStorage.getItem('bujo.sttTry'); procCrashed = localStorage.getItem('bujo.procTry'); localStorage.removeItem('bujo.sttTry'); localStorage.removeItem('bujo.procTry'); } catch {}
// Absturz-Schleife erkennen: mehr als 3 Starts in 2 Minuten
try {
  const now = Date.now(), boots = JSON.parse(localStorage.getItem('bujo.boots') || '[]').filter(t => now - t < 120000);
  boots.push(now); localStorage.setItem('bujo.boots', JSON.stringify(boots)); safeMode = boots.length > 3;
} catch {}
// Eintrag immer frisch aus dem aktuellen Zustand holen: „Rückgängig“ ersetzt S durch eine Kopie,
// laufende KI-Schritte dürfen danach nicht in veraltete Objekte schreiben.
const entryById = id => S?.entries.find(x => x.id === id);
// Nichts zu hören ist kein Programmfehler: anzeigen, aber nicht melden
const heard = msg => Object.assign(new Error(msg), { heard: true });
const mitLaeuft = new Set();   // letzte Stücke, die noch unterwegs sind: lock() bricht sie ab
async function runSTT(id, blob, opts = {}) {
  if (!entryById(id)) return opts.mit?.verwirf();
  if (opts.text) ui.live[id] = opts.text;
  pipe(id, { stt: 'run', todo: '', ai: '' }); ui.busy[id] = 'Erkenne Text …'; renderSoft();
  let t = '';
  // Inzwischen gesperrt: Die Aufnahme liegt verschlüsselt da, nach dem Entsperren geht es weiter. Kein Text bleibt im Speicher
  const gesperrt = () => { mark('bujo.sttTry', null); mark('bujo.procTry', null); delete ui.live[id]; delete ui.busy[id]; };
  mark('bujo.procTry', id);
  try {
    // Beim Sprechen mitgeschrieben: Es fehlt nur noch das letzte Stück. Sonst wird die ganze Aufnahme erkannt
    if (opts.mit) { mitLaeuft.add(opts.mit); t = await opts.mit.fertig().catch(e => { if (e.offline) throw e; trail('Mitschreiben: ' + errText(e)); return ''; }).finally(() => mitLaeuft.delete(opts.mit)); }
    if (!KEY) return gesperrt();
    const mitgeschrieben = hatSprache(t);
    if (!mitgeschrieben) {
      blob = blob || await loadAudio(id);
      if (!blob) throw new Error('Die Aufnahme ist nicht mehr da.');
      const pcm = await AI.toPCM(blob);
      if (isSilent(pcm)) throw heard('Es kam kaum Ton an. Ist das Mikrofon frei?');
      if (!HOMESRV.HOME) mark('bujo.sttTry', S.set.stt);
      await AI.loadSTT(S.set.stt);
      t = (await AI.transcribe(pcm) || '').trim();
    } else ui.live[id] = t;
    mark('bujo.sttTry', null);
    AI.unloadSTT(); // Speicher frei machen, bevor das Sprachmodell lädt
    if (!KEY) return gesperrt();
    if (!mitgeschrieben && isHallucination(t)) throw heard('Keine Sprache erkannt. Sprich etwas näher am Handy.');
  } catch (err) {
    if (!KEY) return gesperrt();
    mark('bujo.sttTry', null); mark('bujo.procTry', null);
    delete ui.busy[id]; delete ui.live[id];
    if (err.offline) return waitForMac(id, err);
    if (err.heard) trail(err.message); else logErr('Spracherkennung', err);
    pipe(id, { stt: 'err' });
    mut(() => { const c = entryById(id); if (c) c.err = 'Text konnte nicht erkannt werden: ' + errText(err); });
    return;
  }
  delete ui.busy[id]; trail('Spracherkennung: fertig');
  quiet(() => { const c = entryById(id); if (c) c.tmp = t; }); pipe(id, { stt: 'ok' });
  try { await processText(id, opts); } finally { delete ui.live[id]; }
}
// Mac nicht erreichbar: Aufnahme bzw. verschlüsselter Zwischentext bleibt liegen, retryMac macht später weiter
function waitForMac(id, err) {
  trail('Wartet auf den Mac');
  mark('bujo.procTry', null);
  delete ui.pipe[id];
  mut(() => { const c = entryById(id); if (c) { c.mac = true; c.err = errText(err) + ' Die Auswertung folgt automatisch, deine Aufnahme ist gespeichert.'; } });
}
let macBusy = false;
async function retryMac() {
  if (!HOMESRV.HOME || !KEY || macBusy || rec) return;
  if (diag.length > reported()) autoReport(0);
  if (!S.entries.some(e => e.mac)) return;
  macBusy = true;
  try {
    if (!await HOMESRV.ready()) return;
    for (const { id } of S.entries.filter(e => e.mac)) {
      if (!KEY) return;
      quiet(() => { const c = entryById(id); if (c) { delete c.mac; delete c.err; } });
      if (entryById(id)?.tmp) await processText(id); else await runSTT(id, null);
      if (entryById(id)?.mac) return; // wieder weg: beim nächsten Mal weiter
    }
  } finally { macBusy = false; }
}
setInterval(retryMac, 60000);
addEventListener('online', retryMac);

// Aus dem Text (nur im Speicher) Aufgaben und Zusammenfassung ableiten, danach den Text verwerfen.
async function processText(id, opts = {}) {
  let added = 0;
  mut(() => { const c = entryById(id); if (c) { delete c.err; delete c.mac; if (!c.ruled) { added = addAutoTodos(c, textOf(c)); c.nAuto = added; } } });
  pipe(id, { todo: 'ok' }); todoToast(added);
  const gpuOk = (await AI.gpuInfo()).ok;
  if (S.set.ai && S.set.autoSum && gpuOk) { if (await runSum(id) === 'wait') return; } else pipe(id, { ai: gpuOk ? 'skip' : 'nogpu' });
  if (opts.dialog && !gpuOk) toast('Rückfragen brauchen WebGPU, das dein Browser nicht hat.');
  if (opts.dialog && gpuOk) { ui.talk = id; render(); await talkStep(id); document.getElementById('e-' + id)?.querySelector('.talk')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
  await finishEntry(id);
}
async function finishEntry(id) {
  mark('bujo.procTry', null);
  const c = entryById(id);
  if (c?.audio && !S.set.keepAudio) { await idb.del('audio', id).catch(() => {}); mut(() => { const x = entryById(id); if (x) x.audio = false; }); }
  if (ui.talk !== id) { clearTmp(id); pipe(id, { done: true }); trail('Auswertung fertig, Zwischenspeicher gelöscht'); } // alles fertig
}
// Beim Start: Einträge mit Zwischenspeicher wurden nicht fertig (Absturz) → nacheinander fortsetzen
async function resumePending() {
  for (const e of S.entries.filter(x => x.tmp && !x.mac)) {
    if (!KEY) return;
    const id = e.id;
    if ((e.resumeTries || 0) >= 2) {
      mut(() => { const c = entryById(id); if (c) { delete c.tmp; delete c.resumeTries; c.err = 'Nach mehreren Abstürzen ohne Zusammenfassung abgeschlossen. Die Aufgaben sind gespeichert.'; } });
      logErr('Absturz', 'Auswertung mehrfach abgebrochen, ohne Zusammenfassung abgeschlossen');
      continue;
    }
    quiet(() => { const c = entryById(id); if (c) c.resumeTries = (c.resumeTries || 0) + 1; });
    pipe(id, { resume: true });
    await processText(id);
  }
}
async function runSum(id) {
  const e = entryById(id), text = e && textOf(e);
  if (!text) return toast('Der Text dieser Aufnahme wurde schon verworfen.');
  ui.busy[id] = 'Fasse zusammen …'; pipe(id, { ai: 'run' });
  try {
    await ensureLLM();
    const out = await AI.complete([{ role: 'system', content: SYS }, { role: 'user', content:
`Hier ist ein gesprochener Tagebucheintrag (automatisch transkribiert, kann Fehler enthalten):
"""
${text.slice(0, 6000)}
"""
Antworte genau in diesem Format, auf Deutsch, und erfinde nichts dazu:
KERNPUNKTE:
- 3 bis 6 kurze Stichpunkte in Ich-Form: was ich erzählt habe und was mich beschäftigt
THEMEN: bis zu 4 Stichworte, mit Komma getrennt
VORHABEN:
- konkrete Vorhaben, die ich selbst erwähnt habe, als kurze To-dos. Wenn ich einen Tag, ein Datum oder eine Uhrzeit dazu genannt habe, übernimm sie wörtlich (z. B. "Samstag um 15 Uhr Papa anrufen") (oder "- keine")
NÄCHSTE SCHRITTE:
- 1 bis 3 Vorschläge, wie ich weitermachen könnte: klein, konkret, freundlich, in Du-Form` }], { max: 500, temp: 0.3, onText: t => { ui.live[id] = t; const el = $('#live-' + id); if (el) el.textContent = t; } });
    const sec = name => { const m = out.match(new RegExp(name + ':?\\s*([\\s\\S]*?)(?=\\n\\s*(KERNPUNKTE|THEMEN|VORHABEN|NÄCHSTE SCHRITTE|NAECHSTE SCHRITTE)\\s*:|$)', 'i')); return m ? m[1] : ''; };
    const lines = t => t.split('\n').map(x => x.replace(/^\s*[-•*\d.)]+\s*/, '').trim()).filter(x => x && !/^keine\.?$/i.test(x));
    const pts = lines(sec('KERNPUNKTE')), th = sec('THEMEN').split('\n')[0];
    delete ui.busy[id]; delete ui.live[id];
    let added = 0;
    mut(() => {
      const e = entryById(id); if (!e) return;
      e.points = pts.length ? pts.slice(0, 6) : lines(out).slice(0, 6);
      e.sum = e.points.join(' ');
      e.topics = th.split(/[,;]/).map(x => x.trim().replace(/^[-•*]\s*/, '')).filter(Boolean).slice(0, 4);
      e.tasks = lines(sec('VORHABEN')).slice(0, 5);
      e.next = lines(sec('N(?:Ä|AE)CHSTE SCHRITTE')).slice(0, 3);
      added = mergeAiTodos(e, e.tasks);
    });
    todoToast(added); pipe(id, { ai: 'ok' });
  } catch (err) {
    delete ui.busy[id]; delete ui.live[id];
    if (err.offline) { waitForMac(id, err); return 'wait'; }
    logErr('Zusammenfassung', err); pipe(id, { ai: 'err', aiMsg: errText(err) }); }
}
function talkMsgs(e) {
  const intro = `Mein Tagebucheintrag vom ${fD(pd(e.date), { day: 'numeric', month: 'long', year: 'numeric' })}:
"""
${(textOf(e) || (e.points || []).join('\n')).slice(0, 3500)}
"""
Lass uns das systemisch durchgehen. Spiegle in ein, zwei Sätzen, was du verstehst, und stell mir eine oder zwei Rückfragen, die mir helfen, das besser zu verstehen.`;
  return [{ role: 'system', content: SYS_TALK }, { role: 'user', content: intro }, ...chatOf(e).slice(-12)];
}
// sag: Sätze sofort vorlesen, während der Rest noch entsteht (Gesprächsmodus)
const talkJob = {};
const talkStep = (id, sag) => talkJob[id] = talkRun(id, sag).finally(() => { delete talkJob[id]; });
async function talkRun(id, sag) {
  const e = S.entries.find(x => x.id === id); if (!e) return;
  let gesagt = 0; const vor = t => { if (!sag) return; const rest = t.slice(gesagt), [l, r] = saetze(rest); gesagt += rest.length - r.length; l.forEach(x => sag(x)); };
  ui.busy[id] = 'Denkt nach …'; ui.stream = ''; renderSoft();
  try {
    await ensureLLM();
    let msgs = talkMsgs(e);
    if (msgs[2]?.role === 'assistant' && chatOf(e).length > 12) msgs.splice(2, 1);
    const out = await AI.complete(msgs, { max: 320, onText: t => { ui.stream = t; const s = $('#stream'); if (s) s.textContent = t || '…'; vor(t); } });
    if (!KEY) return; if (sag) sag(out.slice(gesagt));
    delete ui.busy[id]; ui.stream = '';
    chatOf(e).push({ role: 'assistant', content: out || '(keine Antwort)' }); renderSoft();
  } catch (err) { delete ui.busy[id]; if (!err.offline) logErr('Dialog', err); renderSoft(); if (sag) throw err; if (err.message !== 'KI nicht eingerichtet') toast('KI: ' + err.message); }
}
// ---------------- Gesprächsmodus (nur Heimserver) ----------------
// Freihändig: zuhören, Pause erkennen, Antwort mit der Mac-Stimme vorlesen, wieder zuhören. Text bleibt nur im Arbeitsspeicher.
const SPRICH = { off: ['Gespräch starten', ''], starting: ['Einen Moment …', ''], listening: ['Ich höre zu', 'Sprich einfach. Nach einer Pause antworte ich.'], hearing: ['Ich höre dich', 'Tippen schickt sofort ab.'], thinking: ['Ich denke nach …', ''], speaking: ['Ich antworte', 'Tippen unterbricht mich.'] };
let gespraech = null;
function sprichStop() { gespraech?.stop(); gespraech = null; ui.sprich = null; }
function sprichTap(id) {
  if (rec) return toast('Beende zuerst die Aufnahme.');
  if (gespraech && ui.sprich.id !== id) sprichStop();
  if (!gespraech) {
    ui.sprich = { id, state: 'off', error: '' };
    gespraech = createGespraech({
      micUrl: 'mic.js', stimme: HOMESRV.say, logErr,
      hoere: async pcm => { const t = await HOMESRV.transcribe(pcm); return isHallucination(t) ? '' : t; },
      antworte: (t, sag) => sprichRunde(id, t, sag),
      onState: s => { if (ui.sprich?.id !== id) return; Object.assign(ui.sprich, s); if (KEY) renderSoft(); },
      onLevel: l => { const el = $('#sprich'); if (el) el.style.setProperty('--laut', l.toFixed(2)); }
    });
  }
  return gespraech.tippe();
}
/** Eine Runde. t leer = Beginn: offene Frage vorlesen oder erste stellen lassen. false beendet das Gespräch */
async function sprichRunde(id, t, sag) {
  const e = entryById(id); if (!e) return false;
  if (!t) {
    await talkJob[id]; const l = chatOf(e).at(-1);
    if (l?.role === 'assistant') sag(l.content); else await talkStep(id, sag);
    return true;
  }
  if (/^\W*(stopp?|fertig|ende|schluss|das war.?s( für heute)?|tschüss|bis später)\W*$/i.test(t)) { sag('Gut, bis später.'); return false; }
  if (t.length < 60 && /\b(halte?|schreib)\b.*\bfest\b|erkenntnisse festhalten/i.test(t)) { sag('Ich halte das Wichtigste fest.'); await runInsight(id); sag(entryById(id)?.insight ? 'Es steht jetzt bei deinem Eintrag.' : 'Das hat gerade nicht geklappt.'); return true; }
  chatOf(e).push({ role: 'user', content: t }); renderSoft();
  await talkStep(id, sag); return true;
}
async function runInsight(id) {
  const e = entryById(id); if (!e || !chatOf(e).length) return;
  ui.busy[id] = 'Hält Erkenntnisse fest …'; renderSoft();
  try {
    await ensureLLM();
    const conv = chatOf(e).map(m => (m.role === 'user' ? 'Ich: ' : 'Begleiter: ') + m.content).join('\n');
    const out = await AI.complete([{ role: 'system', content: SYS }, { role: 'user', content:
`Fasse dieses systemische Gespräch über meinen Tagebucheintrag in 3 bis 5 kurzen Stichpunkten zusammen: sichtbar gewordene Muster und Wechselwirkungen, was mir wichtig ist, und ein möglicher kleiner nächster Schritt. Erfinde nichts.

Eintrag: ${(textOf(e) || (e.points || []).join('; ')).slice(0, 2000)}

Gespräch:
${conv.slice(-5000)}` }], { max: 350, temp: 0.3 });
    delete ui.busy[id];
    mut(() => { const c = entryById(id); if (c) c.insight = out; });
  } catch (err) { delete ui.busy[id]; renderSoft(); if (err.message !== 'KI nicht eingerichtet') toast('KI: ' + err.message); }
}

// Vorlesen nur mit Stimmen, die auf dem Gerät laufen
const localVoices = () => (window.speechSynthesis?.getVoices() || []).filter(v => v.localService && /^de/i.test(v.lang));
function speak(text) {
  const ss = window.speechSynthesis; if (!ss) return;
  if (ss.speaking) { ss.cancel(); return; }
  const v = localVoices(); if (!v.length) return toast('Keine deutsche Offline-Stimme auf diesem Gerät gefunden.');
  const u = new SpeechSynthesisUtterance(text); u.lang = 'de-DE'; u.voice = v.find(x => x.name === S.set.voice) || v[0]; ss.speak(u);
}
let voicesSeen = 0;
window.speechSynthesis?.addEventListener?.('voiceschanged', () => { if (!voicesSeen++ && KEY && ui.tab === 'set') renderSoft(); });

// ---------------- Rendering ----------------
const app = $('#app');
let lastFocus = null;
// Eingaben überleben jedes Neuzeichnen (nichts springt, nichts geht verloren)
const keep = new Map();
document.addEventListener('input', e => { const t = e.target; if (t.id && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) && t.type !== 'checkbox' && t.type !== 'radio' && t.type !== 'file') keep.set(t.id, t.value); }, true);
function render() {
  if (!KEY) { if (!$('.lockcard')) renderLock(); return; } // Anmeldemaske nie grundlos neu aufbauen
  if (!S.set.onboarded && ui.tab !== 'set') ui.tab = 'setup';
  const f = document.activeElement?.id; let sel = null; try { sel = f && document.activeElement.selectionStart; } catch {}
  const y = window.scrollY;
  const opened = [...document.querySelectorAll('details[id]')].filter(d => d.open).map(d => d.id);
  app.innerHTML = shell();
  for (const id of opened) { const d = document.getElementById(id); if (d) d.open = true; }
  for (const [id, val] of keep) { const el = document.getElementById(id); if (el && el.value !== val) el.value = val; }
  if (f) { const el = document.getElementById(f); if (el) { el.focus({ preventScroll: true }); try { if (sel != null) el.setSelectionRange(sel, sel); } catch {} } }
  window.scrollTo(0, y); zeigMit();
}
const renderSoft = render;

function shell() {
  const tabs = TABS.map(([k, l, i]) => `<button data-a="tab" data-t="${k}" ${ui.tab === k ? 'aria-current="page"' : ''}>${ICON[i]}<span>${l}</span></button>`).join('');
  if (ui.tab === 'setup') return `<main class="wrap narrow">${vSetup()}</main>`;
  const view = { heute: vHeute, buch: vBuch, plan: vPlan, set: vSet }[ui.tab]();
  return `<header class="top"><div class="wrap"><span class="brand">Bullet Journal</span><nav class="tabs" aria-label="Bereiche">${tabs}</nav>
  <span class="st" id="st" aria-live="polite">${aiMini()}</span>
  <button class="icon" data-a="undo" title="Rückgängig" aria-label="Rückgängig" ${undo.length ? '' : 'disabled'}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/></svg></button>
  <button class="icon" data-a="tab" data-t="set" title="Einstellungen" aria-label="Einstellungen" ${ui.tab === 'set' ? 'aria-current="page"' : ''}>${ICON.gear}</button></div></header>
  <main class="wrap narrow">${view}</main>
  <nav class="bottom" aria-label="Bereiche"><div class="tabs">${tabs}</div></nav>`;
}

// ---- Heute: nur Sprechen, Zusammenfassung, Aufgaben ----
function vHeute() {
  const key = ymd(today());
  const latest = S.entries.filter(e => e.date === key).sort((a, b) => b.ts - a.ts)[0];
  const open = S.todos.filter(t => !t.done), done = S.todos.filter(t => t.done);
  const ask = S.todos.find(t => !t.done && t.at && !t.cal);
  const recOn = ui.rec === 'entry', starting = ui.rec === 'starting:entry';
  return `
  <section class="page hero2">
    <p class="date">${fD(today(), { weekday: 'long', day: 'numeric', month: 'long' })}</p>
    ${canRec ? `<button class="mic ${recOn ? 'on' : ''}" data-a="rec" aria-label="${recOn ? 'Aufnahme beenden' : 'Sprachnotiz aufnehmen'}">${recOn ? ICON.stop : ICON.mic}</button>
    <p class="rect" id="rect">${recOn ? 'Aufnahme läuft …' : starting ? 'Mikrofon startet …' : 'Tippen und erzählen'}</p>
    ${recOn && rec?.mit ? `<p class="mit" id="mit">${esc(mitText())}</p>` : ''}
    <p class="hint">${recOn ? 'Tippen: fertig · Doppeltippen: fertig + Rückfragen' : ''}</p>` : '<p class="hint">Sprachaufnahme geht in diesem Browser nicht. Nutze die Diktiertaste deiner Tastatur.</p>'}
    <details class="wr" id="d-wr" ${S.draft || !canRec ? 'open' : ''}><summary>oder schreiben</summary>
      <form data-f="entry" class="write"><textarea id="draft" aria-label="Eintrag schreiben" placeholder="Was beschäftigt dich?">${esc(S.draft)}</textarea>
      <div class="row"><button class="btn">Eintragen</button></div></form></details>
  </section>
  ${reportPending() ? `<p class="note err" id="reportask">Es gab einen Fehler. Fehlerbericht an Claude senden? <a class="ghost" href="${esc(reportUrl())}" target="_blank" rel="noopener noreferrer" data-a="reportyes">Ja, senden</a><button class="ghost" data-a="reportno">Nein</button></p>` : ''}
  <div id="ai-home">${aiHome()}</div>
  ${latest ? `<section class="page">${entryMini(latest)}</section>` : ''}
  ${ask ? `<section class="page ask"><p><b>In den Kalender übernehmen?</b><br>${esc(ask.text)} · ${whenLabel(when(ask))}</p>
    ${ui.tcal === ask.id ? calForm(ask) : `<div class="row"><button class="btn hi" data-a="tcal2" data-id="${ask.id}">Ja</button><button class="ghost" data-a="tcalno" data-id="${ask.id}">Nein</button></div>`}</section>` : ''}
  <section class="page"><h2>Aufgaben</h2>
    <ul class="todo">${open.map(todoRow).join('') || '<li class="empty">Noch nichts zu tun. Erzähl einfach, was ansteht.</li>'}</ul>
    <form data-f="todo" class="addf line"><input type="text" id="todo-n" placeholder="Aufgabe hinzufügen" autocomplete="off" aria-label="Aufgabe hinzufügen"><button class="ghost" aria-label="Hinzufügen">+</button></form>
    ${done.length ? `<details class="donebox" id="d-done"><summary>Erledigt (${done.length})</summary><ul class="todo">${done.map(todoRow).join('')}</ul></details>` : ''}
  </section>`;
}
const when = t => t.at ? { d: new Date(t.at), hasTime: !!t.hasTime } : null;
function todoRow(t) {
  const w = when(t), i = S.todos.filter(x => !x.done).indexOf(t), n = S.todos.filter(x => !x.done).length;
  return `<li class="${t.done ? 'x' : ''}${!t.done && t.origin !== 'user' && Date.now() - t.ts < 90000 ? ' new' : ''}"><button class="sig" data-a="tdone" data-id="${t.id}" aria-label="${t.done ? 'Wieder öffnen' : 'Erledigt'}">${t.done ? '×' : '•'}</button>
  <span class="t">${esc(t.text)}${w ? ` <span class="when">${whenLabel(w)}${t.cal === 'yes' ? ' · im Kalender' : ''}</span>` : ''}</span>
  ${!t.done ? `<button class="mini" data-a="tup" data-id="${t.id}" aria-label="Nach oben" ${i === 0 ? 'disabled' : ''}>↑</button><button class="mini" data-a="tdn" data-id="${t.id}" aria-label="Nach unten" ${i === n - 1 ? 'disabled' : ''}>↓</button>` : ''}
  ${w && !t.done && t.cal ? `<button class="mini" data-a="tcal2" data-id="${t.id}" aria-label="In den Kalender">${ICON.today}</button>` : ''}
  <button class="mini" data-a="tdel" data-id="${t.id}" aria-label="Streichen">✕</button></li>
  ${ui.tcal === t.id && t.cal ? `<li class="calrow">${calForm(t)}</li>` : ''}`;
}
function calForm(t) {
  const w = when(t);
  return `<form data-f="tcal2" data-id="${t.id}" class="calf"><input type="text" id="tc2-n" value="${esc(t.text)}" aria-label="Titel">
  <input type="date" id="tc2-d" value="${ymd(w.d)}" aria-label="Datum"><input type="time" id="tc2-t" value="${pad(w.d.getHours())}:${pad(w.d.getMinutes())}" aria-label="Uhrzeit">
  <select id="tc2-a" aria-label="Erinnerung"><option value="0">Erinnerung zur Startzeit</option><option value="15" selected>15 Min vorher</option><option value="60">1 Std vorher</option><option value="1440">1 Tag vorher</option></select>
  <div class="row"><button class="btn hi">Eintragen</button><button type="button" class="ghost" data-a="tcalx">Abbrechen</button></div></form>`;
}
function pipeLine(e) {
  const p = ui.pipe[e.id]; if (!p) return '';
  const icon = st => ({ run: '…', ok: '✓', err: '✗' }[st] || '');
  const steps = [];
  if (p.resume) steps.push(['ok', 'Wird fortgesetzt (App war vorher abgebrochen)']);
  // Ablauf: 1 Transkription → 2 Aufgaben → 3 Überarbeitung → Zwischenspeicher löschen
  if (p.stt) steps.push([p.stt, p.stt === 'ok' ? 'Transkribiert (verschlüsselt zwischengespeichert)' : p.stt === 'run' ? 'Transkription läuft' : 'Transkription fehlgeschlagen']);
  if (p.todo) steps.push([p.todo, e.nAuto ? `${e.nAuto} ${e.nAuto === 1 ? 'Aufgabe' : 'Aufgaben'} erstellt` : 'Keine Aufgaben erkannt']);
  if (p.ai === 'run') steps.push(['run', 'Überarbeitung läuft (Aufgaben verfeinern, zusammenfassen)']);
  else if (p.ai === 'ok') steps.push(['ok', 'Überarbeitet und zusammengefasst']);
  else if (p.ai === 'err') steps.push(['err', 'Überarbeitung fehlgeschlagen: ' + (p.aiMsg || '')]);
  else if (p.ai === 'nogpu') steps.push(['', 'Überarbeitung braucht WebGPU (fehlt hier)']);
  if (p.done) steps.push(['ok', 'Zwischenspeicher gelöscht']);
  return `<ul class="pipe">${steps.map(([st, t]) => `<li class="${st}"><b>${icon(st)}</b> ${esc(t)}</li>`).join('')}</ul>`;
}
function entryMini(e) {
  const busy = ui.busy[e.id], mine = S.todos.filter(t => t.src === e.id), canTalk = !!(e.tmp || e.points?.length || e.text);
  const full = ui.tab === 'buch';
  return `<article class="entry mini-e" id="e-${e.id}"><header><time>${full ? fD(pd(e.date), { weekday: 'short', day: 'numeric', month: 'numeric' }) + ' · ' : ''}${hm(e.ts)}</time>
    ${e.audio ? `<button class="ghost" data-a="play" data-id="${e.id}">${ui.play === e.id ? '■ Stopp' : '▶ anhören'}</button>` : ''}
    ${busy ? `<span class="busy">${esc(busy)}</span>` : ''}</header>
    ${pipeLine(e)}
    ${e.err ? `<p class="note ${/noch nicht ausgewertet|App geschlossen wurde|folgt automatisch/.test(e.err) ? '' : 'err'}">${esc(e.err)} ${e.audio ? `<button class="ghost" data-a="stt" data-id="${e.id}" ${busy ? 'disabled' : ''}>${/noch nicht ausgewertet/.test(e.err) ? 'Jetzt auswerten' : 'Nochmal versuchen'}</button>` : ''}<button class="ghost" data-a="dict" data-id="${e.id}">Per Tastatur diktieren</button></p>` : ''}
    ${ui.dict === e.id ? `<form data-f="dict" data-id="${e.id}" class="write"><label for="dict-txt">Tippe auf das Mikrofon deiner Tastatur und sprich. Daraus entstehen die Aufgaben, der Text wird danach gelöscht.</label><textarea id="dict-txt" rows="4"></textarea><div class="row"><button class="btn">Auswerten</button><button type="button" class="ghost" data-a="dictx">Abbrechen</button></div></form>` : ''}
    ${busy === 'Fasse zusammen …' || (busy && ui.live[e.id]) ? `<p class="txt muted" id="live-${e.id}">${esc(ui.live[e.id] || '')}</p>` : ''}
    ${full && mine.length ? `<p class="lbl">Aufgaben</p><ul class="pts">${mine.map(t => `<li>${t.done ? '<s>' + esc(t.text) + '</s>' : esc(t.text)}</li>`).join('')}</ul>` : ''}
    ${e.points?.length ? `<details id="pt-${e.id}" ${full ? 'open' : ''}><summary>Zusammenfassung</summary><ul class="pts">${e.points.map(x => `<li>${esc(x)}</li>`).join('')}</ul></details>` : ''}
    ${e.text ? `<details id="ft-${e.id}"><summary>Alter gespeicherter Text</summary><p class="txt">${esc(e.text)}</p></details>` : ''}
    ${e.insight ? `<p class="lbl">Erkenntnisse</p><p class="txt">${esc(e.insight)}</p>` : ''}
    ${e.next?.length ? `<p class="lbl">Vorschläge</p><ul class="next">${e.next.map((t, i) => `<li><span>→ ${esc(t)}</span><button class="ghost" data-a="n2t" data-id="${e.id}" data-i="${i}">+ Aufgabe</button></li>`).join('')}</ul>` : ''}
    <div class="acts">${canTalk ? `<button class="ghost" data-a="talk" data-id="${e.id}" ${busy ? 'disabled' : ''}>${ui.talk === e.id ? 'Dialog schließen' : 'Weiter darüber sprechen'}</button>` : ''}
    <details class="more" id="more-${e.id}"><summary aria-label="Mehr Aktionen">mehr</summary><div class="row">
      ${e.tmp || e.text ? `<button class="ghost" data-a="sum" data-id="${e.id}" ${busy ? 'disabled' : ''}>${e.points?.length ? 'Neu zusammenfassen' : 'Zusammenfassen'}</button>` : ''}
      ${chatOf(e).length > 1 ? `<button class="ghost" data-a="ins" data-id="${e.id}" ${busy ? 'disabled' : ''}>Erkenntnisse festhalten</button>` : ''}
      <button class="ghost" data-a="edel" data-id="${e.id}">Eintrag löschen</button></div></details></div>
    ${ui.talk === e.id ? talkPanel(e) : ''}</article>`;
}
// ---- Planen: Ziele, Routinen, Challenges ----
function vPlan() {
  const ps = ui.ps || 'ziele';
  return `<div class="seg" role="group" aria-label="Bereich">${[['ziele', 'Ziele'], ['tracker', 'Routinen'], ['chall', 'Challenges']].map(([k, l]) => `<button data-a="ps" data-v="${k}" aria-pressed="${ps === k}">${l}</button>`).join('')}</div>
  ${ps === 'ziele' ? checkin() + vZiele() : ps === 'tracker' ? vTracker() : vChall()}`;
}
// ---- Einmalige Einrichtung ----
function vSetup() {
  const g = AI.st.gpu, m = AI.MODELS[S.set.model];
  return `<section class="page"><h1>Willkommen${META.user ? ', ' + esc(META.user) : ''}</h1>
  <p>So funktioniert dein Journal: Tippen, erzählen, nochmal tippen. Daraus werden automatisch Stichpunkte, Aufgaben und Vorschläge.</p>
  <h2>Lokale KI</h2>
  ${HOMESRV.HOME ? '<p>Zuhören und Zusammenfassen übernimmt dein Mac. Dein Handy lädt nichts herunter. Der Mac speichert weder Ton noch Text.</p>' : `<p>Damit das klappt, lädt die App einmalig eine kleine KI auf dein Handy (${m.label}, ${m.size}). Am besten im WLAN. Danach läuft alles offline, nichts verlässt dein Handy.</p>`}
  ${g && !g.ok ? '<p class="note">Dein Browser kann keine Zusammenfassung (kein WebGPU). Die Spracherkennung klappt trotzdem.</p>' : ''}
  <div class="row"><button class="btn hi" data-a="setupgo">Los geht's</button></div>
  ${HOMESRV.HOME ? '' : '<p class="small muted">Das Modell kannst du später in den Einstellungen wechseln.</p>'}
  ${ui.bioAv && !ui.bio && pendingPw ? `<h2>${BIO_NAME}</h2><p>Statt Passwort beim Öffnen.</p><button class="btn alt" data-a="setupbio">${BIO_NAME} einschalten</button>` : ''}
  </section>`;
}
function checkin() {
  // Ziel-Check: offene Ziele aus abgelaufenen Perioden
  const out = [];
  for (const s of ['w', 'm', 'y']) {
    const prev = curPeriod(s, -1);
    const open = S.goals.filter(g => g.scope === s && g.period === prev && g.status === 'open');
    if (open.length) out.push(`<div class="note"><b>Ziel-Check ${pShort(s, prev)}:</b> ${open.length} ${open.length === 1 ? 'Ziel ist' : 'Ziele sind'} offen geblieben. <span class="row" style="margin-top:6px"><button class="ghost" data-a="gotoGoals" data-s="${s}" data-o="-1">Durchgehen</button><button class="ghost" data-a="gmigall" data-s="${s}" data-p="${prev}">Alle übernehmen</button></span></div>`);
  }
  const d = new Date().getDay();
  if ((d === 0 || d === 1) && !out.length) out.push(`<div class="note">Wochenrückblick: Was lief gut, was nimmst du mit? Sprich es ein oder schau in den Tracker.</div>`);
  return out.join('');
}
function habRow(r, key) {
  const on = isChk(r.id, key), wc = weekCount(r.id, ymd(monday(pd(key)))), s = streak(r.id);
  return `<div class="hab"><button class="chk ${on ? 'on' : ''}" data-a="chk" data-r="${r.id}" data-d="${key}" aria-pressed="${on}" aria-label="${esc(r.name)} erledigt">${on ? ICON.check : ''}</button>
  <span class="n">${esc(r.name)}<span class="m">${wc} von ${r.target} diese Woche${s > 1 ? ` · Serie ${s} Tage` : ''}</span></span></div>`;
}
function logItem(it, key) {
  const g = it.t === 'note' ? '–' : it.t === 'event' ? (it.done ? '⊗' : '○') : it.done === 'mig' ? '&gt;' : it.done ? '×' : '•';
  const cls = it.done === 'mig' ? 'mig' : it.done ? 'done' : '';
  return `<li class="${cls}"><button class="sig" data-a="ltog" data-d="${key}" data-i="${it.id}" aria-label="Status ändern">${g}</button><span class="t">${esc(it.text)}</span>
  ${it.t === 'task' && !it.done ? `<button class="mini" data-a="lmig" data-d="${key}" data-i="${it.id}" title="Auf morgen verschieben" aria-label="Auf morgen verschieben">›</button>` : ''}
  <button class="mini" data-a="ldel" data-d="${key}" data-i="${it.id}" title="Löschen" aria-label="Löschen">✕</button></li>`;
}
function sprichKnopf(e) {
  if (!HOMESRV.HOME || !canRec) return '';
  const s = ui.sprich?.id === e.id ? ui.sprich : { state: 'off', error: '' }, [name, tipp] = SPRICH[s.state];
  return `<div class="sprich"><button type="button" id="sprich" class="${s.state}" data-a="sprich" data-id="${e.id}" ${s.state === 'starting' || s.state === 'thinking' ? 'disabled' : ''}>${s.state === 'off' ? ICON.mic : ''}<span role="status">${name}</span></button>
  ${s.error || tipp ? `<p class="small ${s.error ? 'note' : 'muted'}">${esc(s.error || tipp)}</p>` : ''}${s.state === 'off' ? '' : '<button type="button" class="ghost" data-a="sprichx">Gespräch beenden</button>'}</div>`;
}
function talkPanel(e) {
  const busy = ui.busy[e.id];
  return `<div class="talk"><p class="muted small">Systemischer Dialog · läuft lokal, wird nicht gespeichert (nur die Erkenntnisse, wenn du sie festhältst)</p>
  <ol class="msgs">${chatOf(e).map(m => `<li class="${m.role}">${esc(m.content)}</li>`).join('')}${busy === 'Denkt nach …' ? `<li class="assistant" id="stream">${esc(ui.stream || '…')}</li>` : ''}</ol>
  ${sprichKnopf(e)}
  <form data-f="talk" data-id="${e.id}" class="write"><textarea id="talkin" rows="3" placeholder="Deine Antwort …"></textarea>
  <div class="row">${canRec && !HOMESRV.HOME ? `<button type="button" class="btn ${ui.rec === 'talk:' + e.id ? 'warn' : 'hi'}" data-a="trec" data-id="${e.id}">${ui.rec === 'talk:' + e.id ? '■ Fertig' : 'Antwort sprechen'}</button>` : ''}<span class="grow"></span>
  ${chatOf(e).length > 1 ? `<button type="button" class="ghost" data-a="ins" data-id="${e.id}" ${busy ? 'disabled' : ''}>Erkenntnisse festhalten</button>` : ''}
  <button class="btn" ${busy ? 'disabled' : ''}>Senden</button></div></form></div>`;
}

// ---- Tagebuch ----
function vBuch() {
  return `<section class="page"><h2>Tagebuch</h2>
  <input type="search" id="q" placeholder="Einträge durchsuchen" value="${esc(ui.q)}" aria-label="Einträge durchsuchen">
  <div id="elist" style="margin-top:12px">${entryList()}</div></section>`;
}
function entryList() {
  const q = ui.q.trim().toLowerCase();
  const list = S.entries.filter(e => !q || [e.sum, e.insight, ...(e.topics || []), ...(e.next || []), ...S.todos.filter(t => t.src === e.id).map(t => t.text)].join(' ').toLowerCase().includes(q)).sort((a, b) => b.ts - a.ts);
  if (!list.length) return `<p class="empty">${q ? 'Nichts gefunden.' : 'Noch keine Einträge. Auf „Heute“ kannst du loslegen.'}</p>`;
  return list.map(entryMini).join('');
}

// ---- Ziele ----
function vZiele() {
  const s = ui.gs, p = curPeriod(s, ui.go);
  return `<section class="sec">
  <div class="seg" role="group" aria-label="Zeitraum">${[['w', 'Woche'], ['m', 'Monat'], ['y', 'Jahr']].map(([k, l]) => `<button data-a="gs" data-v="${k}" aria-pressed="${s === k}">${l}</button>`).join('')}</div>
  <div class="navp"><button class="mini" data-a="go" data-v="-1" aria-label="Zurück">‹</button><h2>${pLabel(s, p)}</h2><button class="mini" data-a="go" data-v="1" aria-label="Weiter">›</button></div>
  ${ui.go ? '<button class="ghost" data-a="go" data-v="0">Zur aktuellen Periode</button>' : ''}
  ${goalBlock(s, p)}</section>`;
}
function goalBlock(s, p) {
  const gs = S.goals.filter(g => g.scope === s && g.period === p);
  const prev = shiftP(s, p, -1), open = S.goals.filter(g => g.scope === s && g.period === prev && g.status === 'open');
  const done = gs.filter(g => g.status === 'done').length, rel = gs.filter(g => g.status !== 'mig' && g.status !== 'drop').length;
  return `${open.length ? `<div class="note">${open.length} offene${open.length === 1 ? 's Ziel' : ' Ziele'} aus ${pShort(s, prev)} <button class="ghost" data-a="gmigall" data-s="${s}" data-p="${prev}">übernehmen</button></div>` : ''}
  ${rel ? `<div class="score"><span class="big">${done}/${rel}</span><span class="muted">erreicht</span></div><div class="bar" style="margin-bottom:12px"><i style="width:${Math.round(done / rel * 100)}%"></i></div>` : ''}
  <ul class="bl">${gs.map(goalItem).join('') || '<li class="muted" style="border:0">Noch keine Ziele. Was willst du in diesem Zeitraum erreichen?</li>'}</ul>
  <form data-f="goal" data-s="${s}" data-p="${p}" class="addf"><input type="text" id="g-${s}" placeholder="Neues Ziel" autocomplete="off"><button class="btn">+</button></form>`;
}
function goalItem(g) {
  const sig = g.status === 'done' ? '×' : g.status === 'mig' ? '&gt;' : g.status === 'drop' ? '–' : '•';
  const cls = { done: 'done', mig: 'mig', drop: 'drop' }[g.status] || '';
  const calOpen = ui.cal === g.id, end = pEnd(g.scope, g.period);
  return `<li class="${cls}" style="flex-wrap:wrap"><button class="sig" data-a="gtog" data-id="${g.id}" aria-label="Erledigt umschalten">${sig}</button><span class="t">${esc(g.text)}${g.status === 'mig' ? ' <span class="muted small">→ ' + SNEXT[g.scope] + '</span>' : ''}</span>
  ${g.status === 'open' ? `<button class="mini" data-a="gcal" data-id="${g.id}" title="In den Kalender" aria-label="In den Kalender">${ICON.today}</button><button class="mini" data-a="gmig" data-id="${g.id}" title="In ${SNEXT[g.scope]} verschieben" aria-label="Verschieben">›</button><button class="mini" data-a="gdrop" data-id="${g.id}" title="Streichen" aria-label="Streichen">–</button>` : ''}
  ${g.status === 'drop' ? `<button class="mini" data-a="gdrop" data-id="${g.id}" title="Wieder aufnehmen" aria-label="Wieder aufnehmen">↺</button>` : ''}
  <button class="mini" data-a="gdel" data-id="${g.id}" title="Löschen" aria-label="Löschen">✕</button>
  ${calOpen ? `<form data-f="gcal" data-id="${g.id}" class="calf" style="width:100%"><span class="small muted" style="width:100%">Erinnerung im Kalender (lädt eine Termin-Datei, die du in deinen Kalender übernimmst):</span>
    <input type="date" id="gc-d" value="${ymd(end)}" aria-label="Datum"><input type="time" id="gc-t" value="18:00" aria-label="Uhrzeit"><button class="btn">Termin laden</button></form>` : ''}</li>`;
}

// ---- Tracker ----
function vTracker() {
  const s = ui.ts;
  let body = '';
  if (s === 'w') {
    const m0 = addD(monday(today()), ui.to * 7), days = [...Array(7)].map((_, i) => addD(m0, i)), tk = ymd(today());
    const tot = S.routines.reduce((a, r) => a + r.target, 0), got = S.routines.reduce((a, r) => a + Math.min(r.target, weekCount(r.id, ymd(m0))), 0);
    body = `<div class="navp"><button class="mini" data-a="to" data-v="-1" aria-label="Zurück">‹</button><h2>${pLabel('w', ymd(m0))}</h2><button class="mini" data-a="to" data-v="1" aria-label="Weiter" ${ui.to >= 0 ? 'disabled' : ''}>›</button></div>
    ${tot ? `<div class="score"><span class="big">${Math.round(got / tot * 100)} %</span><span class="muted">deiner Wochenziele bei den Routinen</span></div>` : ''}
    ${S.routines.length ? `<div class="scroll"><table class="grid"><thead><tr><th></th>${days.map((d, i) => `<th class="${ymd(d) === tk ? 'today' : ''}">${DOW[i]}<br>${d.getDate()}</th>`).join('')}</tr></thead><tbody>
    ${S.routines.map(r => `<tr><td class="nm">${esc(r.name)}<span class="m">${weekCount(r.id, ymd(m0))} von ${r.target}</span></td>${days.map(d => { const k = ymd(d), on = isChk(r.id, k); return `<td><button class="chk ${on ? 'on' : ''}" data-a="chk" data-r="${r.id}" data-d="${k}" aria-pressed="${on}" aria-label="${esc(r.name)} ${k}" ${k > tk ? 'disabled' : ''}>${on ? ICON.check : ''}</button></td>`; }).join('')}</tr>`).join('')}
    </tbody></table></div>` : ''}`;
  } else if (s === 'm') {
    const t = today(), md = new Date(t.getFullYear(), t.getMonth() + ui.to, 1), n = dim(md.getFullYear(), md.getMonth()), tk = ymd(t);
    const days = [...Array(n)].map((_, i) => new Date(md.getFullYear(), md.getMonth(), i + 1));
    const el = days.filter(d => ymd(d) <= tk).length;
    body = `<div class="navp"><button class="mini" data-a="to" data-v="-1" aria-label="Zurück">‹</button><h2>${MON[md.getMonth()]} ${md.getFullYear()}</h2><button class="mini" data-a="to" data-v="1" aria-label="Weiter" ${ui.to >= 0 ? 'disabled' : ''}>›</button></div>
    ${S.routines.length ? `<div class="scroll"><table class="grid m"><thead><tr><th></th>${days.map(d => `<th class="${ymd(d) === tk ? 'today' : ''}">${d.getDate()}<br>${DOW[(d.getDay() + 6) % 7].slice(0, 1)}</th>`).join('')}<th></th></tr></thead><tbody>
    ${S.routines.map(r => { const c = days.filter(d => isChk(r.id, ymd(d))).length, exp = r.target / 7 * el; return `<tr><td class="nm">${esc(r.name)}</td>${days.map(d => { const k = ymd(d), on = isChk(r.id, k); return `<td><button class="chk ${on ? 'on' : ''}" data-a="chk" data-r="${r.id}" data-d="${k}" aria-pressed="${on}" aria-label="${esc(r.name)} ${k}" ${k > tk ? 'disabled' : ''}>${on ? ICON.check : ''}</button></td>`; }).join('')}<td class="cnt">${exp ? Math.min(100, Math.round(c / exp * 100)) + ' %' : ''}</td></tr>`; }).join('')}
    </tbody></table></div>` : ''}`;
  } else {
    const Y = today().getFullYear() + ui.to, tk = ymd(today());
    body = `<div class="navp"><button class="mini" data-a="to" data-v="-1" aria-label="Zurück">‹</button><h2>${Y}</h2><button class="mini" data-a="to" data-v="1" aria-label="Weiter" ${ui.to >= 0 ? 'disabled' : ''}>›</button></div>
    ${MON.map((mn, m) => {
      const n = dim(Y, m); let el = 0, c = 0;
      for (let i = 1; i <= n; i++) { const k = ymd(new Date(Y, m, i)); if (k > tk) break; el++; for (const r of S.routines) if (isChk(r.id, k)) c++; }
      const exp = S.routines.reduce((a, r) => a + r.target / 7 * el, 0), pct = exp ? Math.min(100, Math.round(c / exp * 100)) : 0;
      const mg = S.goals.filter(g => g.scope === 'm' && g.period === `${Y}-${pad(m + 1)}`), md = mg.filter(g => g.status === 'done').length;
      return `<button class="yr" data-a="ymon" data-y="${Y}" data-m="${m}" aria-label="${mn} öffnen"><span>${mn}</span><div class="bar"><i style="width:${pct}%"></i></div><em>${el ? pct + ' %' : '–'}${mg.length ? `<br>${md}/${mg.length} Ziele` : ''}</em></button>`;
    }).join('')}`;
  }
  return `<section class="sec"><div class="seg" role="group" aria-label="Ansicht">${[['w', 'Woche'], ['m', 'Monat'], ['y', 'Jahr']].map(([k, l]) => `<button data-a="ts" data-v="${k}" aria-pressed="${s === k}">${l}</button>`).join('')}</div>${body}
  ${!S.routines.length ? '<p class="empty">Leg unten deine erste Routine an.</p>' : ''}</section>
  <section class="sec"><h2>Routinen verwalten</h2>
  ${S.routines.map(r => ui.rtedit === r.id ? `<form data-f="rte" data-id="${r.id}" class="rt"><div class="rtf"><div><label for="rte-n">Name</label><input type="text" id="rte-n" value="${esc(r.name)}"></div>
    <div><label for="rte-t">Häufigkeit</label><select id="rte-t">${[7, 6, 5, 4, 3, 2, 1].map(n => `<option value="${n}" ${r.target === n ? 'selected' : ''}>${TGT(n)}</option>`).join('')}</select></div>
    <div><label for="rte-h">Erinnerung um</label><input type="time" id="rte-h" value="${esc(r.time || '08:00')}"></div></div>
    <div class="row"><button class="btn">Speichern</button><button type="button" class="ghost" data-a="rcal" data-id="${r.id}">Erinnerung in Kalender</button><button type="button" class="ghost" data-a="rdel" data-id="${r.id}">Löschen</button><button type="button" class="ghost" data-a="rtx">Schließen</button></div></form>`
    : `<div class="hab rt"><span class="n">${esc(r.name)}<span class="m">${TGT(r.target)}${streak(r.id) > 1 ? ' · Serie ' + streak(r.id) + ' Tage' : ''}</span></span><button class="ghost" data-a="rted" data-id="${r.id}">Bearbeiten</button></div>`).join('')}
  <form data-f="rt" class="rtf"><div><label for="rt-n">Neue Routine</label><input type="text" id="rt-n" placeholder="z. B. 20 Minuten lesen" autocomplete="off"></div>
  <div><label for="rt-t">Häufigkeit</label><select id="rt-t">${[7, 6, 5, 4, 3, 2, 1].map(n => `<option value="${n}">${TGT(n)}</option>`).join('')}</select></div>
  <div style="align-self:end"><button class="btn" style="width:100%">Anlegen</button></div></form>
  ${!S.routines.length ? `<p class="small muted">Ideen zum Antippen:</p><div class="row">${['Meditieren', 'Sport', '20 Min lesen', 'Tagebuch sprechen', 'Kein Handy nach 22 Uhr', '2 Liter trinken'].map(x => `<button class="ghost" data-a="rtq" data-v="${x}">${x}</button>`).join('')}</div>` : ''}</section>`;
}

// ---- Challenges ----
function vChall() {
  const tk = ymd(today());
  return `<section class="sec"><h2>Challenges</h2>
  ${S.challenges.length ? S.challenges.slice().sort((a, b) => b.start.localeCompare(a.start)).map(c => {
    const end = ymd(addD(pd(c.start), c.days - 1)), n = Object.keys(c.done).length, over = tk > end, notyet = tk < c.start;
    const dayN = Math.min(c.days, Math.round((today() - pd(c.start)) / 864e5) + 1);
    return `<div class="ch"><div class="row"><h3 class="grow" style="margin:0">${esc(c.name)}</h3><button class="ghost" data-a="ccal" data-id="${c.id}">Erinnerung in Kalender</button><button class="ghost" data-a="cdel" data-id="${c.id}">Löschen</button></div>
    ${c.why ? `<p class="muted">Warum: ${esc(c.why)}</p>` : ''}
    <p>${notyet ? `Startet am ${fD(pd(c.start), { day: 'numeric', month: 'long' })}` : over ? `Abgeschlossen: <b>${n} von ${c.days}</b> Tagen geschafft` : `Tag ${dayN} von ${c.days} · <b>${n}</b> geschafft · noch ${c.days - dayN} Tage`}</p>
    <div class="bar"><i style="width:${Math.round(n / c.days * 100)}%"></i></div>
    <div class="days">${[...Array(c.days)].map((_, i) => { const k = ymd(addD(pd(c.start), i)), on = !!c.done[k]; return `<button class="${on ? 'on' : ''} ${k === tk ? 'td' : ''}" data-a="cchk" data-c="${c.id}" data-d="${k}" aria-pressed="${on}" aria-label="Tag ${i + 1}" ${k > tk ? 'disabled' : ''}>${i + 1}</button>`; }).join('')}</div></div>`;
  }).join('') : '<p class="empty">Noch keine Challenge. Wie wäre es mit 30 Tagen etwas Neuem?</p>'}</section>
  <section class="sec"><h2>Neue Challenge</h2><form data-f="ch" class="rtf" style="grid-template-columns:minmax(0,1fr)">
  <div><label for="ch-n">Was willst du durchziehen?</label><input type="text" id="ch-n" placeholder="z. B. 30 Tage jeden Morgen 10 Minuten meditieren" autocomplete="off"></div>
  <div class="row"><div class="grow"><label for="ch-d">Dauer</label><select id="ch-d">${[7, 14, 21, 30, 66, 100].map(n => `<option value="${n}" ${n === 30 ? 'selected' : ''}>${n} Tage</option>`).join('')}</select></div>
  <div class="grow"><label for="ch-s">Start</label><input type="date" id="ch-s" value="${ymd(today())}"></div></div>
  <div><label for="ch-w">Warum ist dir das wichtig? (optional)</label><input type="text" id="ch-w" autocomplete="off"></div>
  <div><button class="btn">Challenge starten</button></div></form></section>`;
}

// ---- Einstellungen ----
function vSet() {
  const a = AI.st, g = a.gpu;
  const pct = x => Math.round((x || 0) * 100);
  return `  <section class="sec"><h2>Lokale KI</h2>
  <p>Die KI ist <b>${S.set.ai ? 'eingeschaltet' : 'ausgeschaltet'}</b>. ${HOMESRV.HOME ? 'Sie läuft auf deinem Mac. Dein Handy lädt keine Modelle.' : 'Sie läuft nur auf deinem Gerät und startet, sobald du etwas aufnimmst.'}</p>
  ${g && !g.ok ? '<div class="note err">Dieser Browser bietet kein WebGPU. Spracherkennung funktioniert, Zusammenfassung und Dialog nicht. Am besten: aktuelles Chrome auf Android oder Safari ab iOS 26.</div>' : ''}
  ${HOMESRV.HOME ? '' : `<div id="ai-status">${aiStatus()}</div>`}
  <div class="row">${HOMESRV.HOME || (AI.st.llm === 'ready' && AI.st.stt === 'ready') ? '' : '<button class="btn hi" data-a="aiload">Jetzt laden</button>'}<button class="ghost" data-a="aitoggle">${S.set.ai ? 'KI ausschalten' : 'KI einschalten'}</button></div>
  ${HOMESRV.HOME ? '' : `<h3>Sprachmodell</h3>
  ${Object.entries(AI.MODELS).map(([k, m]) => `<label class="opt"><input type="radio" name="model" value="${k}" data-a="setmodel" ${S.set.model === k ? 'checked' : ''}><span><b>${m.label} · ${m.size}</b><span class="muted small">${m.hint}${k === defaultModel() ? ' · empfohlen für dein Gerät' : ''}</span></span></label>`).join('')}
  <h3>Spracherkennung</h3>
  ${Object.entries(AI.STT).map(([k, m]) => `<label class="opt"><input type="radio" name="stt" value="${k}" data-a="setstt" ${S.set.stt === k ? 'checked' : ''}><span><b>${m.label} · ${m.size}</b></span></label>`).join('')}`}
  <label class="opt"><input type="checkbox" data-a="setauto" data-k="autoSum" ${S.set.autoSum ? 'checked' : ''}><span><b>Automatisch zusammenfassen</b><span class="muted small">Aus: nur Text, keine Stichpunkte und Aufgaben</span></span></label>
  <label class="opt"><input type="checkbox" data-a="setauto" data-k="keepAudio" ${S.set.keepAudio ? 'checked' : ''}><span><b>Sprachaufnahme zum Anhören behalten</b><span class="muted small">Aus: Nach der Auswertung wird die Aufnahme gelöscht. Der erkannte Text wird nie gespeichert, nur Aufgaben und Zusammenfassung.</span></span></label>
  ${S.set.ai && !HOMESRV.HOME ? '<button class="ghost" data-a="aidel">Heruntergeladene Modelle löschen</button>' : ''}
  </section>
<section class="sec"><h2>Anmeldung</h2>
  <p>Angemeldet als <b>${esc(META.user || '–')}</b>.</p>
  ${ui.bio ? `<p><b>${BIO_NAME} ist aktiv.</b> Beim Öffnen der App meldest du dich damit an.</p><button class="ghost" data-a="biooff">${BIO_NAME} ausschalten</button>`
    : ui.bioAv ? `<p>Mit ${BIO_NAME} anmelden statt mit Passwort. Einmal kurz mit deinem Passwort bestätigen:</p>
      <form data-f="bioon" class="addf"><input type="password" id="bio-pw" placeholder="Passwort" autocomplete="current-password"><button class="btn hi">Aktivieren</button></form>`
    : '<p class="muted">Dieses Gerät oder dieser Browser bietet keine Anmeldung per Fingerabdruck oder Gesicht. Du bleibst trotzdem angemeldet, wenn du das beim Anmelden ausgewählt hast.</p>'}
  </section>
  <section class="sec"><h2>Backup</h2>
  <p>Das Backup ist genauso verschlüsselt wie das Tagebuch und nur mit deinem Passwort lesbar. Damit kannst du auch auf ein neues Handy umziehen.</p>
  <div class="row"><button class="btn alt" data-a="bak" data-v="1">Backup mit Aufnahmen</button><button class="btn alt" data-a="bak" data-v="0">Backup nur Text</button></div>
  <h3>Passwort ändern</h3>
  <form data-f="pw" class="rtf" style="grid-template-columns:minmax(0,1fr)"><input type="password" id="pw-old" placeholder="Aktuelles Passwort" autocomplete="current-password"><input type="password" id="pw-new" placeholder="Neues Passwort (mind. 8 Zeichen)" autocomplete="new-password"><div><button class="btn alt">Ändern</button></div></form>
  </section>
  <section class="sec"><h2>Privatsphäre</h2>
  <ul class="priv">
    <li>Alle Einträge, Aufnahmen und Ziele liegen <b>verschlüsselt (AES-256)</b> nur auf diesem Gerät. Ohne dein Passwort kann sie niemand lesen — auch nicht das Betriebssystem, Backups oder ein Anbieter.</li>
    ${HOMESRV.HOME ? '<li>Zum Auswerten gehen Aufnahme und Text verschlüsselt über Tailscale an <b>deinen eigenen Mac</b>. Er speichert beides nicht.</li><li>Bei einem Fehler schickt die App <b>automatisch einen technischen Bericht</b> an GitHub. Er ist öffentlich und enthält nie Einträge.</li><li>Was du über die Feedback-Blase meldest, geht mit technischen Protokollen in dein <b>privates</b> GitHub-Repo.</li>' : ''}
    <li>Die App schickt <b>keine Einträge ins Internet</b>. Eine Sicherheitsregel im Code erlaubt nur das einmalige Herunterladen der KI-Modelle (von Hugging Face und GitHub). Dabei wird nichts von dir gesendet.</li>
    <li>Spracherkennung, Zusammenfassung und Dialog laufen mit einer <b>lokalen KI</b> auf ${HOMESRV.HOME ? 'deinem Mac' : 'deinem Gerät'}. Der erkannte Text wird <b>nie gespeichert</b>, nur die Aufgaben und die Zusammenfassung daraus.</li>
    <li>Kalender-Erinnerungen sind Dateien, die du selbst in deinen Kalender übernimmst. Nur der Titel des Ziels landet dort.</li>
    <li>Passwort vergessen heißt Daten weg. Es gibt keine Hintertür. Mach ab und zu ein verschlüsseltes Backup.</li>
  </ul></section>
  ${S.entries.some(e => e.text) ? `<section class="sec"><h2>Alte Texte</h2><p>${S.entries.filter(e => e.text).length} ältere Einträge enthalten noch den gesprochenen Text. Neue Aufnahmen speichern keinen Text mehr.</p><button class="btn alt" data-a="purgetext">Alte Texte löschen</button></section>` : ''}
  <section class="sec"><h2>Diagnose</h2><p class="small muted">Hilft bei der Fehlersuche. Enthält keine Einträge, nur Technik und Fehlermeldungen.</p>
  <pre class="diag" id="diag">${esc(diagText())}</pre>
  <div class="row"><a class="btn hi" id="diagsend" href="${esc(reportUrl())}" target="_blank" rel="noopener noreferrer">Fehlerbericht an Claude senden</a><button class="btn alt" data-a="diagcopy">Kopieren</button></div>
  <p class="small muted">Öffnet GitHub mit dem fertigen Bericht, du tippst dort nur noch „Submit“. Der Bericht ist öffentlich sichtbar, enthält aber nur Technik und Fehlermeldungen.</p></section>
  <section class="sec"><h2>Abmelden</h2><p>Beim nächsten Öffnen brauchst du dann dein Passwort${'' }.</p><button class="btn alt" data-a="lock">Abmelden</button></section>
  <section class="sec"><h2>Alles löschen</h2><p>Löscht Tagebuch, Aufnahmen und Ziele unwiderruflich von diesem Gerät.</p>
  <button class="btn warn" data-a="wipe">${ui.sure === 'wipe' ? 'Wirklich alles löschen? Nochmal tippen' : 'Alles löschen'}</button></section>`;
}

// ---- Sperrbildschirm ----
let lockMode = 'unlock', lockErr = '', lockBusy = false, importBox = null;
function renderLock() {
  const t = lockMode;
  // Eingaben (auch Passwort, nur im Arbeitsspeicher) bleiben beim Neuzeichnen erhalten
  const typed = {}; for (const el of app.querySelectorAll('.lockcard input[id]')) if (el.type !== 'file' && el.type !== 'checkbox') typed[el.id] = el.value;
  const focus = document.activeElement?.id;
  app.innerHTML = `<div class="lock"><div class="lockcard">
  <h1>Bullet Journal</h1>
  ${t === 'create' ? `<p>Dein privates Tagebuch. Leg einen Benutzer an — mit dem Passwort wird alles auf diesem Gerät verschlüsselt.</p>
    <form data-f="create" method="post" action="#" autocomplete="on"><div><label for="un">Benutzername</label><input type="text" id="un" name="username" autocomplete="username" autocapitalize="none" spellcheck="false" required value="${esc(lockUser)}"></div>
    <div><label for="p1">Passwort (mind. 8 Zeichen)</label><input type="password" id="p1" name="password" autocomplete="new-password" required></div>
    <div><label for="p2">Passwort wiederholen</label><input type="password" id="p2" name="password2" autocomplete="new-password" required></div>
    ${rememberBox()}
    <p class="small muted">Es gibt keine Wiederherstellung. Lass das Passwort von deinem Handy speichern, wenn es fragt.</p>
    <button class="btn" ${lockBusy ? 'disabled' : ''}>${lockBusy ? 'Verschlüssele …' : 'Tagebuch anlegen'}</button></form>`
  : t === 'import' ? `<p>Backup gefunden. Gib das Passwort ein, mit dem es erstellt wurde.</p>
    <form data-f="import"><div><label for="pi">Passwort des Backups</label><input type="password" id="pi" autocomplete="current-password" required></div>
    <button class="btn" ${lockBusy ? 'disabled' : ''}>${lockBusy ? 'Entschlüssele …' : 'Backup einspielen'}</button><button type="button" class="ghost" data-a="lockback">Abbrechen</button></form>`
  : t === 'bio' ? `<p>Hallo${META?.user ? ' ' + esc(META.user) : ''}. Deine Einträge sind verschlüsselt.</p>
    <div class="row" style="margin-top:16px"><button class="btn hi" data-a="bio" ${lockBusy ? 'disabled' : ''} style="width:100%;min-height:56px;font-size:18px">${lockBusy ? 'Warte auf ' + BIO_NAME + ' …' : 'Mit ' + BIO_NAME + ' anmelden'}</button>
    <button class="ghost" data-a="pwlogin">Mit Passwort anmelden</button></div>`
  : `<p>Melde dich an. Deine Einträge sind verschlüsselt.</p>
    <form data-f="unlock" method="post" action="#" autocomplete="on"><div><label for="un">Benutzername</label><input type="text" id="un" name="username" autocomplete="username" autocapitalize="none" spellcheck="false" required value="${esc(lockUser || META?.user || '')}"></div>
    <div><label for="pu">Passwort</label><input type="password" id="pu" name="password" autocomplete="current-password" required></div>
    ${rememberBox()}
    <button class="btn" ${lockBusy ? 'disabled' : ''}>${lockBusy ? 'Melde an …' : 'Anmelden'}</button></form>`}
  ${lockErr ? `<div class="note err" role="alert">${esc(lockErr)}</div>` : ''}
  <p class="small muted" style="margin-top:16px">${t !== 'import' ? '<label class="ghost" style="display:inline-flex;align-items:center;font-weight:600;cursor:pointer">Backup einspielen<input type="file" id="impfile" accept=".json,application/json" class="sr"></label>' : ''}</p>
  </div></div>`;
  for (const id in typed) { const el = document.getElementById(id); if (el && typed[id]) el.value = typed[id]; }
  if (focus && document.getElementById(focus)) document.getElementById(focus).focus();
  else setTimeout(() => { const u = $('#un'); (u && !u.value ? u : $('#pu,#p1,#pi'))?.focus(); }, 30);
}
let lockUser = '', remember = true, pendingPw = '';
const rememberBox = () => `<label class="opt" style="margin:0"><input type="checkbox" id="remember" ${remember ? 'checked' : ''}><span><b>Auf diesem Gerät angemeldet bleiben</b><span class="muted small">Du musst dich nicht jedes Mal neu anmelden. Abmelden geht oben über das Schloss.</span></span></label>`;
// Passwort im Passwortmanager des Handys speichern (Chrome/Android: Google Passwortmanager; iPhone: Schlüsselbund über das Formular)
async function storeCred(user, pw) {
  try { if (window.PasswordCredential && navigator.credentials?.store) await navigator.credentials.store(new PasswordCredential({ id: user, password: pw, name: user })); } catch {}
}
async function keepSession(on) {
  try { if (on) await idb.set('kv', 'session', KEY); else await idb.del('kv', 'session'); } catch {}
}
// Feedback-Blase (Baustein aus DEV-box): nur auf dem Heimserver, dort hört der Mac zu
const feedback = HOMESRV.HOME ? AppFeedback({ app: 'journal', logs: diagText, person: () => META?.user, view: () => ui.tab, bottom: 92 }) : null;
async function enter() {
  feedback?.show(true);
  ui.reportShownNow = false;
  lockErr = ''; lockBusy = false;
  try { navigator.storage?.persist?.(); } catch {}
  idb.get('kv', 'bio').then(b => { ui.bio = !!b; return bioAvailable(); }).then(v => { ui.bioAv = v; if (ui.tab === 'set') renderSoft(); }).catch(() => {});
  AI.gpuInfo().then(() => ui.tab === 'set' && renderSoft());
  render();
  if (leftApp && (sttCrashed || procCrashed || crashed)) { trail('Start nach Schließen während der Verarbeitung'); logErr('Unterbrochen', 'App wurde während der Verarbeitung geschlossen'); }
  if (sttCrashed && S.set.stt === sttCrashed && !leftApp) {
    const down = { small: 'base', base: 'tiny' }[sttCrashed];
    if (down) { S.set.stt = down; save(); toast('Die App ist beim Erkennen abgestürzt. Ich nehme jetzt die kleinere Spracherkennung.'); }
    logErr('Absturz', 'beim Laden der Spracherkennung ' + sttCrashed);
  }
  if (procCrashed) {
    const e = entryById(procCrashed);
    if (e && !e.ruled && !e.tmp) { mut(() => { const c = entryById(procCrashed); if (c) c.err = leftApp ? 'Die Auswertung wurde unterbrochen, weil die App geschlossen wurde. Lass die App beim Auswerten offen.' : 'Die Auswertung wurde unterbrochen (vermutlich zu wenig Arbeitsspeicher).'; }); }
    if (!leftApp) logErr('Absturz', 'während der Auswertung einer Aufnahme');
  }
  // Aufnahmen, die nie ausgewertet wurden (z. B. nach Absturz in einer älteren Version), wieder anbieten
  const open = S.entries.filter(e => e.audio && !e.ruled && !e.err && !e.tmp && !e.points?.length);
  if (open.length) mut(() => { for (const x of open) { const c = entryById(x.id); if (c) c.err = 'Diese Aufnahme wurde noch nicht ausgewertet.'; } });
  setTimeout(retryMac, 800);
  if (S.entries.some(e => e.tmp && !e.mac)) setTimeout(() => resumePending().catch(err => logErr('Fortsetzen', err)), 600);
  if (crashed && S.set.model === crashed && !leftApp) {
    const down = { big: 'std', std: 'light' }[crashed];
    if (down) { S.set.model = down; save(); toast(`Das KI-Modell war zu groß für dein Handy. Ich nehme jetzt „${AI.MODELS[down].label}“.`); }
    else { S.set.autoSum = false; save(); toast('Dein Handy schafft das Sprachmodell nicht. Die Spracherkennung läuft weiter.'); }
  }
  if (safeMode) toast('Die App ist mehrmals neu gestartet. Die KI startet erst, wenn du sie brauchst.');
  if (location.hostname === 'localhost') window.__t = { get S() { return S; }, ui, render, mut, undo, ai: AI, retryMac, logErr };
}
async function doBio() {
  lockBusy = true; lockErr = ''; renderLock();
  try { await bioUnlock(); return enter(); }
  catch (e) { KEY = null; S = null; lockBusy = false; lockErr = e?.name === 'NotAllowedError' ? '' : (e.message || 'Anmeldung fehlgeschlagen.'); renderLock(); }
}
function lock() {
  sprichStop();
  feedback?.show(false);
  stopRec(); mitLaeuft.forEach(m => m.verwirf()); if (player) { player.a.pause(); player = null; }
  try { speechSynthesis.cancel(); } catch {}
  KEY = null; S = null; undo.length = 0; ui.talk = ui.edit = null; ui.busy = {}; ui.live = {}; ui.tab = 'heute'; ui.d = 0;
  idb.get('kv', 'bio').then(b => {
    if (!b || b.mode !== 'gate') keepSession(false);
    lockMode = b ? 'bio' : 'unlock'; renderLock();
  }).catch(() => { lockMode = 'unlock'; renderLock(); });
}

// ---------------- Backup ----------------
async function backup(withAudio) {
  await flushSave();
  const box = await idb.get('kv', 'state');
  const out = { format: 'bullet-journal-backup', v: 1, user: META.user || '', created: new Date().toISOString(), salt: b64(META.salt), iter: META.iter, check: { iv: b64(META.check.iv), ct: b64(META.check.ct) }, state: { iv: b64(box.iv), ct: b64(box.ct) }, audio: [] };
  if (withAudio) for (const k of await idb.keys('audio')) { const a = await idb.get('audio', k); out.audio.push({ id: k, iv: b64(a.iv), ct: b64(a.ct), mime: a.mime }); }
  download(`bullet-journal-backup-${ymd(today())}.json`, JSON.stringify(out), 'application/json');
  toast('Backup erstellt. Bewahre die Datei sicher auf.');
}
async function importBackup(pw) {
  const b = importBox;
  const salt = ub64(b.salt), key = await derive(pw, salt, b.iter || ITER);
  const check = { iv: ub64(b.check.iv), ct: ub64(b.check.ct) };
  await unseal(check, key); // wirft bei falschem Passwort
  const st = { iv: ub64(b.state.iv), ct: ub64(b.state.ct) };
  const data = await unsealJSON(st, key);
  await idb.clear('audio');
  for (const a of b.audio || []) await idb.set('audio', a.id, { iv: ub64(a.iv), ct: ub64(a.ct), mime: a.mime });
  META = { salt, iter: b.iter || ITER, check, user: b.user || META?.user || lockUser || '' };
  await idb.set('kv', 'meta', META); await idb.set('kv', 'state', st);
  KEY = key; S = norm(data); importBox = null;
}

// ---------------- Ereignisse ----------------
document.addEventListener('click', async ev => {
  const b = ev.target.closest('[data-a]'); if (!b || b.tagName === 'SELECT') return;
  const a = b.dataset.a, D = b.dataset;
  if (a === 'pwlogin') { lockMode = 'unlock'; lockErr = ''; return renderLock(); }
  if (a === 'bio' && !KEY) { doBio(); return; }
  if (a === 'lockback') { lockMode = META ? 'unlock' : 'create'; lockErr = ''; importBox = null; return renderLock(); }
  if (!KEY) return;
  if (b.type === 'checkbox' || b.type === 'radio') return; // handled on change
  if (a !== 'wipe') ui.sure = null;
  const E = id => S.entries.find(x => x.id === id), G = id => S.goals.find(x => x.id === id);
  switch (a) {
    case 'tab': if (['ziele', 'tracker', 'chall'].includes(D.t)) { ui.ps = D.t; D.t = 'plan'; } ui.tab = D.t; ui.edit = null; window.scrollTo(0, 0); render(); if (D.t === 'set') AI.gpuInfo().then(render); break;
    case 'lock': lock(); break;
    case 'undo': if (undo.length) { S = JSON.parse(undo.pop()); save(); render(); toast('Rückgängig gemacht'); } break;
    case 'day': ui.d = D.v === '0' ? 0 : Math.min(0, ui.d + +D.v); render(); break;
    case 'rec': micTap('entry'); break;
    case 'trec': micTap('talk:' + D.id); break;
    case 'chk': mut(() => { const m = S.checks[D.r] || (S.checks[D.r] = {}); if (m[D.d]) delete m[D.d]; else m[D.d] = 1; }); break;
    case 'cchk': mut(() => { const c = S.challenges.find(x => x.id === D.c); if (c) { if (c.done[D.d]) delete c.done[D.d]; else c.done[D.d] = 1; } }); break;
    case 'lt': ui.lt = D.v; render(); $('#logtxt')?.focus(); break;
    case 'ltog': mut(() => { const it = S.log[D.d]?.items.find(x => x.id === D.i); if (it && it.t !== 'note') it.done = it.done ? false : true; }); break;
    case 'ldel': mut(() => { const L = S.log[D.d]; if (L) L.items = L.items.filter(x => x.id !== D.i); }); break;
    case 'lmig': mut(() => { const L = S.log[D.d], it = L?.items.find(x => x.id === D.i); if (!it) return; it.done = 'mig'; const nk = ymd(addD(pd(D.d), 1)); const N = S.log[nk] || (S.log[nk] = { items: [], mood: 0 }); N.items.push({ id: uid(), t: 'task', text: it.text, done: false }); }); toast('Auf morgen verschoben'); break;
    case 'mood': mut(() => { const k = ymd(addD(today(), ui.d)); const L = S.log[k] || (S.log[k] = { items: [], mood: 0 }); L.mood = L.mood === +D.v ? 0 : +D.v; }); break;
    case 'play': play(D.id); break;
    case 'stt': if (!S.set.ai) toast('Schalte die lokale KI in den Einstellungen ein.'); else runSTT(D.id, null, {}); break;
    case 'sum': runSum(D.id); break;
    case 'sprich': sprichTap(D.id); break;
    case 'sprichx': sprichStop(); render(); break;
    case 'talk': sprichStop(); if (ui.talk === D.id) { ui.talk = null; delete memChat[D.id]; if (!ui.busy[D.id]) { clearTmp(D.id); pipe(D.id, { done: true }); } render(); } else { ui.talk = D.id; render(); const e = E(D.id); if (e && !chatOf(e).length) talkStep(D.id); } break;
    case 'ins': runInsight(D.id); break;
    case 'speak': { const e = E(D.id); if (e?.sum) speak('Zusammenfassung. ' + e.sum); break; }
    case 'edel': if (ui.sprich?.id === D.id) sprichStop(); mut(() => { S.entries = S.entries.filter(x => x.id !== D.id); }); delete memChat[D.id]; idb.del('audio', D.id).catch(() => {}); toast('Eintrag gelöscht — Aufgaben bleiben'); break;
    case 't2g': { const e = E(D.id), t = e?.[D.k || 'tasks']?.[+D.i]; if (t) { mut(() => S.goals.push({ id: uid(), scope: 'w', period: curPeriod('w', 0), text: t, status: 'open' })); toast('Als Wochenziel gespeichert'); } break; }
    case 't2l': { const e = E(D.id), t = e?.[D.k || 'tasks']?.[+D.i]; if (t) { mut(() => { const k = ymd(today()); const L = S.log[k] || (S.log[k] = { items: [], mood: 0 }); L.items.push({ id: uid(), t: 'task', text: t, done: false }); }); toast('Im Daily Log von heute'); } break; }
    case 'tcal': ui.tcal = ui.tcal === D.c ? null : D.c; render(); break;
    case 'tcalx': ui.tcal = null; render(); break;
    case 'ps': ui.ps = D.v; render(); break;
    case 'reload': location.reload(); break;
    case 'dict': ui.dict = D.id; render(); $('#dict-txt')?.focus(); break;
    case 'dictx': ui.dict = null; render(); break;
    case 'reportno': reportDone(); render(); break;
    case 'reportyes': reportDone(); setTimeout(render, 300); break;
    case 'tdone': mut(() => { const t = S.todos.find(x => x.id === D.id); if (t) { t.done = !t.done; if (t.done) { S.todos = S.todos.filter(x => x !== t); S.todos.push(t); } } }); break;
    case 'tdel': mut(() => { S.todos = S.todos.filter(x => x.id !== D.id); }); toast('Gestrichen — Rückgängig oben möglich'); break;
    case 'tup': case 'tdn': mut(() => {
      const open = S.todos.filter(x => !x.done), i = open.findIndex(x => x.id === D.id), j = a === 'tup' ? i - 1 : i + 1;
      if (i < 0 || j < 0 || j >= open.length) return; [open[i], open[j]] = [open[j], open[i]];
      S.todos = [...open, ...S.todos.filter(x => x.done)]; }); break;
    case 'tcal2': ui.tcal = D.id; render(); break;
    case 'tcalno': mut(() => { const t = S.todos.find(x => x.id === D.id); if (t) t.cal = 'no'; }); break;
    case 'n2t': { const e = E(D.id), t = e?.next?.[+D.i]; if (t) { mut(() => S.todos.push(mkTodo(t, e.ts, e.id))); toast('Zu deinen Aufgaben hinzugefügt'); } break; }
    case 'setupgo': S.set.onboarded = true; S.set.ai = true; save(); ui.tab = 'heute'; ui.firstDl = true; render(); prepareAI(); break;
    case 'setupskip': S.set.onboarded = true; save(); ui.tab = 'heute'; render(); break;
    case 'setupbio': try { await bioEnable(pendingPw); ui.bio = true; pendingPw = ''; render(); toast(BIO_NAME + ' ist eingerichtet'); } catch (e) { toast(e?.name === 'NotAllowedError' ? 'Abgebrochen.' : 'Ging nicht: ' + (e.message || e.name)); } break;
    case 'gotoGoals': ui.tab = 'plan'; ui.ps = 'ziele'; ui.gs = D.s; ui.go = +(D.o || 0); window.scrollTo(0, 0); render(); break;
    case 'gs': ui.gs = D.v; ui.go = 0; render(); break;
    case 'go': ui.go = D.v === '0' ? 0 : ui.go + +D.v; render(); break;
    case 'gtog': mut(() => { const g = G(D.id); if (g) g.status = g.status === 'done' ? 'open' : g.status === 'open' ? 'done' : g.status; }); break;
    case 'gdrop': mut(() => { const g = G(D.id); if (g) g.status = g.status === 'drop' ? 'open' : 'drop'; }); break;
    case 'gdel': mut(() => { S.goals = S.goals.filter(x => x.id !== D.id); }); break;
    case 'gmig': mut(() => { const g = G(D.id); if (!g) return; g.status = 'mig'; S.goals.push({ id: uid(), scope: g.scope, period: shiftP(g.scope, g.period, 1), text: g.text, status: 'open' }); }); toast('Verschoben'); break;
    case 'gmigall': mut(() => { const tgt = shiftP(D.s, D.p, 1); for (const g of S.goals.filter(x => x.scope === D.s && x.period === D.p && x.status === 'open')) { g.status = 'mig'; S.goals.push({ id: uid(), scope: g.scope, period: tgt, text: g.text, status: 'open' }); } }); toast('Offene Ziele übernommen'); break;
    case 'gcal': ui.cal = ui.cal === D.id ? null : D.id; render(); break;
    case 'ts': ui.ts = D.v; ui.to = 0; render(); break;
    case 'to': ui.to = Math.min(0, ui.to + +D.v); render(); break;
    case 'ymon': ui.ts = 'm'; ui.to = (+D.y - today().getFullYear()) * 12 + (+D.m - today().getMonth()); render(); break;
    case 'rted': ui.rtedit = D.id; render(); $('#rte-n')?.focus(); break;
    case 'rtx': ui.rtedit = null; render(); break;
    case 'rdel': mut(() => { S.routines = S.routines.filter(x => x.id !== D.id); delete S.checks[D.id]; ui.rtedit = null; }); toast('Routine gelöscht — Rückgängig oben möglich'); break;
    case 'rtq': mut(() => S.routines.push({ id: uid(), name: D.v, target: 7 })); break;
    case 'rcal': { const r = S.routines.find(x => x.id === D.id); if (!r) break; const tm = $('#rte-h')?.value || r.time || '08:00'; const [h, m] = tm.split(':').map(Number); const st = today(); st.setHours(h, m);
      download(`Routine ${fileSafe(r.name)}.ics`, ics({ title: r.name, desc: 'Routine aus deinem Bullet Journal', start: st, mins: 15, rrule: r.target === 7 ? 'FREQ=DAILY' : `FREQ=WEEKLY;BYDAY=${BYDAY[r.target]}` }), 'text/calendar'); toast('Termin-Datei geladen — öffne sie, um sie in deinen Kalender zu übernehmen.'); break; }
    case 'cdel': mut(() => { S.challenges = S.challenges.filter(x => x.id !== D.id); }); toast('Challenge gelöscht — Rückgängig oben möglich'); break;
    case 'ccal': { const c = S.challenges.find(x => x.id === D.id); if (!c) break; const st = pd(c.start); st.setHours(8, 0);
      download(`Challenge ${fileSafe(c.name)}.ics`, ics({ title: c.name, desc: `Challenge: ${c.days} Tage`, start: st, mins: 15, rrule: `FREQ=DAILY;COUNT=${c.days}` }), 'text/calendar'); toast('Termin-Datei geladen.'); break; }
    case 'aiload': S.set.ai = true; save(); render(); prepareAI(); break;
    case 'biooff': await idb.del('kv', 'bio'); if (remember) await keepSession(true); ui.bio = false; render(); toast(BIO_NAME + ' ausgeschaltet'); break;
    case 'purgetext': mut(() => { for (const e of S.entries) delete e.text; }); toast('Alte Texte gelöscht'); break;
    case 'diagcopy': try { await navigator.clipboard.writeText(diagText()); toast('Diagnose kopiert'); } catch { toast('Kopieren ging nicht. Markiere den Text und kopiere ihn.'); } break;
    case 'aitoggle': S.set.ai = !S.set.ai; save(); render(); toast(S.set.ai ? 'KI eingeschaltet' : 'KI ausgeschaltet'); break;
    case 'aidel': await AI.deleteModels(); S.set.ai = false; save(); render(); toast('Modelle gelöscht'); break;
    case 'bak': backup(D.v === '1'); break;
    case 'wipe': if (ui.sure !== 'wipe') { ui.sure = 'wipe'; render(); break; }
      await idb.clear('kv'); await idb.clear('audio'); META = null; KEY = null; S = null; lockMode = 'create'; renderLock(); break;
  }
});
document.addEventListener('change', ev => {
  const t = ev.target;
  if (t.id === 'impfile' && t.files?.[0]) {
    t.files[0].text().then(txt => { const b = JSON.parse(txt); if (b.format !== 'bullet-journal-backup') throw 0; importBox = b; lockMode = 'import'; lockErr = META ? 'Achtung: Das Einspielen ersetzt das Tagebuch auf diesem Gerät.' : ''; renderLock(); })
      .catch(() => { lockErr = 'Diese Datei ist kein gültiges Backup.'; renderLock(); });
    return;
  }
  if (!KEY) return;
  const a = t.dataset.a;
  if (a === 'setmodel') { S.set.model = t.value; S.set.modelChosen = true; save(); render(); }
  else if (a === 'setstt') { S.set.stt = t.value; save(); render(); }
  else if (a === 'setauto') { S.set[t.dataset.k] = t.checked; save(); }
  else if (a === 'voice') { S.set.voice = t.value; save(); }
});
document.addEventListener('input', ev => {
  if (!KEY) return;
  const t = ev.target;
  if (t.id === 'draft') { S.draft = t.value; save(); }
  else if (t.id === 'q') { ui.q = t.value; const l = $('#elist'); if (l) l.innerHTML = entryList(); }
});
document.addEventListener('submit', async ev => {
  const f = ev.target.closest('form[data-f]'); if (!f) return;
  ev.preventDefault();
  const vals = {}; for (const el of f.elements) if (el.id) vals[el.id] = el.type === 'checkbox' ? el.checked : el.value;
  const val = id => vals[id] ?? '', v = id => String(vals[id] ?? '').trim();
  f.reset(); for (const el of f.elements) if (el.id) keep.delete(el.id);
  const k = f.dataset.f;
  if (k === 'create') {
    const user = v('un'), p1 = val('p1'), p2 = val('p2'); lockUser = user; remember = (vals.remember ?? true);
    if (!user) { lockErr = 'Bitte einen Benutzernamen eingeben.'; return renderLock(); }
    if (p1.length < 8) { lockErr = 'Mindestens 8 Zeichen.'; return renderLock(); }
    if (p1 !== p2) { lockErr = 'Die Passwörter stimmen nicht überein.'; return renderLock(); }
    lockBusy = true; lockErr = ''; renderLock();
    const salt = crypto.getRandomValues(new Uint8Array(16));
    KEY = await derive(p1, salt, ITER);
    META = { salt, iter: ITER, check: await seal(enc.encode('bujo-ok')), user };
    await idb.set('kv', 'meta', META);
    S = blank(); if (/iPhone|iPad|iPod/.test(navigator.userAgent)) S.set.model = 'light';
    await idb.set('kv', 'state', await sealJSON(S));
    await keepSession(remember); storeCred(user, p1); pendingPw = p1;
    return enter();
  }
  if (k === 'unlock') {
    const user = v('un'), pw = val('pu'); lockUser = user; remember = (vals.remember ?? true);
    if (META.user && user.toLowerCase() !== META.user.toLowerCase()) { lockErr = 'Benutzername oder Passwort stimmt nicht.'; return renderLock(); }
    lockBusy = true; lockErr = ''; renderLock();
    try {
      const key = await derive(pw, META.salt, META.iter || ITER);
      await unseal(META.check, key);
      KEY = key;
      const st = await idb.get('kv', 'state');
      S = norm(st ? await unsealJSON(st) : null);
      if (!META.user) { META.user = user; await idb.set('kv', 'meta', META); }
      const bb = await idb.get('kv', 'bio').catch(() => null);
      await keepSession(remember || bb?.mode === 'gate'); storeCred(user, pw);
      return enter();
    } catch { KEY = null; lockBusy = false; lockErr = 'Benutzername oder Passwort stimmt nicht.'; return renderLock(); }
  }
  if (k === 'import') {
    const pw = val('pi'); lockBusy = true; renderLock();
    try { await importBackup(pw); await idb.del('kv', 'bio'); await keepSession(true); toast('Backup eingespielt'); return enter(); }
    catch { lockBusy = false; lockErr = 'Falsches Passwort oder beschädigtes Backup.'; return renderLock(); }
  }
  if (!KEY) return;
  if (k === 'entry') {
    const t = v('draft'); if (!t) return;
    const e = { id: uid(), date: ymd(addD(today(), ui.d)), ts: Date.now(), audio: false };
    e.tmp = t;
    mut(() => { S.entries.push(e); S.draft = ''; });
    processText(e.id);
  } else if (k === 'log') {
    const t = v('logtxt'); if (!t) return;
    mut(() => { const key = ymd(addD(today(), ui.d)); const L = S.log[key] || (S.log[key] = { items: [], mood: 0 }); L.items.push({ id: uid(), t: ui.lt, text: t, done: false }); });
    $('#logtxt')?.focus();
  } else if (k === 'talk') {
    const e = S.entries.find(x => x.id === f.dataset.id); const t = v('talkin'); if (!e || !t || ui.busy[e.id]) return;
    chatOf(e).push({ role: 'user', content: t }); renderSoft();
    talkStep(e.id);
  } else if (k === 'goal') {
    const t = v('g-' + f.dataset.s); if (!t) return;
    mut(() => S.goals.push({ id: uid(), scope: f.dataset.s, period: f.dataset.p, text: t, status: 'open' }));
    $('#g-' + f.dataset.s)?.focus();
  } else if (k === 'gcal') {
    const g = S.goals.find(x => x.id === f.dataset.id); if (!g) return;
    const d = v('gc-d'), tm = v('gc-t') || '18:00'; if (!d) return;
    const st = pd(d); const [h, m] = tm.split(':').map(Number); st.setHours(h, m);
    download(`Ziel ${fileSafe(g.text)}.ics`, ics({ title: `Ziel-Check: ${g.text}`, desc: `${SNAME[g.scope].slice(0, -1)} (${pLabel(g.scope, g.period)}) aus deinem Bullet Journal. Erreicht?`, start: st, mins: 15, alarm: 0 }), 'text/calendar');
    ui.cal = null; render(); toast('Termin-Datei geladen — öffne sie, um sie in deinen Kalender zu übernehmen.');
  } else if (k === 'rt') {
    const n = v('rt-n'); if (!n) return;
    mut(() => S.routines.push({ id: uid(), name: n, target: +val('rt-t') }));
  } else if (k === 'rte') {
    const r = S.routines.find(x => x.id === f.dataset.id); const n = v('rte-n'); if (!r || !n) return;
    mut(() => { r.name = n; r.target = +val('rte-t'); r.time = v('rte-h'); ui.rtedit = null; });
  } else if (k === 'ch') {
    const n = v('ch-n'); if (!n) return;
    mut(() => S.challenges.push({ id: uid(), name: n, days: +val('ch-d'), start: v('ch-s') || ymd(today()), why: v('ch-w'), done: {} }));
  } else if (k === 'tcal') {
    const d = v('tc-d'), tm = v('tc-t') || '09:00', title = v('tc-n'); if (!d || !title) return;
    const st = pd(d); const [h, mi] = tm.split(':').map(Number); st.setHours(h, mi);
    download(`${fileSafe(title)}.ics`, ics({ title, desc: 'Aus deinem Bullet Journal', start: st, mins: 30, alarm: +val('tc-a') }), 'text/calendar');
    ui.tcal = null; render(); toast('Öffne die Termin-Datei, dann übernimmt dein Kalender den Termin.');
  } else if (k === 'dict') {
    const id = f.dataset.id, t = v('dict-txt'); if (!t || !entryById(id)) return;
    ui.dict = null; trail('Diktat über Tastatur übernommen');
    quiet(() => { const c = entryById(id); if (c) { c.tmp = t; delete c.err; delete c.ruled; } });
    pipe(id, { stt: 'ok', todo: '', ai: '' });
    processText(id);
  } else if (k === 'todo') {
    const t = v('todo-n'); if (!t) return;
    mut(() => S.todos.push(mkTodo(t)));
    $('#todo-n')?.focus();
  } else if (k === 'tcal2') {
    const t = S.todos.find(x => x.id === f.dataset.id); const d = v('tc2-d'), tm = v('tc2-t') || '09:00', title = v('tc2-n'); if (!t || !d || !title) return;
    const st = pd(d); const [h, mi] = tm.split(':').map(Number); st.setHours(h, mi);
    download(`${fileSafe(title)}.ics`, ics({ title, desc: 'Aus deinem Bullet Journal', start: st, mins: 30, alarm: +val('tc2-a') }), 'text/calendar');
    ui.tcal = null; mut(() => { t.cal = 'yes'; t.text = title; t.at = st.getTime(); t.hasTime = true; });
    toast('Öffne die Termin-Datei, dann übernimmt dein Kalender den Termin.');
  } else if (k === 'bioon') {
    const pw = val('bio-pw'); if (!pw) return;
    try { await bioEnable(pw); ui.bio = true; render(); toast(BIO_NAME + ' ist eingerichtet'); }
    catch (e) { toast(e?.name === 'OperationError' ? 'Passwort stimmt nicht.' : e?.name === 'NotAllowedError' ? 'Abgebrochen.' : 'Einrichten fehlgeschlagen: ' + (e.message || e.name)); }
  } else if (k === 'pw') {
    const o = val('pw-old'), n = val('pw-new');
    if (n.length < 8) return toast('Neues Passwort: mindestens 8 Zeichen.');
    try { const kOld = await derive(o, META.salt, META.iter || ITER); await unseal(META.check, kOld); } catch { return toast('Aktuelles Passwort stimmt nicht.'); }
    setStatus('Verschlüssele neu …');
    const salt = crypto.getRandomValues(new Uint8Array(16)), nk = await derive(n, salt, ITER);
    const re = [];
    for (const id of await idb.keys('audio')) { const b = await idb.get('audio', id); const r = await seal(await unseal(b), nk); r.mime = b.mime; re.push([id, r]); }
    const newMeta = { salt, iter: ITER, check: await seal(enc.encode('bujo-ok'), nk) };
    const st = await sealJSON(S, nk);
    for (const [id, r] of re) await idb.set('audio', id, r);
    await idb.set('kv', 'state', st); await idb.set('kv', 'meta', newMeta);
    newMeta.user = META.user; await idb.set('kv', 'meta', newMeta); await idb.del('kv', 'bio'); ui.bio = false;
    META = newMeta; KEY = nk; if (await idb.get('kv', 'session')) await keepSession(true);
    storeCred(META.user || '', n); render(); toast('Passwort geändert');
  }
});

function diagText() {
  const a = AI.st, g = a.gpu;
  return [`Version: ${VERSION} · Cache ${navigator.serviceWorker?.controller ? 'aktiv' : 'aus'}`,
    `Browser: ${navigator.userAgent.replace(/\s*\(KHTML[^)]*\)/, '').slice(0, 160)}`,
    `Arbeitsspeicher: ${navigator.deviceMemory ? navigator.deviceMemory + ' GB' : 'unbekannt'} · WebGPU: ${g ? (g.ok ? 'ja' + (g.f16 ? ' (f16)' : '') : 'nein') : 'nicht geprüft'}`,
    `KI: ${S.set.ai ? 'an' : 'aus'}${HOMESRV.HOME ? ' (Mac)' : ''} · Modell ${S.set.model} · Spracherkennung ${S.set.stt}`,
    `Status: Spracherkennung ${a.stt}${a.stt === 'loading' ? ' ' + Math.round(a.sttP * 100) + '%' : ''} · Sprachmodell ${a.llm}${a.llm === 'loading' ? ' ' + Math.round(a.llmP * 100) + '%' : ''}`,
    `Einträge ${S.entries.length} · Aufgaben ${S.todos.length}`,
    'Letzte Fehler:', ...(diag.length ? diag.slice(-8) : ['keine']),
    'Letzte Schritte:', ...(trailLog.length ? trailLog.slice(-12) : ['keine'])].join('\n');
}
function aiStatus() {
  const a = AI.st, pct = x => Math.round((x || 0) * 100), L = { off: 'startet bei Bedarf', loading: 'lädt …', ready: 'bereit ✓', error: 'Fehler' };
  return `<p>Spracherkennung: <b>${L[a.stt]}</b></p>
  ${a.stt === 'loading' ? `<div class="prog"><i style="width:${pct(a.sttP)}%"></i></div><p class="small muted">${pct(a.sttP)} %</p>` : ''}
  <p>Sprachmodell: <b>${L[a.llm]}</b></p>
  ${a.llm === 'loading' ? `<div class="prog"><i style="width:${pct(a.llmP)}%"></i></div><p class="small muted">${esc(a.llmText)}</p>` : ''}
  ${a.err ? `<div class="note err">${esc(a.err)}</div>` : ''}`;
}
function aiHome() {
  const a = AI.st, pct = x => Math.round((x || 0) * 100);
  if (a.stt === 'loading' && a.sttP < 1) return `<div class="aibar"><span>Spracherkennung wird vorbereitet … ${pct(a.sttP)} %</span><div class="prog"><i style="width:${pct(a.sttP)}%"></i></div></div>`;
  if (a.llm === 'loading') return `<div class="aibar"><span>${ui.firstDl ? 'KI wird einmalig heruntergeladen' : 'KI startet'} … ${pct(a.llmP)} %</span><div class="prog"><i style="width:${pct(a.llmP)}%"></i></div></div>`;
  if (a.llm === 'error' && a.err) return `<p class="note err">KI: ${esc(a.err)}</p>`;
  return '';
}
function aiMini() {
  const a = AI.st;
  if (a.stt === 'loading') return `Spracherkennung lädt ${Math.round(a.sttP * 100)} %`;
  if (a.llm === 'loading') return `KI lädt ${Math.round(a.llmP * 100)} %`;
  if (a.llm === 'error' || a.stt === 'error') return 'KI: Fehler, siehe Einstellungen';
  return '';
}
let lastAi = '', lastErr = '';
AI.on(() => {
  if (!KEY) return;
  const st = $('#st'); if (st) st.textContent = aiMini();
  const box = $('#ai-status'); if (box) box.innerHTML = aiStatus();
  if (AI.st.err && AI.st.err !== lastErr) { lastErr = AI.st.err; logErr('KI laden', AI.st.err); }
  const dg = $('#diag'); if (dg) dg.textContent = diagText();
  const hb = $('#ai-home'); if (hb) hb.innerHTML = aiHome();
  const sig = AI.st.llm + AI.st.stt; if (sig !== lastAi) { lastAi = sig; if (ui.tab === 'set' && !box) renderSoft(); }
});

// Automatisch sperren, wenn die App länger im Hintergrund war
let hiddenAt = 0;
document.addEventListener('visibilitychange', () => {
  if (document.hidden && gespraech) gespraech.stop('Pause. Tippe, wenn es weitergehen soll.'); // Mikrofon nie im Hintergrund
  if (document.hidden) { hiddenAt = Date.now(); noteLeave(); flushSave(); if (rec) stopRec(); }
  else {
    setTimeout(retryMac, 500);
    mark('bujo.left', null); // zurück in der App: ein späterer Abbruch wäre wieder ein Absturz
    if (KEY && hiddenAt && Date.now() - hiddenAt > 5 * 60e3) idb.get('kv', 'bio').then(b => { if (b || !remember) lock(); }).catch(() => {});
  }
});

// ---------------- Start ----------------
(async () => {
  if ('serviceWorker' in navigator && window.isSecureContext && !localStorage.getItem('bujo.noSW')) { navigator.serviceWorker.register('sw.js').catch(() => {}); const had = !!navigator.serviceWorker.controller; navigator.serviceWorker.addEventListener('controllerchange', () => { if (had) ui.update = true; const st = $('#st'); if (st && had) st.innerHTML = '<button class="ghost" data-a="reload">Neue Version: tippen</button>'; }); }
  try { META = await idb.get('kv', 'meta'); } catch (e) { app.innerHTML = '<p class="boot">Dieser Browser erlaubt keinen lokalen Speicher (privates Fenster?).</p>'; return; }
  lockMode = META ? 'unlock' : 'create';
  if (META) {
    const b = await idb.get('kv', 'bio').catch(() => null);
    if (b) { lockMode = 'bio'; renderLock(); doBio(); return; }
    try {
      const k = await idb.get('kv', 'session');
      if (k) { await unseal(META.check, k); KEY = k; const st = await idb.get('kv', 'state'); S = norm(st ? await unsealJSON(st) : null); remember = true; return enter(); }
    } catch { KEY = null; S = null; }
  }
  renderLock();
})();
