// Lokale KI: Sprachmodell (WebLLM, WebGPU) und Spracherkennung (Whisper, WASM).
// Alles läuft im Browser. Aus dem Netz werden nur die Modelldateien einmalig geladen.

export const MODELS = {
  light: { base: 'Qwen3-0.6B', label: 'Leicht', size: 'ca. 0,5 GB', hint: 'für ältere Handys, einfache Antworten' },
  std:   { base: 'Qwen3-1.7B', label: 'Standard', size: 'ca. 1,1 GB', hint: 'guter Kompromiss für neuere Handys' },
  big:   { base: 'Qwen3-4B',   label: 'Gründlich', size: 'ca. 2,3 GB', hint: 'nur für Top-Handys mit 8 GB+ Arbeitsspeicher' }
};
export const STT = {
  base:  { id: 'onnx-community/whisper-base',  label: 'Schnell', size: 'ca. 80 MB' },
  small: { id: 'onnx-community/whisper-small', label: 'Genauer', size: 'ca. 250 MB' }
};

export const st = { gpu: null, llm: 'off', llmKey: null, llmP: 0, llmText: '', stt: 'off', sttKey: null, sttP: 0, err: '' };
const subs = new Set();
export const on = f => (subs.add(f), () => subs.delete(f));
const emit = () => subs.forEach(f => { try { f(st) } catch (e) { console.error(e) } });

let webllm = null, engine = null, llmLoading = null;
const lib = async () => webllm || (webllm = await import('./vendor/web-llm.js'));

export async function gpuInfo() {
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
  try { const w = await lib(); return await w.hasModelInCache(await modelId(key)); } catch { return false; }
}

export function loadLLM(key) {
  if (engine && st.llmKey === key) return Promise.resolve(engine);
  if (llmLoading && st.llmKey === key) return llmLoading;
  st.llmKey = key; st.llm = 'loading'; st.llmP = 0; st.llmText = 'Startet …'; st.err = ''; emit();
  llmLoading = (async () => {
    const g = await gpuInfo();
    if (!g.ok) throw new Error('Dieser Browser bietet kein WebGPU. Zusammenfassen und Dialog brauchen WebGPU (aktuelles Chrome auf Android oder Safari ab iOS 26).');
    const w = await lib();
    if (engine) { try { await engine.unload(); } catch {} engine = null; }
    const worker = new Worker(new URL('./llm-worker.js', import.meta.url), { type: 'module' });
    engine = await w.CreateWebWorkerMLCEngine(worker, await modelId(key), {
      initProgressCallback: r => { st.llmP = r.progress || 0; st.llmText = r.text || ''; emit(); }
    });
    st.llm = 'ready'; st.llmP = 1; emit();
    return engine;
  })().catch(e => { st.llm = 'error'; st.err = String(e?.message || e); llmLoading = null; engine = null; emit(); throw e; });
  return llmLoading;
}

const clean = t => t.replace(/<think>[\s\S]*?(<\/think>|$)/g, '').trim();

export async function complete(messages, { onText, max = 500, temp = 0.6 } = {}) {
  if (!engine) throw new Error('Die lokale KI ist noch nicht gestartet.');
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
  if (sttReady && st.sttKey === key) return sttReady;
  st.sttKey = key; st.stt = 'loading'; st.sttP = 0; emit();
  if (!sttW) {
    sttW = new Worker(new URL('./stt-worker.js', import.meta.url), { type: 'module' });
    sttW.onmessage = ({ data: d }) => {
      if (d.type === 'progress') {
        files[d.file] = [d.loaded || 0, d.total || 0];
        const v = Object.values(files), tot = v.reduce((a, x) => a + x[1], 0);
        st.sttP = tot ? v.reduce((a, x) => a + x[0], 0) / tot : 0; emit();
      } else if (d.type === 'ready') { st.stt = 'ready'; st.sttP = 1; emit(); pending.get('load')?.res(); pending.delete('load'); }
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
export async function transcribe(pcm) {
  if (!sttReady) throw new Error('Spracherkennung ist nicht gestartet.');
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
