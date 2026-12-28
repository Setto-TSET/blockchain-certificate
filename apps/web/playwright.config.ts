import { defineConfig, devices } from '@playwright/test'

// E1 (W5): the core flow in a real browser. Runs against demo mode (D-028), so no Supabase, API or chain is touched.
const PORT = 5175

const server = (port: number, demo: boolean) => ({
  command: `pnpm exec vite --port ${port} --strictPort${demo ? '' : ' --bypass-lock'}`, // Vite allows one dev server per project; the second is ours too
  port,
  reuseExistingServer: !process.env.CI,
  env: { VITE_DEMO_MODE: String(demo), VITE_SUPABASE_URL: 'http://127.0.0.1:54321', VITE_SUPABASE_ANON_KEY: 'demo', VITE_TURNSTILE_SITE_KEY: '' },
})

export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'line' : 'list',
  use: { baseURL: `http://localhost:${PORT}`, locale: 'th-TH', trace: 'retain-on-failure' },
  // PW_CHANNEL=chrome uses the installed Google Chrome instead of downloading Playwright's Chromium.
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], channel: process.env.PW_CHANNEL } }],
  webServer: [
    server(PORT, true),
    // The book's sign-in and sign-up pictures need the real forms, which demo mode replaces.
    ...(process.env.RUN_BOOK ? [server(PORT + 1, false)] : []),
  ],
})
