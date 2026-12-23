// Journal auf dem Heimserver: Der Mac hört und denkt, das Handy lädt keine Modelle (Issue #2).
import { test as base, expect, signUp, record, state, seed } from './fixtures.js';

const TEXT = 'Heute war viel los. Samstag um 15 Uhr will ich Papa anrufen.';
const SUM = 'KERNPUNKTE:\n- Der Tag war voll\nTHEMEN: Familie\nVORHABEN:\n- Samstag um 15 Uhr Papa anrufen\nNÄCHSTE SCHRITTE:\n- Mach eine Pause';
const test = base.extend({
  mac: async ({ page }, use) => {
    const m = { up: true, text: TEXT, listenStatus: 200, chat: 'ok', sent: true, listened: [], reports: [], heavy: [] };
    await page.addInitScript(() => localStorage.setItem('bujo.mockHome', '1'));
    page.on('request', r => { if (/worker\.js|web-llm|transformers|\.wasm|huggingface/.test(r.url())) m.heavy.push(r.url()); });
    await page.route('**/api/**', async r => {
      const p = new URL(r.request().url()).pathname;
      if (!m.up) return r.abort();
      if (p === '/api/status') return r.fulfill({ json: { ai: { ok: true }, voice: { ok: true } } });
      if (p === '/api/ai/listen') { m.listened.push(r.request().postDataBuffer().length); return m.listenStatus === 200 ? r.fulfill({ json: { text: m.text } }) : r.fulfill({ status: m.listenStatus, json: { error: 'Testfehler' } }); }
      if (p === '/api/ai/chat') { if (m.chat === 'down') return r.abort(); const l = SUM.match(/[\s\S]{1,20}/g).map(c => JSON.stringify({ message: { content: c } })); return r.fulfill({ contentType: 'application/x-ndjson', body: l.join('\n') + '\n' + (m.chat === 'cut' ? '' : '{"done":true}\n') }); }
      if (p === '/api/report') { m.reports.push(r.request().postDataJSON()); return r.fulfill({ json: { sent: m.sent } }); }
    });
    await use(m);
    expect(m.heavy, 'Das Handy darf keine Modelle laden').toEqual([]);
  }
});
const start = async page => { await signUp(page, { waitAI: false }); };
const done = page => expect(page.locator('.pipe li', { hasText: 'Zwischenspeicher gelöscht' }).first()).toBeVisible({ timeout: 15000 });

