/**
 * One Turnstile token per Supabase Auth request (D-024). The mounted <CaptchaWidget /> feeds tokens in;
 * authService takes one per call. Tokens are single-use, so taking one resets the widget for the next call
 * (e.g. password login followed by the email-code send).
 */
type Widget = { reset(): void }
type Waiter = (token: string | undefined) => void

const WAIT_MS = 30_000
let widget: Widget | null = null
let token: string | undefined
let waiters: Waiter[] = []

export const captchaSiteKey: string | undefined = import.meta.env.VITE_TURNSTILE_SITE_KEY

export function attachCaptcha(w: Widget | null): void {
  widget = w
  token = undefined
  if (!w) flush(undefined)
}

export function offerCaptchaToken(t: string | undefined): void {
  if (t === undefined) {
    token = undefined
    return
  }
  const next = waiters.shift()
  if (next) {
    next(t)
    widget?.reset()
  } else {
    token = t
  }
}

export function failCaptcha(): void {
  token = undefined
  flush(undefined)
}

function flush(t: string | undefined): void {
  const all = waiters
  waiters = []
  all.forEach((w) => w(t))
}

/** Resolves undefined when CAPTCHA is off (no site key) or no widget is mounted; Supabase then decides. */
export function takeCaptcha(): Promise<string | undefined> {
  if (!captchaSiteKey || !widget) return Promise.resolve(undefined)
  if (token) {
    const t = token
    token = undefined
    widget.reset()
    return Promise.resolve(t)
  }
  return new Promise((resolve) => {
    const done: Waiter = (t) => {
      clearTimeout(timer)
      resolve(t)
    }
    const timer = setTimeout(() => {
      waiters = waiters.filter((w) => w !== done)
      resolve(undefined)
    }, WAIT_MS)
    waiters.push(done)
  })
}
