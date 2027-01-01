// Heimserver: Läuft das Journal auf dem eigenen Mac (Adresse …/journal/), erkennt und schreibt der Mac.
// Das Handy lädt dann keine Modelle. Der Mac speichert weder Ton noch Text.
export const HOME = (() => { try { return location.pathname.startsWith('/journal/') || (location.hostname === 'localhost' && localStorage.getItem('bujo.mockHome') === '1'); } catch { return false; } })();

/** offline: Der Mac ist gerade nicht erreichbar → später automatisch nochmal, kein Fehlerbericht */
const fail = (msg, offline = false) => Object.assign(new Error(msg), { offline });
const AWAY = 'Der Mac ist gerade nicht erreichbar.';

async function call(path, opt = {}, ms = 180000) {
  let r; const zeit = AbortSignal.timeout(ms);
  try { r = await fetch(path, { ...opt, signal: opt.signal && AbortSignal.any ? AbortSignal.any([opt.signal, zeit]) : zeit }); } catch { throw fail(AWAY, true); }
  if (r.ok) return r;
  const msg = await r.json().then(b => b.error, () => '');
  if (r.status === 401) throw fail('Dieses Gerät ist nicht gekoppelt. Öffne die Startseite des Heimservers und gib den Code ein.', true);
  if ([429, 502, 503, 504].includes(r.status)) throw fail(msg || AWAY, true);
  throw fail(msg || `Der Mac antwortet mit Fehler ${r.status}`);
}
const json = body => ({ method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

export async function ready() { try { const s = await (await call('/api/status', {}, 5000)).json(); return !!(s.ai?.ok && s.voice?.ok); } catch { return false; } }

/** 16 kHz Mono Float32 → 16-Bit, halb so groß */
export function toInt16(pcm) { const o = new Int16Array(pcm.length); for (let i = 0; i < pcm.length; i++) o[i] = Math.max(-1, Math.min(1, pcm[i])) * 32767; return o; }
/** Die Aufnahme beginnt: Der Mac lädt das Modell schon, während gesprochen wird. Klappt es nicht, lädt er es beim ersten Stück */
export function prepare() { call('/api/ai/listen/start', { method: 'POST' }, 20000).catch(() => {}); }
export async function transcribe(pcm, { signal, ms = 600000 } = {}) {
  const r = await call('/api/ai/listen', { signal, method: 'POST', headers: { 'content-type': 'application/octet-stream' }, body: pcm instanceof Int16Array ? pcm : toInt16(pcm) }, ms);
  return (await r.json()).text || '';
}
export async function complete(messages, { onText, max, temp, clean }) {
  const r = await call('/api/ai/chat', json({ messages, options: { num_predict: max, temperature: temp } }));
  const reader = r.body.getReader(), dec = new TextDecoder();
  let buf = '', t = '', done = false;
  try {
    for (;;) {
      const c = await reader.read(); if (c.done) break;
      buf += dec.decode(c.value, { stream: true });
      const lines = buf.split('\n'); buf = lines.pop();
      for (const l of lines) if (l.trim()) { const d = JSON.parse(l); t += d.message?.content || ''; done ||= !!d.done; }
      onText?.(clean(t));
    }
  } catch { throw fail(AWAY, true); }
  if (!done) throw fail(AWAY, true); // mitten in der Antwort abgebrochen
  return clean(t);
}
/** Vorlesen mit der Mac-Stimme. null: Der Mac kann es (noch) nicht, dann spricht das Handy */
export async function say(text) {
  let r; try { r = await fetch('/api/ai/say', { ...json({ text }), signal: AbortSignal.timeout(30000) }); } catch { throw fail(AWAY, true); }
  return r.ok ? r.arrayBuffer() : null;
}
/** Fehlerbericht über den Mac an GitHub. Gibt true zurück, wenn er angekommen ist. */
export async function report(title, body) { try { return (await (await call('/api/report', json({ app: 'journal', title, body }), 20000)).json()).sent === true; } catch { return false; } }
