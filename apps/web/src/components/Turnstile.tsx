import { useEffect, useRef } from 'react'
import { attachCaptcha, captchaSiteKey, failCaptcha, offerCaptchaToken } from '../lib/captcha'

type TurnstileApi = {
  render(el: HTMLElement, opts: {
    sitekey: string
    language: string
    callback(token: string): void
    'expired-callback'(): void
    'error-callback'(): void
  }): string
  reset(id: string): void
  remove(id: string): void
}
declare global {
  interface Window { turnstile?: TurnstileApi }
}

let script: Promise<void> | undefined
function load(): Promise<void> {
  script ??= new Promise((resolve, reject) => {
    const s = document.createElement('script')
    s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
    s.async = true
    s.onload = () => resolve()
    s.onerror = () => {
      script = undefined
      reject(new Error('turnstile load failed'))
    }
    document.head.appendChild(s)
  })
  return script
}

/**
 * Cloudflare Turnstile widget feeding `lib/captcha`. Mount one per auth screen.
 * Renders nothing when VITE_TURNSTILE_SITE_KEY is unset (local dev, CAPTCHA off in Supabase).
 */
export function CaptchaWidget() {
  const box = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const sitekey = captchaSiteKey
    if (!sitekey) return
    let gone = false
    let id: string | undefined
    // Attach now so a fast submit waits for the first token instead of going out without one.
    attachCaptcha({ reset: () => { if (id) window.turnstile?.reset(id) } })
    load()
      .then(() => {
        const api = window.turnstile
        if (gone || !box.current || !api) return
        id = api.render(box.current, {
          sitekey,
          language: 'th',
          callback: offerCaptchaToken,
          'expired-callback': () => offerCaptchaToken(undefined),
          'error-callback': failCaptcha,
        })
      })
      .catch(failCaptcha)
    return () => {
      gone = true
      attachCaptcha(null)
      if (id) window.turnstile?.remove(id)
    }
  }, [])

  return captchaSiteKey ? <div ref={box} className="min-h-[65px]" /> : null
}
