// Baustein „gespraech“: freihändiges Gespräch im Browser. Zuhören → Pause erkennen → Antwort vorlesen → wieder zuhören.
// Antippen unterbricht das Vorlesen oder schickt das Gesagte sofort ab. Töne gehen nur an den eigenen Mac und werden nie gespeichert.
// Braucht mic.js im selben Ordner. Erster Aufruf von tippe() muss aus einem Tippen kommen (iPhone).

/** Pausen-Erkennung: bekommt alle rund 50 ms die Lautstärke, meldet 'start', 'end' oder 'idle' */
export function createEar({ silence = 1600, minSpeech = 250, patience = 45000, floor: least = 0.012, over = 3 } = {}) {
  let floor = 0.006, speech = 0, quiet = 0, idle = 0, on = false;
  return { push(level, ms) {
    const loud = level > Math.max(least, floor * over);
    if (!loud) floor = floor * 0.95 + Math.min(level, 0.03) * 0.05;
    if (!on) { speech = loud ? speech + ms : Math.max(0, speech - ms / 2); idle += ms; if (speech >= minSpeech) { on = true; quiet = 0; return 'start'; } return idle >= patience ? 'idle' : null; }
    quiet = loud ? 0 : quiet + ms; return quiet >= silence ? 'end' : null;
  } };
}
/** Fertige Sätze vom Anfang abtrennen → [[Sätze], Rest]. Abkürzungen und Ordnungszahlen beenden keinen Satz */
export function saetze(text) {
  const out = []; let m;
  while ((m = /^([\s\S]{12,}?[.!?…:]["“»)]*)\s+(?=\S)/.exec(text)) && !/(?:\b(?:z|d|u|S|Nr|Dr|bzw|ca|vgl|Abs|Bd|B)|\d)\.$/.test(m[1])) { out.push(m[1].trim()); text = text.slice(m[0].length); }
  return [out, text];
}
/** Zeichen, die eine Stimme sonst mitliest */
export const sprechbar = t => String(t).replace(/^\s*(?:[-•*]|\d+[.)])\s+/gm, '').replace(/[*_#`>|]/g, '').replace(/\s+/g, ' ').trim();
/** Auf 16 kHz, 16 Bit umrechnen (Mittelwert, damit nichts verzerrt) */
export function to16k(parts, rate) {
  const len = parts.reduce((s, p) => s + p.length, 0), all = new Float32Array(len); let o = 0; for (const p of parts) { all.set(p, o); o += p.length; }
  const step = rate / 16000, out = new Int16Array(Math.floor(len / step));
  for (let i = 0; i < out.length; i++) { const a = Math.floor(i * step), b = Math.max(a + 1, Math.min(len, Math.floor((i + 1) * step))); let s = 0; for (let j = a; j < b; j++) s += all[j]; out[i] = Math.max(-1, Math.min(1, s / (b - a))) * 32767; }
  return out;
}

/** hoere(Int16Array) → Text · stimme(Text) → Ton als ArrayBuffer · antworte(Text oder '' beim Start, sag) → false beendet das Gespräch
 *  onState({ state, error }): off, starting, listening, hearing, thinking, speaking · onLevel(0…1) */
export function createGespraech({ hoere, stimme, antworte, onState, onLevel = () => {}, logErr = () => {}, micUrl = 'mic.js', silence = 1600 }) {
  let ctx = null, stream = null, node = null, lock = null, state = 'off', ear = null, vor = [], rec = null, spielt = null, run = 0, gen = 0, kette = Promise.resolve(), stumm = false;
  const set = (s, error = '') => { state = s; onState({ state, error }); };
  const session = t => { try { if (navigator.audioSession) navigator.audioSession.type = t; } catch { /* nur iOS */ } };
  function ton(f, d = 0.09) { const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime; o.frequency.value = f; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.12, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(g).connect(ctx.destination); o.start(); o.stop(t + d); }
  /** Vorlesen; der nächste Satz wird schon geholt, während der vorige läuft */
  function sag(text) {
    text = sprechbar(text); if (!text || stumm || !ctx) return Promise.resolve(); const g = gen, c = ctx;
    const laut = Promise.resolve().then(() => stimme(text)).then(b => b && c.decodeAudioData(b)).catch(() => null);
    return kette = kette.then(async () => {
      const b = await laut; if (g !== gen || c !== ctx) return; set('speaking');
      if (b) return new Promise(ok => { const s = c.createBufferSource(); s.buffer = b; s.connect(c.destination); s.onended = ok; spielt = () => { try { s.stop(); } catch { /* schon aus */ } ok(); }; s.start(); });
      const ss = globalThis.speechSynthesis; if (!ss) return;   // Mac-Stimme fehlt: Stimme des Geräts
      return new Promise(ok => { const u = new SpeechSynthesisUtterance(text); u.lang = 'de-DE'; const t = setTimeout(ok, 1500 + text.length * 120); u.onend = u.onerror = () => { clearTimeout(t); ok(); }; spielt = () => { ss.cancel(); clearTimeout(t); ok(); }; ss.speak(u); });
    }).then(() => { if (g === gen) spielt = null; });
  }
  function still() { stumm = true; gen++; spielt?.(); spielt = null; kette = Promise.resolve(); }
  function lausche() { if (!ctx) return; stumm = false; ear = createEar({ silence }); vor = []; rec = null; ton(880); set('listening'); }
  function onChunk(c) {
    if (state !== 'listening' && state !== 'hearing') return;
    let s = 0; for (const v of c) s += v * v; const level = Math.sqrt(s / c.length), ev = ear.push(level, c.length / ctx.sampleRate * 1000); onLevel(Math.min(1, level * 9));
    if (rec) rec.push(c); else { vor.push(c); if (vor.length > 14) vor.shift(); }
    if (ev === 'start') { rec = vor; vor = []; set('hearing'); }
    else if (ev === 'end' || (rec && rec.length > 20 * 170)) sende();
    else if (ev === 'idle') stop('Pause. Tippe, wenn es weitergehen soll.');
  }
  async function sende() {
    const parts = rec, me = run; rec = null; if (!parts) return; ton(560); set('thinking');
    try { const t = await hoere(to16k(parts, ctx.sampleRate)); if (me !== run) return; if (!t) return lausche(); await runde(t, me); }
    catch (e) { fehler(e, me); }
  }
  async function runde(text, me) {
    stumm = false; set('thinking'); const g = gen, weiter = await antworte(text, sag); if (me !== run) return;
    if (g === gen) await kette; if (me !== run) return; if (weiter === false) return stop(); if (state !== 'listening' && state !== 'hearing') lausche();
  }
  function fehler(e, me) { if (me !== run) return; if (!e?.offline) logErr('Gespräch', e); stop(e?.message || 'Das hat nicht geklappt.'); }
  async function start() {
    const me = ++run; session('play-and-record'); ctx = new (window.AudioContext || window.webkitAudioContext)(); ctx.resume(); set('starting');
    try {
      const st = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      if (me !== run) return st.getTracks().forEach(t => t.stop()); stream = st;
      await ctx.audioWorklet.addModule(micUrl); if (me !== run) return;
      node = new AudioWorkletNode(ctx, 'mic', { numberOfOutputs: 0 }); node.port.onmessage = e => onChunk(e.data); ctx.createMediaStreamSource(stream).connect(node);
      stream.getAudioTracks()[0].onended = () => stop('Das Mikrofon wurde beendet. Tippe, um weiterzumachen.');
    } catch (e) { if (me !== run) return; const nein = e.name === 'NotAllowedError'; if (!nein) logErr('Mikrofon', e); return stop(nein ? 'Ohne Mikrofon geht es nicht. Erlaube es in den Einstellungen für diese App.' : 'Das Mikrofon lässt sich nicht öffnen.'); }
    navigator.wakeLock?.request('screen').then(l => { if (me === run && ctx) lock = l; else l.release(); }, () => {});
    runde('', me).catch(e => fehler(e, me));
  }
  function stop(msg = '') {
    if (state === 'off' && !msg) return; run++; still(); rec = null; stream?.getTracks().forEach(t => { t.onended = null; t.stop(); }); stream = null; node?.disconnect(); node = null;
    lock?.release().catch(() => {}); lock = null; ctx?.close().catch(() => {}); ctx = null; session('auto'); set('off', msg);
  }
  return {
    /** Großer Knopf: starten, Gesagtes sofort abschicken oder das Vorlesen unterbrechen */
    tippe() { if (state === 'off') return start(); if (state === 'hearing') return sende(); if (state === 'speaking') { still(); lausche(); } },
    stop, state: () => state
  };
}
