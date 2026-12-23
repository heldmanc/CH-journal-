// Lokale KI: Sprachmodell (WebLLM, WebGPU) und Spracherkennung (Whisper, WASM).
// Alles läuft im Browser. Aus dem Netz werden nur die Modelldateien einmalig geladen.
// Auf dem Heimserver (HOME) rechnet stattdessen der eigene Mac, siehe home.js.
import { HOME, transcribe as macListen, complete as macComplete } from './home.js';

export const MODELS = {
  light: { base: 'Qwen3-0.6B', label: 'Leicht', size: 'ca. 0,5 GB', hint: 'für ältere Handys, einfache Antworten' },
  std:   { base: 'Qwen3-1.7B', label: 'Standard', size: 'ca. 1,1 GB', hint: 'guter Kompromiss für neuere Handys' },
  big:   { base: 'Qwen3-4B',   label: 'Gründlich', size: 'ca. 2,3 GB', hint: 'nur für Top-Handys mit 8 GB+ Arbeitsspeicher' }
};
export const STT = {
  tiny:  { id: 'onnx-community/whisper-tiny',  label: 'Sehr klein', size: 'ca. 40 MB' },
  base:  { id: 'onnx-community/whisper-base',  label: 'Schnell', size: 'ca. 80 MB' },
  small: { id: 'onnx-community/whisper-small', label: 'Genauer', size: 'ca. 250 MB' }
};

// Nur für automatische Tests auf dem eigenen Rechner (localhost): simulierte KI
const MOCK = !HOME && (() => { try { return location.hostname === 'localhost' && localStorage.getItem('bujo.mockAI') === '1'; } catch { return false; } })();
const wait = ms => new Promise(r => setTimeout(r, ms));
// Spuren für die Fehlersuche: die App speichert sie absturzsicher (siehe app.js trail)
let onTrail = () => {};
export const setTrail = f => { onTrail = f; };
const lastPct = {};
const trailPct = (k, label, p) => { const step = Math.floor((p || 0) * 4); if (lastPct[k] !== step) { lastPct[k] = step; onTrail(`${label}: lädt ${step * 25} %`); } };
export const st = { gpu: null, llm: 'off', llmKey: null, llmP: 0, llmText: '', stt: 'off', sttKey: null, sttP: 0, err: '' };
const subs = new Set();
export const on = f => (subs.add(f), () => subs.delete(f));
const emit = () => subs.forEach(f => { try { f(st) } catch (e) { console.error(e) } });

let webllm = null, engine = null, llmLoading = null;
const lib = async () => webllm || (webllm = await import('./vendor/web-llm.js'));

export async function gpuInfo() {
  if (HOME) return (st.gpu = { ok: true, f16: false, mac: true });
  if (MOCK) return (st.gpu = { ok: localStorage.getItem('bujo.mockNoGpu') !== '1', f16: true });
  if (st.gpu) return st.gpu;
  let r = { ok: false, f16: false };
  try {
    if (navigator.gpu) {
      const a = await navigator.gpu.requestAdapter();
      if (a) r = { ok: true, f16: a.features.has('shader-f16') };
    }
  } catch {}
  return (st.gpu = r);
}
const modelId = async key => { const g = await gpuInfo(); return `${MODELS[key].base}-${g.f16 ? 'q4f16_1' : 'q4f32_1'}-MLC`; };

export async function llmCached(key) {
  if (HOME) return true;
  if (MOCK) return st.llm === 'ready';
  try { const w = await lib(); return await w.hasModelInCache(await modelId(key)); } catch { return false; }
}

