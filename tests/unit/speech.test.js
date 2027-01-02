// Erkennt typische „Halluzinationen“ der Spracherkennung (Whisper erfindet bei Stille Sätze)
// und zu leise Aufnahmen, damit daraus keine falschen Aufgaben entstehen.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { isHallucination, hatSprache, isSilent } from '../../lib.js';

describe('isHallucination', () => {
  for (const t of ['Untertitel im Auftrag des ZDF, 2020', 'Untertitelung des ZDF für funk, 2017', 'Vielen Dank fürs Zuschauen!', 'Thanks for watching!', 'Voice passed by Audio', '[Musik]', '(Stille)', '...', 'Amara.org-Community', 'Bis zum nächsten Mal.', '']) {
    test(`verwirft ${JSON.stringify(t)}`, () => assert.equal(isHallucination(t), true));
  }
  for (const t of ['Ich muss morgen Papa anrufen.', 'Heute war viel los, und ich will am Samstag einkaufen.', 'Danke, das war ein guter Tag.']) {
    test(`behält ${JSON.stringify(t)}`, () => assert.equal(isHallucination(t), false));
  }
});

describe('isSilent', () => {
  const sine = (amp, n = 16000) => Float32Array.from({ length: n }, (_, i) => amp * Math.sin(i / 8));
  test('Stille', () => assert.equal(isSilent(new Float32Array(16000)), true));
  test('sehr leises Rauschen', () => assert.equal(isSilent(sine(0.002)), true));
  test('normale Sprache', () => assert.equal(isSilent(sine(0.2)), false));
  test('leise, aber hörbar', () => assert.equal(isSilent(sine(0.03)), false));
});
test('hatSprache: Ein erfundener Satz verwirft nicht, was wirklich gesagt wurde', () => {
  assert.equal(hatSprache('Ich rufe Papa an. Untertitel der Amara.org-Community'), true); assert.equal(hatSprache('Untertitel der Amara.org-Community'), false); assert.equal(hatSprache(''), false); assert.equal(hatSprache('Untertitelung. BR 2018'), false); assert.equal(hatSprache('Untertitel von Dr. Meier'), false); assert.equal(hatSprache('Papa anrufen.'), true); assert.equal(hatSprache('Ohne Punkt am Ende'), true);
});
