import { defineConfig, devices } from '@playwright/test'

// E1 (W5): the core flow in a real browser. Runs against demo mode (D-028), so no Supabase, API or chain is touched.
const PORT = 5175

export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'line' : 'list',
  use: { baseURL: `http://localhost:${PORT}`, locale: 'th-TH', trace: 'retain-on-failure' },
  // PW_CHANNEL=chrome uses the installed Google Chrome instead of downloading Playwright's Chromium.
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], channel: process.env.PW_CHANNEL } }],
  webServer: {
    command: `pnpm exec vite --port ${PORT} --strictPort`,
    port: PORT,
    reuseExistingServer: !process.env.CI,
    env: { VITE_DEMO_MODE: 'true', VITE_SUPABASE_URL: 'http://127.0.0.1:54321', VITE_SUPABASE_ANON_KEY: 'demo', VITE_TURNSTILE_SITE_KEY: '' },
  },
})