export function loadLLM(key) {
  if (HOME) { engine = { mac: true }; st.llm = 'ready'; st.llmKey = key; return Promise.resolve(engine); }
  if (engine && st.llmKey === key) return Promise.resolve(engine);
  if (llmLoading && st.llmKey === key) return llmLoading;
  st.llmKey = key; st.llm = 'loading'; st.llmP = 0; st.llmText = 'Startet …'; st.err = ''; emit();
  llmLoading = (async () => {
    onTrail(`Sprachmodell: lädt ${key}`);
    if (MOCK) { for (let i = 1; i <= 5; i++) { await wait(150); st.llmP = i / 5; st.llmText = 'Lade Modell'; emit(); } engine = { mock: true }; st.llm = 'ready'; emit(); onTrail('Sprachmodell: bereit'); return engine; }
    const g = await gpuInfo();
    if (!g.ok) throw new Error('Dieser Browser bietet kein WebGPU. Zusammenfassen und Dialog brauchen WebGPU (aktuelles Chrome auf Android oder Safari ab iOS 26).');
    const w = await lib();
    if (engine) { try { await engine.unload(); } catch {} engine = null; }
    const worker = new Worker(new URL('./llm-worker.js', import.meta.url), { type: 'module' });
    engine = await w.CreateWebWorkerMLCEngine(worker, await modelId(key), {
      initProgressCallback: r => { st.llmP = r.progress || 0; st.llmText = r.text || ''; trailPct('llm', 'Sprachmodell', st.llmP); emit(); }
    });
    st.llm = 'ready'; st.llmP = 1; emit(); onTrail('Sprachmodell: bereit');
    return engine;
  })().catch(e => { st.llm = 'error'; st.err = e?.message || (e && typeof e === 'object' ? JSON.stringify(e) : String(e)); onTrail('Sprachmodell: Fehler beim Laden'); llmLoading = null; engine = null; emit(); throw e; });
  return llmLoading;
}

const clean = t => t.replace(/<think>[\s\S]*?(<\/think>|$)/g, '').trim();

export async function complete(messages, { onText, max = 500, temp = 0.6 } = {}) {
  if (!engine) throw new Error('Die lokale KI ist noch nicht gestartet.');
  onTrail('Sprachmodell: Anfrage gestartet' + (HOME ? ' (Mac)' : ''));
  if (HOME) return macComplete(messages, { onText, max, temp, clean });
  if (MOCK) {
    if (localStorage.getItem('bujo.mockLlmFail')) throw new Error('Test: Sprachmodell abgestürzt');
    if (localStorage.getItem('bujo.mockLlmFailObj')) throw { reason: 'GPU-Gerät verloren', code: 3 };
    const delay = +(localStorage.getItem('bujo.mockLlmDelay') || 0); if (delay) await wait(delay);
    const last = messages[messages.length - 1].content;
    const out = /KERNPUNKTE/.test(last) ? 'KERNPUNKTE:\n- Der Tag war voll\n- Das Gespräch mit Philipp beschäftigt mich\n- Ich will mich bei Papa melden\nTHEMEN: Arbeit, Familie\nVORHABEN:\n- Samstag um 15 Uhr Papa anrufen\n- Mit Philipp das QA2-Thema klären\nNÄCHSTE SCHRITTE:\n- Schreib dir zwei Punkte für das Gespräch auf\n- Plane heute Abend eine Pause ein'
      : /Stichpunkten zusammen/.test(last) ? '- Muster: Ich gehe Konflikten aus dem Weg\n- Nächster Schritt: Philipp direkt ansprechen'
      : 'Ich höre, dass dich das Gespräch beschäftigt. Was passiert meistens, kurz bevor ihr aneinander vorbeiredet?';
    let t = ''; for (const w of out.split(/(?<= )/)) { t += w; onText?.(t); await wait(5); } return out;
  }
  const r = await engine.chat.completions.create({
    messages, stream: true, temperature: temp, max_tokens: max,
    extra_body: { enable_thinking: false }
  });
  let t = '';
  for await (const c of r) { t += c.choices?.[0]?.delta?.content || ''; onText?.(clean(t)); }
  return clean(t);
}
export function stopLLM() { try { engine?.interruptGenerate(); } catch {} }

