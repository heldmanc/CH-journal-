// Regression zu Issue #1: Fehler wurden als „[object Object]“ protokolliert.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { errText } from '../../lib.js';

test('Error-Objekt', () => assert.equal(errText(new Error('kaputt')), 'kaputt'));
test('Objekt mit message', () => assert.equal(errText({ message: 'GPU verloren', code: 3 }), 'GPU verloren'));
test('Objekt ohne message wird lesbar', () => assert.equal(errText({ code: 'OOM', detail: 'zu wenig Speicher' }), '{"code":"OOM","detail":"zu wenig Speicher"}'));
test('DOMException-artig: name zählt mit', () => assert.equal(errText({ name: 'AbortError', message: 'abgebrochen' }), 'AbortError: abgebrochen'));
test('Text', () => assert.equal(errText('Zeitüberschreitung'), 'Zeitüberschreitung'));
test('leer', () => assert.equal(errText(null), 'unbekannter Fehler'));
test('nie „[object Object]“', () => assert.doesNotMatch(errText(Object.create(null)), /object Object/));
test('kreisförmige Objekte stürzen nicht ab', () => { const o = { a: 1 }; o.self = o; assert.match(errText(o), /a/); });
