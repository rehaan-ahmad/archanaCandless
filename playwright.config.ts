import { defineConfig } from '@playwright/test';
import { randomBytes } from 'node:crypto';
process.env.E2E_OWNER_CODE ??= randomBytes(32).toString('hex');
export default defineConfig({
  testDir: 'tests',
  // All browser tests share one temporary catalogue.
  workers: 1,
  testMatch: '*.spec.ts',
  use: { launchOptions: { executablePath: process.env.CHROMIUM_PATH } },
  webServer: {
    command: 'npm run dev',
    url: 'http://localhost:15174',
    env: {
      E2E_OWNER_CODE: process.env.E2E_OWNER_CODE,
      E2E: 'true',
      SIMULATE_STORAGE_FULL: 'false',
    },
    timeout: 90000,
  },
});
