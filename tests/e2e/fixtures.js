// Gemeinsame Test-Bausteine. Jeder Test startet mit leerem Browser-Speicher,
// simulierter lokaler KI (nur auf localhost aktiv) und schlägt fehl, sobald ein JavaScript-Fehler auftritt.
import { test as base, expect } from '@playwright/test';

const IGNORED = /No available adapters|favicon|Failed to load resource/;

export const test = base.extend({
  page: async ({ page }, use) => {
    await page.addInitScript(() => localStorage.setItem('bujo.mockAI', '1'));
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error' && !IGNORED.test(m.text())) errors.push(m.text()); });
    await use(page);
    expect(errors, 'Keine JavaScript-Fehler im Browser').toEqual([]);
  }
});
export { expect };

export const USER = 'christian', PW = 'geheim1234';

/** Neues Konto anlegen und die einmalige Einrichtung abschließen. */
export async function signUp(page, { user = USER, pw = PW, waitAI = true } = {}) {
  await page.goto('/');
  await page.fill('#un', user);
  await page.fill('#p1', pw);
  await page.fill('#p2', pw);
  await page.click('form[data-f=create] .btn');
  await page.click('[data-a=setupgo]');
  await expect(page.locator('.hero2')).toBeVisible();
  if (waitAI) await expect(page.locator('.toast')).toContainText('bereit');
}

/** Sprachnotiz aufnehmen (falsches Mikrofon von Chromium). dialog: beenden per Doppeltipp. */
export async function record(page, { ms = 2200, dialog = false } = {}) {
  await page.click('.mic');
  await expect(page.locator('#rect')).toContainText('Aufnahme läuft');
  await page.waitForTimeout(ms);
  if (dialog) await page.dblclick('.mic'); else await page.click('.mic');
}

/** Warten, bis die Auswertung der letzten Aufnahme fertig ist (Zusammenfassung oder kein Sprachmodell). */
export async function processed(page) {
  await expect(page.locator('.pipe li', { hasText: /Zwischenspeicher gelöscht|Überarbeitet|fehlgeschlagen|braucht WebGPU/ }).first()).toBeVisible({ timeout: 15000 });
}

/** Aktuellen (entschlüsselten) App-Zustand lesen — nur auf localhost verfügbar. */
export const state = page => page.evaluate(() => JSON.parse(JSON.stringify(window.__t.S)));

/** Zustand direkt setzen (JavaScript-Code mit Zugriff auf S), um Ansichten gezielt zu prüfen. */
export const seed = (page, code) => page.evaluate(c => { const t = window.__t; t.mut(() => new Function('S', c)(t.S)); }, code);

export const todayKey = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

export async function gotoTab(page, t) {
  const sel = t === 'set' ? '[data-a=tab][data-t=set]' : `[data-a=tab][data-t=${t}]:visible`;
  await page.locator(sel).first().click();
}
