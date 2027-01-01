// Baustein „Mitschreiben beim Sprechen“ (#248): teilt den Ton an Sprechpausen und fügt die erkannten Stücke zusammen.
// Kennt keine App und läuft auch ohne Browser, so misst ihn der Vergleich auf dem Mac. Der Ton bleibt im Speicher der Seite, bis er erkannt ist.
import { createEar, to16k } from './sprechen.js';

/** Blöcke vom Mikrofon (Float32Array, rund 50 ms) → Stücke { teile, ueberlappt }.
 *  Der Mac rechnet für jedes Stück fast gleich lang, egal wie kurz es ist. Darum gibt es einen Schnitt erst nach `min` und nur, wenn er gerade `frei` ist.
 *  Nach `max` wird immer geschnitten. Fehlt dort eine Pause, beginnt das nächste Stück etwas früher (ueberlappt), damit kein Wort zerreißt. */
export function createTeiler({ rate, pause = 500, min = 6000, max = 20000, ueberlappung = 1500, stille = 0.003 }) {
  let teile, ms, ohr, hoerbar, deutlich, neu, ueberlappt, ruhig = [], leisestes = 0.004, geraeusch = 0;   // ruhig: Pegel der letzten Blöcke, so lang wie eine Pause · geraeusch: Raum in der Pause vor diesem Stück
  const dauer = c => c.length / rate * 1000, pegel = c => { let s = 0; for (const v of c) s += v * v; return Math.sqrt(s / c.length); };
  const beginne = (mit = []) => { teile = mit; ms = mit.reduce((s, c) => s + dauer(c), 0); ueberlappt = mit.length > 0; ohr = createEar({ silence: pause, patience: Infinity }); hoerbar = deutlich = neu = false; };
  beginne();
  /** Nur Stille, oder nach der Überlappung kam nichts mehr: Das Modell würde dazu etwas erfinden */
  const nimm = () => neu && (ms < 1000 ? hoerbar : deutlich) ? { teile, ueberlappt } : null;
  return {
    push(c, frei = true) {
      const l = pegel(c), still = ohr.push(l, dauer(c)) === 'end'; teile.push(c); ms += dauer(c); neu = true; if (l > stille) deutlich = true; if (l > Math.max(stille, geraeusch * 1.5)) hoerbar = true;   // in einem kurzen Rest zählt nur, was lauter ist als der Raum
      if (l) leisestes = Math.min(leisestes, l); ruhig.push(l); if (ruhig.length > Math.ceil(pause / dauer(c))) ruhig.shift();
      const voll = ms + dauer(c) > max; if (!voll && !(still && frei && ms >= min)) return null;
      // Leise Gesprochenes sieht fast aus wie eine Pause. Nur wenn wirklich Ruhe war, geht es ohne Überlappung
      const s = nimm(), rest = [], raum = Math.max(...ruhig), echt = still && raum <= Math.max(stille, leisestes * 2); geraeusch = echt ? raum : 0;
      if (s && !echt) for (let i = teile.length - 1, r = 0; i > 0 && r + dauer(teile[i]) <= ueberlappung + 1; i--) { r += dauer(teile[i]); rest.unshift(teile[i]); }
      beginne(rest); return s;
    },
    ende() { const s = nimm(); beginne(); return s; }
  };
}

const kern = w => w.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ''), woerter = t => t.trim().split(/\s+/).filter(Boolean);
/** Text b hinter a. Bei Überlappung stehen die letzten Wörter von a noch einmal am Anfang von b.
 *  An der Schnittkante können Wörter verstümmelt sein („mor“, „aufe“): Sie fallen nur weg, wenn daneben etwas zusammenpasst. Im Zweifel steht ein Wort doppelt, nie fehlt eins. */
export function fuege(a, b, ueberlappt = false) {
  const x = woerter(a), y = woerter(b); if (!x.length || !y.length || !ueberlappt) return [...x, ...y].join(' ');
  for (const [hinten, vorn] of [[0, 0], [1, 0], [0, 1], [1, 1]]) for (let n = Math.min(12, x.length, y.length); n; n--) {
    const i = x.length - hinten - n; if (i < 0 || vorn + n > y.length) continue;
    if (!x.slice(i, i + n).every((w, k) => kern(w) && kern(w) === kern(y[vorn + k]))) continue;
    // „null null null“: offen, was Wiederholung ist und was Überlappung. Dann gilt nur ein Wort als doppelt
    if (n > 1 && x.slice(i, i + n).every(w => kern(w) === kern(x[i]))) continue;
    // Das abgeschnittene Wort muss der Anfang oder das Ende des ganzen Wortes im anderen Stück sein, sonst ginge etwas verloren
    if (hinten && !(y[vorn + n] && kern(y[vorn + n]).startsWith(kern(x.at(-1))))) continue;
    if (vorn && !(x[i - 1] && kern(x[i - 1]).endsWith(kern(y[0])))) continue;
    const letztes = x[i + n - 1].replace(/[^\p{L}\p{N}]+$/u, '') + /[^\p{L}\p{N}]*$/u.exec(y[vorn + n - 1])[0];
    return [...x.slice(0, i + n - 1), letztes, ...y.slice(vorn + n)].join(' ');
  }
  return [...x, ...y].join(' ');
}

/** Eine Aufnahme mitschreiben. push(block) mit jedem Block vom Mikrofon, fertig() nach „Fertig gesprochen“ → ganzer Text. Vorher das Mikrofon schließen, danach kommt nichts mehr dazu.
 *  hoere(Int16Array, signal) → Text, etwa createMac().hoere. Vorher einmal POST /api/ai/listen/start, dann ist das Modell schon geladen.
 *  Ein Fehler beim Sprechen hält nichts auf: Das Stück bleibt und geht mit dem nächsten noch einmal raus. Scheitert es am Ende, wirft fertig(); ein weiterer Aufruf versucht es erneut. */
export function createMitschrift({ rate, hoere, onText = () => {}, ...opt }) {
  const teiler = createTeiler({ rate, ...opt }), warten = [], ab = new AbortController(); let text = '', laeuft = null;
  async function sende() {
    while (warten.length && !ab.signal.aborted) {
      const s = warten[0], t = await hoere(to16k(s.teile, rate), ab.signal); if (ab.signal.aborted) return;
      warten.shift(); if (t.trim()) onText(text = fuege(text, t, s.ueberlappt));
    }
  }
  const los = () => laeuft ||= sende().finally(() => { laeuft = null; });
  return {
    push(c) { if (ab.signal.aborted) return; const s = teiler.push(c, !laeuft); if (s) { warten.push(s); los().catch(() => {}); } },
    async fertig() {
      if (ab.signal.aborted) return ''; const s = teiler.ende(); if (s) warten.push(s);
      await laeuft?.catch(() => {}); try { await los(); } catch (e) { if (!ab.signal.aborted) throw e; }
      return ab.signal.aborted ? '' : text;
    },
    verwirf() { ab.abort(); warten.length = 0; }
  };
}
