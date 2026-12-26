import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: 'tests',
  testMatch: '*.spec.ts',
  use: { launchOptions: { executablePath: process.env.CHROMIUM_PATH } },
  webServer: {
    command: 'npm run dev',
    url: 'http://localhost:5174',
    env: { SIMULATE_STORAGE_FULL: 'true' },
    timeout: 90000,
  },
});