test('Sprachnotiz: Mac erkennt und fasst zusammen, das Handy lädt kein Modell', async ({ page, mac }) => {
  await start(page);
  await record(page);
  await done(page);
  const e = (await state(page)).entries[0];
  expect(e.points).toEqual(['Der Tag war voll']); expect(e.tmp).toBeUndefined(); expect(e.err).toBeUndefined();
  expect(mac.listened).toHaveLength(1); expect(mac.listened[0]).toBeGreaterThan(30000);
  await expect(page.locator('ul.todo').first()).toContainText('Papa anrufen');
  expect(mac.reports).toEqual([]);
});
test('Mac schläft: Aufnahme bleibt, wird später automatisch ausgewertet und gilt nicht als Fehler', async ({ page, mac }) => {
  await start(page);
  mac.up = false;
  await record(page);
  await expect(page.locator('.mini-e .note')).toContainText('folgt automatisch');
  let e = (await state(page)).entries[0]; expect(e.audio).toBe(true); expect(e.mac).toBe(true);
  await page.reload();
  await expect(page.locator('.mini-e .note')).toContainText('folgt automatisch');
  mac.up = true;
  await page.evaluate(() => window.__t.retryMac());
  await expect.poll(async () => (await state(page)).entries[0].points?.length).toBe(1);
  e = (await state(page)).entries[0]; expect(e.mac).toBeUndefined(); expect(e.err).toBeUndefined();
  await expect(page.locator('#reportask')).toHaveCount(0); expect(mac.reports).toEqual([]);
});
for (const chat of ['down', 'cut']) test(`Mac fällt beim Zusammenfassen aus (${chat}): Text bleibt verschlüsselt liegen, nichts geht verloren`, async ({ page, mac }) => {
  await start(page);
  mac.chat = chat;
  await record(page);
  await expect(page.locator('.mini-e .note')).toContainText('folgt automatisch');
  expect((await state(page)).entries[0].tmp).toBe(TEXT);
  mac.chat = 'ok';
  await page.evaluate(() => window.__t.retryMac());
  await expect.poll(async () => (await state(page)).entries[0].points?.length).toBe(1);
  expect((await state(page)).entries[0].tmp).toBeUndefined();
  expect(mac.listened).toHaveLength(1);
  expect((await state(page)).todos).toHaveLength(1);
});
test('Echter Fehler wird automatisch gemeldet, ohne Inhalte und ohne Nachfrage', async ({ page, mac }) => {
  await start(page);
  await seed(page, "S.entries.push({ id: 'x', date: '2026-01-01', ts: 1, points: ['GEHEIMNIS'] })");
  mac.listenStatus = 400;
  await record(page);
  await expect.poll(() => mac.reports.length).toBe(1);
  expect(mac.reports[0].title).toMatch(/^Diagnose v\d+: Spracherkennung: Testfehler/);
  expect(JSON.stringify(mac.reports)).not.toContain('GEHEIMNIS');
  await expect(page.locator('#reportask')).toHaveCount(0);
});
test('Automatische Meldung klappt nicht: Die App fragt wie bisher', async ({ page, mac }) => {
  await start(page);
  mac.listenStatus = 400; mac.sent = false;
  await record(page);
  await expect.poll(() => mac.reports.length).toBe(1);
  await expect(page.locator('#reportask')).toBeVisible();
});
test('Stille wird angezeigt, aber nicht gemeldet', async ({ page, mac }) => {
  await start(page);
  mac.text = '';
  await record(page);
  await expect(page.locator('.mini-e .note')).toContainText('Keine Sprache erkannt');
  await page.waitForTimeout(3000); expect(mac.reports).toEqual([]);
});
test('Einstellungen nennen den Mac und bieten keine Handy-Modelle an', async ({ page, mac }) => {
  await start(page);
  await page.locator('[data-a=tab][data-t=set]').first().click();
  await expect(page.locator('main')).toContainText('Sie läuft auf deinem Mac');
  await expect(page.locator('input[name=model]')).toHaveCount(0);
});
test('Feedback-Blase: verdeckt die Navigation nicht, schickt keine Einträge mit', async ({ page, mac }) => {
  const got = []; await page.route('**/api/feedback', r => { got.push(r.request().postDataJSON()); return r.fulfill({ json: { saved: true } }); });
  await start(page);
  await seed(page, "S.entries.push({ id: 'x', date: '2026-01-01', ts: 1, points: ['GEHEIMNIS'] })");
  const bubble = page.getByRole('button', { name: 'Feedback geben' }), b = await bubble.boundingBox();
  for (const t of await page.locator('nav.bottom button').all()) if (await t.isVisible()) expect((await t.boundingBox()).y).toBeGreaterThanOrEqual(b.y + b.height);
  await bubble.click(); await page.getByLabel('Deine Meldung').fill('Dunkler Modus wäre schön'); await page.getByRole('button', { name: 'Absenden' }).click();
  await expect.poll(() => got.length).toBe(1);
  expect(got[0]).toMatchObject({ app: 'journal', kind: 'idee', text: 'Dunkler Modus wäre schön' }); expect(JSON.stringify(got)).not.toContain('GEHEIMNIS');
  await expect(page.getByRole('dialog', { name: 'Was möchtest du melden?' })).toBeHidden(); await page.locator('[data-a=tab][data-t=set]').first().click(); await page.locator('[data-a=lock]').first().click(); await expect(bubble).toBeHidden();
});
