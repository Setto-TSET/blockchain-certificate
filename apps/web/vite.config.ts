import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  envDir: '../..',
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}'], // e2e/ belongs to Playwright
    setupFiles: ['./src/test/setup.ts'],
    css: false,
    // Tests must not depend on a developer's root .env.local (e.g. a Turnstile test key turns CAPTCHA on).
    env: { VITE_TURNSTILE_SITE_KEY: '', VITE_DEMO_MODE: '', VITE_TEST_OTP_BYPASS: '' },
  },
})
