// Der Text läuft beim Sprechen mit (nur HOME, home-server #407). Hört neben der Aufnahme auf dasselbe Mikrofon und gibt den Ton an den Baustein sprache-teile.js.
// Die Aufnahme selbst bleibt die Absicherung: Klappt hier etwas nicht, meldet fertig() '' und die App erkennt sie am Stück.
import { createMitschrift } from './sprache-teile.js';

/** Direkt im Antippen aufrufen, vor getUserMedia (iPhone). Dann await an(stream), sobald das Mikrofon da ist, und los(), wenn die Aufnahme beginnt.
 *  hoere(Int16Array, signal) → Text · onText(ganzer Text bisher) · onWeg(): Der Mac ist zu lange weg, ab hier schreibt niemand mehr mit */
export function createMitschreiben({ hoere, onText = () => {}, onWeg = () => {}, micUrl = 'mic.js', warte = 1500, maxOffen = 180000, luecke = 300 }) {
  let ctx = null, node = null, schrift = null, erster, start = 0, gehoert = 0, dauer = 0, seit = null, unterbrochen = false, aus = false;   // seit: Seit diesem Stand der Aufnahme kommt nichts mehr durch
  try { ctx = new (window.AudioContext || window.webkitAudioContext)(); ctx.resume().catch(() => {}); } catch { aus = true; }
  const geladen = aus ? null : Promise.resolve().then(() => ctx.audioWorklet.addModule(micUrl)); geladen?.catch(() => {});
  const zu = () => { node?.disconnect(); if (node) node.port.onmessage = null; node = null; if (ctx) ctx.onstatechange = null; ctx?.close().catch(() => {}); ctx = null; };
  function verwirf() { aus = true; schrift?.verwirf(); schrift = null; zu(); }
  async function hoereStueck(pcm, signal) {
    try { const t = await hoere(pcm, signal); seit = null; return t; } catch (e) { seit ??= gehoert; throw e; }
  }
  function onBlock(c) {
    erster(true); if (aus) return; if (start) gehoert += c.length / ctx.sampleRate * 1000;
    // Nicht endlos Ton im Speicher sammeln, das Handy hat die Aufnahme ohnehin. Der Ton-Kontext bleibt bis halt() offen, damit sich an der Aufnahme nichts ändert
    if (seit != null && gehoert - seit > maxOffen) { aus = true; schrift.verwirf(); return onWeg(); }
    schrift.push(c);
  }
  return {
    /** Wartet auf den ersten Ton, damit der Anfang nicht fehlt, aber nie lange. Die Aufnahme beginnt danach */
    async an(stream) {
      if (aus) return false;
      const da = new Promise(r => { erster = r; });
      const bereit = (async () => {
        await geladen; if (aus) return false;
        node = new AudioWorkletNode(ctx, 'mic', { numberOfOutputs: 0 }); schrift = createMitschrift({ rate: ctx.sampleRate, hoere: hoereStueck, onText });
        node.port.onmessage = e => onBlock(e.data);
        ctx.createMediaStreamSource(stream).connect(node); return da;
      })().catch(() => false);
      const ok = await Promise.race([bereit, new Promise(r => setTimeout(r, warte, false))]); if (!ok) verwirf(); return ok;
    },
    /** Die Aufnahme läuft ab jetzt */
    los() { start = performance.now(); if (ctx) ctx.onstatechange = () => { if (ctx?.state !== 'running') unterbrochen = true; }; },
    /** Mikrofon ist zu */
    halt() { dauer = start ? performance.now() - start : 0; zu(); },
    /** → ganzer Text, oder '' wenn die Aufnahme am Stück erkannt werden soll. Wirft, wenn der Mac nicht antwortet */
    async fertig() {
      if (aus || !schrift) return '';
      if (unterbrochen || dauer - gehoert > luecke) { verwirf(); return ''; }   // Ton fehlt, etwa nach einem Anruf
      return schrift.fertig();
    },
    verwirf
  };
}
