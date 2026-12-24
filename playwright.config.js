import { defineConfig, devices } from '@playwright/test';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';

const PORT = 4173;
// Test-Mikrofon: 1,5 s „Sprechen“, dann 3,5 s Stille, immer wieder
const ton = path.join(os.tmpdir(), 'journal-mikrofon.wav');
if (!process.env.TEST_WORKER_INDEX) {
  const n = 16000 * 5, b = Buffer.alloc(44 + n * 2); b.write('RIFF'); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(16000, 24); b.writeUInt32LE(32000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < 24000; i++) b.writeInt16LE(Math.round(Math.sin(i / 16000 * 2 * Math.PI * 300) * 9000 * (0.6 + 0.4 * Math.sin(i / 16000 * 2 * Math.PI * 4))), 44 + i * 2);
  fs.writeFileSync(ton, b);
}
const media = ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--use-file-for-fake-audio-capture=' + ton];

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 45_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  workers: process.env.CI ? 2 : 4,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${PORT}/`,
    locale: 'de-DE',
    timezoneId: 'Europe/Berlin',
    permissions: ['microphone'],
    acceptDownloads: true,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure'
  },
  projects: [
    { name: 'android', use: { ...devices['Pixel 7'], launchOptions: { args: media } } },
    { name: 'desktop', use: { ...devices['Desktop Chrome'], launchOptions: { args: media } } },
    // iPhone (WebKit/Safari-Engine): nur in CI, ohne Aufnahme-Tests (WebKit hat kein Test-Mikrofon)
    ...(process.env.CI ? [{ name: 'iphone', use: { ...devices['iPhone 14'], permissions: [] }, testMatch: /(auth|plan|settings)\.spec\.js/ }] : [])
  ],
  webServer: { command: `node tests/serve.mjs`, env: { PORT: String(PORT) }, url: `http://localhost:${PORT}/`, reuseExistingServer: !process.env.CI }
});
