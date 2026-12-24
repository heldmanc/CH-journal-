import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createEar, saetze, sprechbar, to16k } from '../../sprechen.js';

test('Pausen-Erkennung: Sprechen, kurze Denkpause, Ende; Husten zählt nicht, lange Stille pausiert', () => {
  const lauf = (o, ...teile) => { const e = createEar(o), r = []; for (const [level, ms] of teile) for (let t = 0; t < ms; t += 50) { const x = e.push(level, 50); if (x) r.push(x); } return r; };
  assert.deepEqual(lauf({}, [0.004, 500], [0.1, 1000], [0.004, 1000], [0.1, 500]), ['start'], 'eine Sekunde Nachdenken beendet nichts');
  assert.deepEqual(lauf({}, [0.1, 600], [0.004, 1600]), ['start', 'end']); assert.deepEqual(lauf({}, [0.1, 100], [0.004, 2000]), []); assert.equal(lauf({ patience: 3000 }, [0.004, 3000])[0], 'idle');
});
test('Sätze einzeln vorlesen, ohne an Abkürzungen und Daten zu brechen', () => {
  assert.deepEqual(saetze('Das klingt anstrengend. Was war davor? Und da'), [['Das klingt anstrengend.', 'Was war davor?'], 'Und da']);
  assert.deepEqual(saetze('Wir treffen uns am 3. Januar wieder')[0], []); assert.deepEqual(saetze('Noch offen'), [[], 'Noch offen']);
  assert.equal(sprechbar('- **Wer** reagiert\n- wie?'), 'Wer reagiert wie?');
});
test('Ton wird auf 16 kHz umgerechnet und nicht übersteuert', () => { const o = to16k([new Float32Array(48000).fill(2)], 48000); assert.equal(o.length, 16000); assert.equal(o[5], 32767); });
