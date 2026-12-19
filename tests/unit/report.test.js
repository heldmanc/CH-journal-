// Fehlerbericht als vorausgefülltes GitHub-Issue (kein Server, kein Token, nichts passiert ohne Tippen).
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { issueUrl, VERSION } from '../../lib.js';

describe('issueUrl', () => {
  const u = new URL(issueUrl('heldmanc/CH-journal-', 'Diagnose: Absturz', 'Zeile 1\nZeile & 2'));
  test('zeigt auf das neue Issue im richtigen Repo', () => assert.equal(u.origin + u.pathname, 'https://github.com/heldmanc/CH-journal-/issues/new'));
  test('Titel, Text und Label', () => { assert.equal(u.searchParams.get('title'), 'Diagnose: Absturz'); assert.equal(u.searchParams.get('body'), 'Zeile 1\nZeile & 2'); assert.equal(u.searchParams.get('labels'), 'diagnose'); });
  test('langer Text wird gekürzt (URL-Grenze)', () => assert.ok(issueUrl('a/b', 't', 'x'.repeat(20000)).length < 8000));
});

describe('Version', () => {
  test('App-Version passt zum Cache-Namen im Service Worker', () => {
    const sw = readFileSync(new URL('../../sw.js', import.meta.url), 'utf8');
    assert.match(sw, new RegExp(`const V = 'bujo-app-${VERSION}'`));
  });
});
