import { afterEach, describe, expect, it, vi } from 'vitest'

async function load(siteKey: string | undefined) {
  vi.resetModules()
  vi.stubEnv('VITE_TURNSTILE_SITE_KEY', siteKey ?? '')
  return import('./captcha')
}

describe('captcha', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.useRealTimers()
  })

  it('resolves undefined when CAPTCHA is off', async () => {
    const c = await load(undefined)
    c.attachCaptcha({ reset: vi.fn() })
    await expect(c.takeCaptcha()).resolves.toBeUndefined()
  })

  it('hands out a ready token once and resets the widget for the next call', async () => {
    const c = await load('site')
    const reset = vi.fn()
    c.attachCaptcha({ reset })
    c.offerCaptchaToken('t1')
    await expect(c.takeCaptcha()).resolves.toBe('t1')
    expect(reset).toHaveBeenCalledTimes(1)
    const second = c.takeCaptcha() // password login done, email-code send waits for the fresh token
    c.offerCaptchaToken('t2')
    await expect(second).resolves.toBe('t2')
  })

  it('takeCaptchaWhenReady waits for a widget that mounts after the call', async () => {
    const c = await load('site')
    const p = c.takeCaptchaWhenReady()
    c.attachCaptcha({ reset: vi.fn() })
    c.offerCaptchaToken('late')
    await expect(p).resolves.toBe('late')
  })

  it('takeCaptchaWhenReady survives the widget remounting while it waits', async () => {
    const c = await load('site')
    c.attachCaptcha({ reset: vi.fn() })
    const p = c.takeCaptchaWhenReady()
    await Promise.resolve()
    c.attachCaptcha(null) // StrictMode cleanup hands waiters undefined
    c.attachCaptcha({ reset: vi.fn() })
    await new Promise((r) => setTimeout(r, 0))
    c.offerCaptchaToken('after-remount')
    await expect(p).resolves.toBe('after-remount')
  })

  it('a page that is gone does not take the first token of the next widget', async () => {
    const c = await load('site')
    c.attachCaptcha({ reset: vi.fn() })
    let gone = false
    const old = c.takeCaptchaWhenReady(() => gone)
    await Promise.resolve()
    gone = true
    c.attachCaptcha(null)
    await new Promise((r) => setTimeout(r, 0))
    c.attachCaptcha({ reset: vi.fn() })
    await expect(old).resolves.toBeUndefined()
    c.offerCaptchaToken('fresh')
    await expect(c.takeCaptcha()).resolves.toBe('fresh')
  })

  it('takeCaptchaWhenReady does not wait when CAPTCHA is off', async () => {
    const c = await load(undefined)
    await expect(c.takeCaptchaWhenReady()).resolves.toBeUndefined()
  })

  it('an expired token is not reused', async () => {
    const c = await load('site')
    c.attachCaptcha({ reset: vi.fn() })
    c.offerCaptchaToken('old')
    c.offerCaptchaToken(undefined)
    const p = c.takeCaptcha()
    c.offerCaptchaToken('new')
    await expect(p).resolves.toBe('new')
  })

  it('widget error or unmount releases waiters with undefined', async () => {
    const c = await load('site')
    c.attachCaptcha({ reset: vi.fn() })
    const p = c.takeCaptcha()
    c.failCaptcha()
    await expect(p).resolves.toBeUndefined()
    const q = c.takeCaptcha()
    c.attachCaptcha(null)
    await expect(q).resolves.toBeUndefined()
  })

  it('gives up after 30 seconds without a token', async () => {
    vi.useFakeTimers()
    const c = await load('site')
    c.attachCaptcha({ reset: vi.fn() })
    const p = c.takeCaptcha()
    await vi.advanceTimersByTimeAsync(30_000)
    await expect(p).resolves.toBeUndefined()
  })
})
