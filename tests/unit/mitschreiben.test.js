// Mitschreiben beim Sprechen (home-server #407), mit nachgebautem Mikrofon
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMitschreiben } from '../../mitschreiben.js';
import { fuege } from '../../sprache-teile.js';

const RATE = 16000, warte = ms => new Promise(r => setTimeout(r, ms));
/** ton: Kommt vom Mikrofon überhaupt etwas an? */
function geraet({ ton = true, modul = async () => {} } = {}) {
  const g = { zu: 0 };
  globalThis.AudioWorkletNode = class { constructor() { g.node = this; this.port = {}; } disconnect() {} };
  globalThis.window = { AudioContext: class { constructor() { g.ctx = this; } state = 'running'; sampleRate = RATE; audioWorklet = { addModule: modul }; async resume() {} async close() { g.zu++; } createMediaStreamSource() { return { connect: () => { if (ton) setTimeout(() => g.sprich(0.05)); } }; } } };
  g.sprich = (sek, pegel = 0.1) => { for (let i = 0; i < Math.round(sek * 20); i++) g.node.port.onmessage?.({ data: new Float32Array(RATE / 20).fill(pegel) }); };
  return g;
}
/** Ein Satz mit Pause, lang genug für ein eigenes Stück */
const satz = async g => { g.sprich(6); g.sprich(1, 0); await warte(5); };

test('Text kommt Stück für Stück, am Ende fehlt nur der Rest', async () => {
  const g = geraet(), stuecke = ['Heute war viel los.', 'Morgen wird es ruhig.'], gezeigt = [], m = createMitschreiben({ hoere: async () => stuecke.shift(), onText: t => gezeigt.push(t) });
  assert.equal(await m.an({}), true); m.los(); await satz(g); assert.deepEqual(gezeigt, ['Heute war viel los.']);
  g.sprich(2); m.halt(); assert.equal(g.zu, 1); assert.equal(await m.fertig(), 'Heute war viel los. Morgen wird es ruhig.');
});
test('Fehlt Ton, etwa nach einem Anruf, gilt der Text nicht: Die Aufnahme wird am Stück erkannt', async () => {
  const g = geraet(); let n = 0; const m = createMitschreiben({ hoere: async () => { n++; return 'halb'; }, luecke: 30 });
  await m.an({}); m.los(); await warte(80); m.halt(); assert.equal(await m.fertig(), ''); assert.equal(n, 0);
});
test('Auch eine kleine Lücke und eine Unterbrechung des Tons zählen', async () => {
  for (const stoere of [() => warte(500), g => { g.ctx.state = 'interrupted'; g.ctx.onstatechange(); g.sprich(1); }]) {
    const g = geraet(), m = createMitschreiben({ hoere: async () => 'zwei Wörter fehlen' });
    await m.an({}); m.los(); g.sprich(0.1); await stoere(g); m.halt(); assert.equal(await m.fertig(), '');
  }
});
test('Kurzer Aussetzer: Danach läuft der Text weiter, kein Stück fehlt', async () => {
  const g = geraet(); let n = 0, weg = 0; const m = createMitschreiben({ hoere: async () => { if (++n < 5) throw new Error('weg'); return 'alles da'; }, onWeg: () => weg++ });
  await m.an({}); m.los(); for (let i = 0; i < 5; i++) await satz(g); m.halt(); assert.match(await m.fertig(), /^(alles da ?)+$/); assert.equal(weg, 0);
});
test('Mac lange nicht erreicht: kein Ton sammelt sich mehr an, die App erfährt es einmal', async () => {
  const g = geraet(); let n = 0, weg = 0; const m = createMitschreiben({ hoere: async () => { n++; throw Object.assign(new Error('weg'), { offline: true }); }, onWeg: () => weg++, maxOffen: 20000 });
  await m.an({}); m.los(); for (let i = 0; i < 9; i++) await satz(g); assert.equal(n, 3); assert.equal(weg, 1); assert.equal(g.zu, 0, 'das Mikrofon der Aufnahme bleibt unberührt'); m.halt(); assert.equal(g.zu, 1); assert.equal(await m.fertig(), '');
});
test('Mac am Ende nicht erreicht: Der Fehler kommt an, damit die Aufnahme liegen bleibt', async () => {
  const g = geraet(), m = createMitschreiben({ hoere: async () => { throw Object.assign(new Error('weg'), { offline: true }); } });
  await m.an({}); m.los(); g.sprich(3); m.halt(); await assert.rejects(m.fertig(), e => e.offline);
});
test('Kein Ton, kein Ton-Modul oder kein AudioContext: Es geht ohne Mitschreiben weiter', async () => {
  geraet({ ton: false }); assert.equal(await createMitschreiben({ hoere: async () => '', warte: 20 }).an({}), false);
  const g = geraet({ modul: async () => { throw new Error('geht nicht'); } }); assert.equal(await createMitschreiben({ hoere: async () => '' }).an({}), false); assert.equal(g.zu, 1);
  globalThis.window = {}; const m = createMitschreiben({ hoere: async () => '' }); assert.equal(await m.an({}), false); m.los(); m.halt(); assert.equal(await m.fertig(), '');
});
test('Kopie des Bausteins: doppelte Wörter an der Schnittstelle fallen weg', () => assert.equal(fuege('Ich rufe morgen Papa', 'morgen Papa an.', true), 'Ich rufe morgen Papa an.'));
