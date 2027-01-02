// Die App heißt „Retreat“ (home-server #424). Kennungen für Daten, Anmeldung und Sicherung bleiben die alten.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const lies = f => readFileSync(new URL('../../' + f, import.meta.url), 'utf8');
test('Titel und Name auf dem Home-Bildschirm zeigen „Retreat“', () => {
  const m = JSON.parse(lies('manifest.webmanifest')), h = lies('index.html');
  assert.deepEqual([m.name, m.short_name], ['Retreat', 'Retreat']);
  assert.match(h, /<title>Retreat<\/title>/); assert.match(h, /apple-mobile-web-app-title" content="Retreat"/); assert.match(h, /Retreat wird geladen/);
});
test('Adresse, Sicherung und Anmeldung bleiben unverändert', () => {
  const m = JSON.parse(lies('manifest.webmanifest')), a = lies('app.js');
  assert.deepEqual([m.id, m.start_url, m.scope], [undefined, './', './']);
  assert.match(a, /format: 'bullet-journal-backup'/); assert.match(a, /b\.format !== 'bullet-journal-backup'/); assert.match(a, /encode\('bullet-journal-prf-v1-salt-000000'\)/); assert.match(a, /rp: \{ name: 'Bullet Journal', id: location\.hostname \}/);
});
