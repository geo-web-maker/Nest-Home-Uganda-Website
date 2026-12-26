/** Practice tour walker. Build the app first. PRACTICE_APP=nurse walks the nurse build. */
import { defineConfig, devices } from '@playwright/test';

const nurse = process.env.PRACTICE_APP === 'nurse';
const PORT = nurse ? 4181 : 4180;

export default defineConfig({
  testDir: './e2e',
  testMatch: 'practice-tours.spec.ts',
  fullyParallel: true,
  workers: 3,
  reporter: [['list'], ['html', { open: 'never', outputFolder: `practice-report/${nurse ? 'nurse' : 'admin'}` }]],
  use: { baseURL: `http://127.0.0.1:${PORT}`, serviceWorkers: 'block', trace: 'retain-on-failure' },
  projects: [
    { name: 'desktop-chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'phone-chromium', use: { ...devices['Pixel 7'] } },
    { name: 'ipad-webkit', use: { ...devices['iPad (gen 7)'] } },
    { name: 'iphone-webkit', use: { ...devices['iPhone 13'] } },
  ],
  webServer: {
    command: `node e2e/static-server.mjs ${nurse ? '../nurse/dist' : 'dist'} ${PORT}`,
    url: `http://127.0.0.1:${PORT}`,
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
