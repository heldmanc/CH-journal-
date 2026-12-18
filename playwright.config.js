import { defineConfig, devices } from '@playwright/test';

const PORT = 4173;
const media = ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'];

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
    { name: 'desktop', use: { ...devices['Desktop Chrome'], launchOptions: { args: media } } }
  ],
  webServer: { command: `node tests/serve.mjs`, env: { PORT: String(PORT) }, url: `http://localhost:${PORT}/`, reuseExistingServer: !process.env.CI }
});
