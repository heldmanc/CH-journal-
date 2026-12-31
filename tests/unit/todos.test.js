// Automatische To-do-Erkennung aus gesprochenem Text (ohne KI, sofort nach der Aufnahme).
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { extractTodos, sameTodo } from '../../lib.js';

describe('extractTodos', () => {
  const cases = [
    ['Heute war viel los. Samstag um 15 Uhr will ich Papa anrufen und mit Philipp das QA2-Thema klären.', ['Samstag um 15 Uhr Papa anrufen', 'Mit Philipp das QA2-Thema klären']],
    ['Ich muss noch Milch kaufen.', ['Milch kaufen']],
    ['Nicht vergessen: Steuererklärung abgeben.', ['Steuererklärung abgeben']],
    ['To-do: Zahnarzt anrufen, Auto waschen und Blumen gießen', ['Zahnarzt anrufen', 'Auto waschen', 'Blumen gießen']],
    ['Morgen um 9 Uhr muss ich zum Arzt.', ['Morgen um 9 Uhr zum Arzt']],
    ['Ich muss Papa und Mama anrufen.', ['Papa und Mama anrufen']],
    ['Am Samstag will ich einkaufen und danach die Wohnung putzen.', ['Am Samstag einkaufen', 'Die Wohnung putzen']],
    ['Ähm, also ich sollte unbedingt mal die Rechnung bezahlen!', ['Die Rechnung bezahlen']],
    ['Ich möchte nächste Woche einen Termin beim Friseur ausmachen.', ['Nächste Woche einen Termin beim Friseur ausmachen']],
    ['Denk dran, das Paket abzuholen.', ['Das Paket abholen']],
  ];
  for (const [txt, want] of cases) test(txt, () => assert.deepEqual(extractTodos(txt), want));

  const none = [
    'Heute war ich beim Sport und es war super.',
    'Ich wollte eigentlich laufen gehen.',
    'Ich will nicht mehr so viel arbeiten.',
    'Ich muss sagen, das war ein toller Abend.',
    'Ich musste lange warten.',
    ''
  ];
  for (const txt of none) test(`keine Aufgabe: ${JSON.stringify(txt)}`, () => assert.deepEqual(extractTodos(txt), []));

  test('keine doppelten Aufgaben', () => assert.deepEqual(extractTodos('Ich muss Milch kaufen. Ich muss Milch kaufen.'), ['Milch kaufen']));
  test('lange Sätze werden gekürzt', () => assert.ok(extractTodos('Ich muss ' + 'sehr '.repeat(60) + 'viel einkaufen.')[0].length <= 121));
});

describe('sameTodo', () => {
  test('gleiche Aufgabe, andere Formulierung', () => assert.ok(sameTodo('Samstag um 15 Uhr will ich Papa anrufen', 'Samstag um 15 Uhr Papa anrufen')));
  test('Groß-/Kleinschreibung und Umlaute', () => assert.ok(sameTodo('mit Philipp das QA2-Thema klären', 'Mit Philipp QA2-Thema klaeren')));
  test('verschiedene Aufgaben', () => assert.ok(!sameTodo('Papa anrufen', 'Milch kaufen')));
  test('ähnliches Verb, anderes Objekt', () => assert.ok(!sameTodo('Papa anrufen', 'Zahnarzt anrufen')));
});

describe('extractTodos: Aufgaben ohne „ich muss“ (Stichpunkt-Stil)', () => {
  const cases = [
    ['Morgen Zahnarzt anrufen.', ['Morgen Zahnarzt anrufen']],
    ['Einkaufen, Papa anrufen und die Steuer machen.', ['Einkaufen', 'Papa anrufen', 'Die Steuer machen']],
    ['Wir wollen am Sonntag grillen und Holz kaufen.', ['Am Sonntag grillen', 'Holz kaufen']],
    ['Ich gehe morgen einkaufen.', ['Morgen einkaufen']],
    ['Erstens Rechnung bezahlen, zweitens Wohnung putzen.', ['Rechnung bezahlen', 'Wohnung putzen']],
    ['Dann noch die Präsentation für Montag vorbereiten.', ['Die Präsentation für Montag vorbereiten']]
  ];
  for (const [txt, want] of cases) test(txt, () => assert.deepEqual(extractTodos(txt), want));

  const none = [
    'Heute habe ich Papa angerufen.',
    'Ich war mit Anna essen.',
    'Wir sind lange spazieren gegangen.',
    'Ich konnte nicht schlafen.',
    'Gestern hatte ich keine Lust zu lesen.'
  ];
  for (const txt of none) test(`keine Aufgabe: ${txt}`, () => assert.deepEqual(extractTodos(txt), []));
});

// Die Spracherkennung setzt bei kurzen Pausen Kommas. Daraus darf die App kein „und“ machen.
test('Kommas aus Sprechpausen zerreißen kein Vorhaben und werden kein „und“', () => {
  for (const t of ['Bananen essen und Apfel essen', 'Bananen, essen und Apfel, essen.', 'Bananen und essen und Apfel und essen', 'Bananen, Essen, Apfel, Essen.', 'Bananen und Essen, Apfel und Essen.']) assert.deepEqual(extractTodos(t), ['Bananen essen', 'Apfel essen'], t);
  assert.deepEqual(extractTodos('Ich muss Milch, kaufen'), ['Milch kaufen']);
});
test('Aufzählungen bleiben, wie sie gesagt wurden', () => {
  assert.deepEqual(extractTodos('Ich muss Bananen, Äpfel und Milch kaufen'), ['Bananen, Äpfel und Milch kaufen']);
  assert.deepEqual(extractTodos('Ich will Kino und Essen planen'), ['Kino und Essen planen']);
  assert.deepEqual(extractTodos('Ich muss Milch und frisches Brot kaufen'), ['Milch und frisches Brot kaufen']);
  assert.deepEqual(extractTodos('Morgen Mama anrufen, Brot kaufen und Müll rausbringen'), ['Morgen Mama anrufen', 'Brot kaufen', 'Müll rausbringen']);
});
