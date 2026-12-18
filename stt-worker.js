// Lokale Spracherkennung (Whisper) — läuft komplett in diesem Worker auf dem Gerät.
import { pipeline, env } from './vendor/transformers.min.js';
env.allowLocalModels = false;
env.backends.onnx.wasm.wasmPaths = new URL('./vendor/', self.location).href;
let asr = null, cur = null;
self.onmessage = async ({ data }) => {
  try {
    if (data.type === 'load') {
      if (!asr || cur !== data.model) {
        asr = await pipeline('automatic-speech-recognition', data.model, {
          dtype: 'q8', device: 'wasm',
          progress_callback: p => { if (p.status === 'progress') self.postMessage({ type: 'progress', file: p.file, loaded: p.loaded, total: p.total }); }
        });
        cur = data.model;
      }
      self.postMessage({ type: 'ready' });
    } else if (data.type === 'run') {
      const out = await asr(data.audio, { language: 'german', task: 'transcribe', chunk_length_s: 30, stride_length_s: 5 });
      self.postMessage({ type: 'result', id: data.id, text: String(out?.text || '').trim() });
    }
  } catch (e) {
    self.postMessage({ type: 'error', id: data.type === 'run' ? data.id : null, message: String(e?.message || e) });
  }
};
