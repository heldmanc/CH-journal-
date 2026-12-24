// Läuft im Ton-Thread: reicht Mikrofon-Blöcke von rund 50 ms weiter.
class Mic extends AudioWorkletProcessor {
  constructor() { super(); this.n = Math.round(sampleRate / 20); this.buf = new Float32Array(this.n); this.i = 0; }
  process([[ch]]) { if (ch) for (const v of ch) { this.buf[this.i++] = v; if (this.i === this.n) { this.port.postMessage(this.buf.slice()); this.i = 0; } } return true; }
}
registerProcessor('mic', Mic);
