import { defineConfig } from '@playwright/test';
import path from 'node:path';

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 45_000,
  expect: {
    timeout: 10_000
  },
  fullyParallel: false,
  workers: 1,
  reporter: 'list',
  use: {
    baseURL: 'http://127.0.0.1:4175',
    trace: 'retain-on-failure'
  },
  webServer: {
    command: 'npx vite --host 127.0.0.1 --port 4175 --no-open',
    url: 'http://127.0.0.1:4175',
    env: {
      ...process.env,
      APP_SQUARE_DATA_FILE: path.resolve(
        'test-results/app-square-e2e.json'
      ),
      APP_SQUARE_AUTO_APPROVE_SAFE: '1',
      APP_SQUARE_ADMIN_TOKEN: 'test-app-square-admin'
    },
    reuseExistingServer: !process.env.CI,
    timeout: 120_000
  }
});
