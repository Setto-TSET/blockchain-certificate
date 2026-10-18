import { afterEach, describe, expect, it, vi } from 'vitest'

async function demoWith(env: Record<string, string>) {
  vi.resetModules()
  for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v)
  return (await import('./demo')).DEMO
}

describe('demo mode lock (D-028)', () => {
  afterEach(() => vi.unstubAllEnvs())
  it('off unless VITE_DEMO_MODE is exactly "true"', async () => {
    expect(await demoWith({ VITE_DEMO_MODE: '', VITE_VERCEL_ENV: 'preview' })).toBe(false)
    expect(await demoWith({ VITE_DEMO_MODE: '1', VITE_VERCEL_ENV: 'preview' })).toBe(false)
  })
  it('always off on a Vercel production build, even if the flag is set', async () => {
    expect(await demoWith({ VITE_DEMO_MODE: 'true', VITE_VERCEL_ENV: 'production' })).toBe(false)
  })
  it('on for preview and local dev when the flag is set', async () => {
    expect(await demoWith({ VITE_DEMO_MODE: 'true', VITE_VERCEL_ENV: 'preview' })).toBe(true)
    expect(await demoWith({ VITE_DEMO_MODE: 'true', VITE_VERCEL_ENV: '' })).toBe(true)
  })
})
