import { defineConfig } from '@playwright/test';
export default defineConfig({
  // Keep browser-runner flakiness visible as a retry, never skip a test; a
  // persistent failure still blocks CI. Local QA runs remain retry-free.
  retries:process.env.CI?1:0,
  testDir:'./e2e', use: { baseURL:'http://127.0.0.1:4173', headless:true, launchOptions:process.env.CHROMIUM_PATH ? { executablePath:process.env.CHROMIUM_PATH } : {} },
  webServer: { command:'npm run preview -- --port 4173 --host 127.0.0.1',url:'http://127.0.0.1:4173',reuseExistingServer:!process.env.CI },
});