// ---- Spracherkennung ----
let sttW = null, sttReady = null, seq = 0;
const pending = new Map();
const files = {};
export function loadSTT(key) {
  if (HOME) { st.stt = 'ready'; st.sttKey = key; return (sttReady = Promise.resolve()); }
  if (sttReady && st.sttKey === key) return sttReady;
  onTrail(`Spracherkennung: lädt ${key}`);
  if (MOCK) { st.sttKey = key; st.stt = 'loading'; emit(); return (sttReady = (async () => { for (let i = 1; i <= 4; i++) { await wait(120); st.sttP = i / 4; emit(); } st.stt = 'ready'; emit(); })()); }
  st.sttKey = key; st.stt = 'loading'; st.sttP = 0; emit();
  if (!sttW) {
    sttW = new Worker(new URL('./stt-worker.js', import.meta.url), { type: 'module' });
    sttW.onmessage = ({ data: d }) => {
      if (d.type === 'progress') {
        files[d.file] = [d.loaded || 0, d.total || 0];
        const v = Object.values(files), tot = v.reduce((a, x) => a + x[1], 0);
        st.sttP = tot ? v.reduce((a, x) => a + x[0], 0) / tot : 0; trailPct('stt', 'Spracherkennung', st.sttP); emit();
      } else if (d.type === 'ready') { st.stt = 'ready'; st.sttP = 1; emit(); onTrail('Spracherkennung: Modell bereit'); pending.get('load')?.res(); pending.delete('load'); }
      else if (d.type === 'result') { pending.get(d.id)?.res(d.text); pending.delete(d.id); }
      else if (d.type === 'error') {
        const p = pending.get(d.id ?? 'load'); pending.delete(d.id ?? 'load');
        if (d.id == null) { st.stt = 'error'; st.err = d.message; sttReady = null; emit(); }
        p?.rej(new Error(d.message));
      }
    };
  }
  for (const k in files) delete files[k];
  sttReady = new Promise((res, rej) => { pending.set('load', { res, rej }); sttW.postMessage({ type: 'load', model: STT[key].id }); });
  return sttReady;
}
// Gibt den Arbeitsspeicher der Spracherkennung frei (vor dem Laden des Sprachmodells)
export function unloadSTT() {
  if (HOME) return;
  try { sttW?.terminate(); } catch {}
  sttW = null; sttReady = null; st.stt = 'off'; st.sttKey = null; st.sttP = 0; emit();
}
export async function transcribe(pcm) {
  if (!sttReady) throw new Error('Spracherkennung ist nicht gestartet.');
  onTrail(`Spracherkennung: Erkennung gestartet (${Math.round(pcm.length / 16000)} s Audio${HOME ? ', Mac' : ''})`);
  if (HOME) return macListen(pcm);
  if (MOCK) { await sttReady; await wait(300 + +(localStorage.getItem('bujo.mockSttDelay') || 0)); if (localStorage.getItem('bujo.mockSttFail')) throw new Error('Test: Spracherkennung fehlgeschlagen'); return localStorage.getItem('bujo.mockText') ?? 'Heute war viel los. Samstag um 15 Uhr will ich Papa anrufen und mit Philipp das QA2-Thema klären.'; }
  await sttReady;
  const id = ++seq;
  return new Promise((res, rej) => { pending.set(id, { res, rej }); sttW.postMessage({ type: 'run', id, audio: pcm }, [pcm.buffer]); });
}

// Audio-Blob -> 16 kHz Mono Float32
export async function toPCM(blob) {
  const buf = await blob.arrayBuffer();
  const AC = window.AudioContext || window.webkitAudioContext;
  const ctx = new AC();
  const ab = await new Promise((res, rej) => ctx.decodeAudioData(buf, res, rej));
  ctx.close?.();
  const off = new OfflineAudioContext(1, Math.max(1, Math.ceil(ab.duration * 16000)), 16000);
  const src = off.createBufferSource(); src.buffer = ab; src.connect(off.destination); src.start();
  const out = await off.startRendering();
  return out.getChannelData(0).slice();
}

export async function deleteModels() {
  try { const w = await lib(); for (const k in MODELS) for (const q of ['q4f16_1', 'q4f32_1']) { try { await w.deleteModelAllInfoInCache(`${MODELS[k].base}-${q}-MLC`); } catch {} } } catch {}
  try { for (const k of await caches.keys()) if (/webllm|transformers/i.test(k)) await caches.delete(k); } catch {}
  try { await engine?.unload(); } catch {}
  engine = null; llmLoading = null; st.llm = 'off'; st.llmKey = null;
  sttW?.terminate(); sttW = null; sttReady = null; st.stt = 'off'; st.sttKey = null; emit();
}
