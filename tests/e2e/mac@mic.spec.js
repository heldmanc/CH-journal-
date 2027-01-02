// Journal auf dem Heimserver: Der Mac hört und denkt, das Handy lädt keine Modelle (Issue #2).
import { test as base, expect, signUp, record, state, seed } from './fixtures.js';

const TEXT = 'Heute war viel los. Samstag um 15 Uhr will ich Papa anrufen.';
const SUM = 'KERNPUNKTE:\n- Der Tag war voll\nTHEMEN: Familie\nVORHABEN:\n- Samstag um 15 Uhr Papa anrufen\nNÄCHSTE SCHRITTE:\n- Mach eine Pause';
const ton = sek => { const n = Math.round(8000 * sek), b = Buffer.alloc(44 + n * 2); b.write('RIFF'); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(8000, 24); b.writeUInt32LE(16000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40); return b; };
const test = base.extend({
  mac: async ({ page }, use) => {
    const m = { heard: null, said: [], reply: null, asked: [], up: true, text: TEXT, listenStatus: 200, chat: 'ok', sent: true, listened: [], reports: [], heavy: [] };
    await page.addInitScript(() => localStorage.setItem('bujo.mockHome', '1'));
    page.on('request', r => { if (/worker\.js|web-llm|transformers|\.wasm|huggingface/.test(r.url())) m.heavy.push(r.url()); });
    await page.route('**/api/**', async r => {
      const p = new URL(r.request().url()).pathname;
      if (!m.up) return r.abort();
      if (p === '/api/status') return r.fulfill({ json: { ai: { ok: true }, voice: { ok: true } } });
      if (p === '/api/ai/listen/start') { m.starts = (m.starts || 0) + 1; return r.fulfill({ json: { ok: true } }); }
      if (p === '/api/ai/listen' && m.weg) { m.weg--; return r.abort(); }
      if (p === '/api/ai/listen') { m.listened.push(r.request().postDataBuffer().length); return m.listenStatus === 200 ? r.fulfill({ json: { text: m.heard ? m.heard.shift() || '' : m.text } }) : r.fulfill({ status: m.listenStatus, json: { error: 'Testfehler' } }); }
      if (p === '/api/ai/say') { m.said.push(r.request().postDataJSON().text); return m.noVoice ? r.fulfill({ status: 503, json: { error: 'x' } }) : r.fulfill({ contentType: 'audio/wav', body: ton(m.lang || 0.2) }); }
      if (p === '/api/ai/chat' && m.reply) { const b = r.request().postDataJSON().messages; m.asked.push(b); const t = m.reply(b); return r.fulfill({ contentType: 'application/x-ndjson', body: t.match(/[\s\S]{1,9}/g).map(c => JSON.stringify({ message: { content: c } })).join('\n') + '\n{"done":true}\n' }); }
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
test('Feedback-Blase: leere Aufnahme ergibt einen verständlichen Hinweis statt einer Browser-Meldung', async ({ page, mac }) => {
  await page.addInitScript(() => { window.MediaRecorder = class { state = 'inactive'; mimeType = 'audio/webm'; start() { this.state = 'recording'; } stop() { this.state = 'inactive'; this.ondataavailable({ data: new Blob([]) }); this.onstop(); } }; });
  await start(page); await page.getByRole('button', { name: 'Feedback geben' }).click(); const d = page.getByRole('dialog', { name: 'Was möchtest du melden?' });
  await d.getByRole('button', { name: 'Tippen und sprechen' }).click(); await d.getByRole('button', { name: 'Fertig gesprochen' }).click();
  await expect(d.getByRole('status')).toHaveText('Ich habe nichts gehört. Versuch es noch einmal.'); await expect(d.getByRole('button', { name: 'Tippen und sprechen' })).toBeEnabled(); expect(mac.listened).toEqual([]);
});

// ---- Text läuft beim Sprechen mit (home-server #407). Das Test-Mikrofon spricht 1,5 s und schweigt 3,5 s, geteilt wird ab 6 s ----
const nimmAuf = async page => { await page.click('.mic'); await expect(page.locator('#rect')).toContainText('Aufnahme läuft'); };
test('Der Text erscheint schon beim Sprechen, nach dem Stopp fehlt nur das letzte Stück', async ({ page, mac }) => {
  await page.setViewportSize({ width: 360, height: 740 }); await start(page);
  mac.heard = ['Heute war viel los.', 'Samstag um 15 Uhr will ich Papa anrufen.'];
  await nimmAuf(page); expect(mac.starts, 'Der Mac lädt das Modell beim Start der Aufnahme').toBe(1);
  await expect(page.locator('#mit')).toHaveText('Heute war viel los.', { timeout: 12000 });
  await expect(page.locator('#rect')).toContainText('Aufnahme läuft'); expect(mac.listened).toHaveLength(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(JSON.stringify(await state(page)), 'Nur im Speicher, nicht im Zustand').not.toContain('viel los');
  await page.waitForTimeout(4500); mac.chat = 'down'; await page.click('.mic');
  await expect.poll(async () => (await state(page)).entries[0]?.tmp).toBe('Heute war viel los. Samstag um 15 Uhr will ich Papa anrufen.');
  expect(mac.listened).toHaveLength(2); expect(mac.listened[1], 'Nur der Rest, nicht die ganze Aufnahme').toBeLessThan(mac.listened[0]);
  await expect(page.locator('#mit')).toHaveCount(0);
  mac.chat = 'ok'; await page.evaluate(() => window.__t.retryMac()); await done(page);
  expect(JSON.stringify(await state(page))).not.toContain('viel los'); await expect(page.locator('main')).not.toContainText('viel los'); expect(mac.reports).toEqual([]);
});
test('Verbindung bricht beim Sprechen ab: Das Stück kommt beim nächsten Versuch, nichts fehlt', async ({ page, mac }) => {
  await start(page); mac.heard = ['Heute war viel los.', 'Samstag um 15 Uhr will ich Papa anrufen.']; mac.weg = 1;
  await nimmAuf(page); await expect.poll(() => mac.weg, { timeout: 12000 }).toBe(0); await page.waitForTimeout(4500);
  await expect(page.locator('#rect')).toContainText('Aufnahme läuft'); await page.click('.mic'); await done(page);
  expect(mac.listened).toHaveLength(2); expect(mac.listened[0], 'Das erste Stück geht vollständig noch einmal raus').toBeGreaterThan(6 * 32000 * 0.9);
  await expect(page.locator('ul.todo').first()).toContainText('Papa anrufen'); expect(mac.reports).toEqual([]);
});
test('Verbindung bleibt weg: Nach dem Stopp wartet die ganze Aufnahme und wird später am Stück erkannt', async ({ page, mac }) => {
  await start(page); await nimmAuf(page); await expect(page.locator('#mit')).toHaveText(TEXT, { timeout: 12000 }); mac.up = false; await page.waitForTimeout(3500); await page.click('.mic');
  await expect(page.locator('.mini-e .note')).toContainText('folgt automatisch'); const n = mac.listened.length;
  mac.up = true; await page.evaluate(() => window.__t.retryMac()); await done(page);
  expect(mac.listened).toHaveLength(n + 1); expect(mac.listened.at(-1), 'ganze Aufnahme').toBeGreaterThan(mac.listened[0]); expect(mac.reports).toEqual([]);
});
test('Sperren, während das letzte Stück erkannt wird: kein Text bleibt im Speicher, die Aufnahme bleibt erhalten', async ({ page, mac }) => {
  await start(page); let los, offen = new Promise(r => { los = r; }), da = false;
  await page.route('**/api/ai/listen', async r => { da = true; await offen; await r.fulfill({ json: { text: TEXT } }).catch(() => {}); });
  await record(page); await expect.poll(() => da).toBe(true);
  await page.locator('[data-a=tab][data-t=set]').first().click(); await page.locator('[data-a=lock]').first().click(); await expect(page.locator('#p1, [type=password]').first()).toBeVisible();
  los(); await page.waitForTimeout(500); expect(await page.evaluate(() => JSON.stringify(window.__t.ui))).not.toContain('viel los'); expect(mac.reports).toEqual([]);
  await page.locator('[type=password]').first().fill('geheim1234'); await page.keyboard.press('Enter'); await expect(page.locator('.hero2')).toBeVisible();
  const e = (await state(page)).entries[0]; expect(e.audio).toBe(true); expect(e.tmp).toBeUndefined();
});
test('Erfundener Satz in einer Pause: Das Gesagte gilt trotzdem, ohne zweite Erkennung', async ({ page, mac }) => {
  await start(page); mac.heard = ['Samstag um 15 Uhr will ich Papa anrufen. Untertitel der Amara.org-Community'];
  await record(page); await done(page); expect(mac.listened).toHaveLength(1); await expect(page.locator('ul.todo').first()).toContainText('Papa anrufen');
});
test('Mitschreiben geht auf dem Gerät nicht: Die Aufnahme klappt trotzdem', async ({ page, mac }) => {
  await page.addInitScript(() => { AudioWorklet.prototype.addModule = async () => { throw new Error('geht nicht'); }; });
  await start(page); await record(page); await done(page); expect(mac.listened).toHaveLength(1); expect(mac.reports).toEqual([]);
});

// ---- Gesprächsmodus ----
const oeffne = async (page, mac) => { await start(page); await record(page); await done(page); mac.heard = []; mac.reply = b => b.length > 2 ? 'Verstehe. Wer merkt das als Erstes?' : 'Das klingt voll. Was war davor?'; await page.click('[data-a=talk]'); await expect(page.locator('.msgs .assistant')).toHaveCount(1); };
const knopf = page => page.locator('#sprich'), T = { timeout: 25000 };
test('Gespräch freihändig: liest vor, erkennt Pausen, antwortet satzweise, „Fertig“ beendet; nichts wird gespeichert', async ({ page, mac }) => {
  await page.setViewportSize({ width: 360, height: 740 }); await oeffne(page, mac); expect((await knopf(page).boundingBox()).height).toBeGreaterThanOrEqual(80); expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  mac.heard = ['Ein Streit wegen ZEITDRUCK', '', 'Fertig.']; await knopf(page).click();
  await expect(page.locator('.msgs .user')).toHaveText('Ein Streit wegen ZEITDRUCK', T); await expect(page.locator('.msgs .assistant')).toHaveCount(2);
  await expect(knopf(page)).toHaveText('Gespräch starten', T); // Leeres (nur Geräusch) überspringt eine Runde, „Fertig“ beendet
  expect(mac.said).toEqual(['Das klingt voll. Was war davor?', 'Verstehe. Wer merkt das als Erstes?', 'Gut, bis später.'].flatMap(x => mac.said.includes(x) ? [x] : x.split(/(?<=\.) /))); expect(mac.asked.at(-1).at(-1).content).toContain('ZEITDRUCK');
  expect(JSON.stringify(await state(page))).not.toContain('ZEITDRUCK'); expect(mac.reports).toEqual([]);
});
test('Gespräch: Antippen unterbricht, Erkenntnisse auf Zuruf, Schließen gibt das Mikrofon frei', async ({ page, mac }) => {
  await page.addInitScript(() => { const g = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices); window.spuren = []; navigator.mediaDevices.getUserMedia = async c => { const s = await g(c); window.spuren.push(...s.getTracks()); return s; }; });
  await oeffne(page, mac); mac.lang = 30; await knopf(page).click(); await expect(knopf(page)).toHaveClass('speaking'); mac.lang = 0.2; mac.heard = ['Halt das bitte fest']; mac.reply = () => '- Zeitdruck macht uns gereizt'; await knopf(page).click();
  await expect(knopf(page)).toHaveClass(/listening|hearing/); await expect.poll(async () => (await state(page)).entries[0].insight, T).toContain('gereizt'); expect(mac.said.at(-1)).toContain('bei deinem Eintrag');
  await page.click('[data-a=talk]'); await expect(page.locator('.talk')).toHaveCount(0); expect(await page.evaluate(() => spuren.length > 0 && spuren.every(t => t.readyState === 'ended'))).toBe(true);
});
test('Gespräch: Mac fällt aus → verständlicher Hinweis, kein Fehlerbericht, Antippen macht weiter', async ({ page, mac }) => {
  await oeffne(page, mac); await knopf(page).click(); await expect(knopf(page)).toHaveClass(/listening|hearing/, T); mac.up = false;
  await expect(page.locator('.sprich')).toContainText('nicht erreichbar', T); await expect(knopf(page)).toHaveText('Gespräch starten'); expect(mac.reports).toEqual([]);
  mac.up = true; await knopf(page).click(); await expect(knopf(page)).toHaveClass(/listening|hearing/, T);
});
test('Zehn Minuten Gespräch im Zeitraffer: 40 Runden ohne Hänger', async ({ page, mac }) => {
  test.setTimeout(90000); await oeffne(page, mac);
  const r = await page.evaluate(async () => { const m = await import('/sprechen.js'); let n = 0, zu = 0; const lauf = async () => { for (let i = 0; i < 4000 && zu < 40; i++) await new Promise(r => setTimeout(r, 5)); };
    let da; const N = function (c) { da = c.createGain(); da.port = {}; return da; }; const alt = [window.AudioWorkletNode, AudioWorklet.prototype.addModule]; window.AudioWorkletNode = N; AudioWorklet.prototype.addModule = async () => {};
    const g = m.createGespraech({ hoere: async () => 'Satz ' + ++n, stimme: async () => null, antworte: async () => { zu++; return zu < 40; }, onState: s => { if (s.state === 'listening') setTimeout(() => { for (let i = 0; i < 50 && g.state() !== 'thinking'; i++) da.port.onmessage({ data: new Float32Array(2400).fill(i < 10 ? 0.2 : 0) }); }); } });
    g.tippe(); await lauf(); await new Promise(r => setTimeout(r, 50)); [window.AudioWorkletNode, AudioWorklet.prototype.addModule] = alt; return { zu, n, state: g.state() }; });
  expect(r).toEqual({ zu: 40, n: 39, state: 'off' });
});
