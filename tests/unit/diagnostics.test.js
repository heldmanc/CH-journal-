import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { createDiagnostics, issueUrl, crashMarker } from '../../src/diagnostics.js';

const mem = () => { const m = new Map(); return { getItem: k => m.has(k) ? m.get(k) : null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; };

describe('Diagnose-Standard', () => {
  test('issueUrl zeigt auf neues Issue mit Label', () => {
    const u = new URL(issueUrl('heldmanc/App', 'Diagnose v1: x', 'a & b'));
    assert.equal(u.pathname, '/heldmanc/App/issues/new');
    assert.equal(u.searchParams.get('labels'), 'diagnose');
    assert.equal(u.searchParams.get('body'), 'a & b');
  });
  test('langer Bericht wird gekürzt', () => assert.ok(issueUrl('a/b', 't', 'x'.repeat(20000)).length < 8000));
  test('Fehler werden gezählt, gemeldet, begrenzt', () => {
    const s = mem(), d = createDiagnostics({ repo: 'a/b', version: 'v1', storage: s, key: 't', max: 3 });
    assert.equal(d.pending(), false);
    d.logErr('Laden', new Error('kaputt'));
    assert.equal(d.pending(), true);
    d.markReported();
    assert.equal(d.pending(), false);
    for (let i = 0; i < 5; i++) d.logErr('X', 'e' + i);
    assert.equal(d.errors.length, 3);
    assert.equal(createDiagnostics({ repo: 'a/b', version: 'v1', storage: s, key: 't' }).errors.length, 3, 'überlebt Neustart');
  });
  test('Text enthält Version, Zusatzinfos und Fehler', () => {
    const d = createDiagnostics({ repo: 'a/b', version: 'v7', storage: mem(), info: () => ['Modell: klein'] });
    d.logErr('Sync', 'Timeout');
    const t = d.text();
    assert.match(t, /Version: v7/); assert.match(t, /Modell: klein/); assert.match(t, /Sync: Timeout/);
    assert.match(new URL(d.reportUrl()).searchParams.get('title'), /^Diagnose v7: /);
  });
  test('Absturz-Merker', () => {
    const s = mem();
    crashMarker('llm', s).set('gross');
    const next = crashMarker('llm', s);
    assert.equal(next.found, 'gross');
    assert.equal(crashMarker('llm', s).found, null);
  });
});
