import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: 'tests',
  testMatch: '*.spec.ts',
  use: { launchOptions: { executablePath: process.env.CHROMIUM_PATH } },
  webServer: {
    command: 'npm run dev',
    url: 'http://localhost:15174',
    env: { E2E: 'true', SIMULATE_STORAGE_FULL: 'true' },
    timeout: 90000,
  },
});
