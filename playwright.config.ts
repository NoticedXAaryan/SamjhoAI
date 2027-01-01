import { defineConfig } from '@playwright/test';

const baseURL = 'http://localhost:3000';

/** Needs PostgreSQL and LiveKit running, and a production build. See docs/development.md. */
export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  // Finding hands without a graphics chip takes most of a small machine.
  workers: process.env.CI ? 1 : 2,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL,
    screenshot: 'only-on-failure',
    trace: 'on-first-retry',
    permissions: ['camera', 'microphone', 'clipboard-read', 'clipboard-write'],
    launchOptions: { args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] },
  },
  webServer: {
    command: 'npm start',
    url: `${baseURL}/health/ready`,
    reuseExistingServer: !process.env.CI,
  },
});
