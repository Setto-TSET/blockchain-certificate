import { useEffect, useRef } from 'react'

type TurnstileApi = {
  render(el: HTMLElement, opts: { sitekey: string; language: string; callback(token: string): void; 'expired-callback'(): void }): string
  reset(id: string): void
  remove(id: string): void
}
declare global {
  interface Window { turnstile?: TurnstileApi }
}

const SITE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY
let script: Promise<void> | undefined
function load(): Promise<void> {
  script ??= new Promise((resolve, reject) => {
    const s = document.createElement('script')
    s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
    s.async = true
    s.onload = () => resolve()
    s.onerror = () => { script = undefined; reject(new Error('turnstile load failed')) }
    document.head.appendChild(s)
  })
  return script
}

/**
 * Cloudflare Turnstile widget. Renders nothing when VITE_TURNSTILE_SITE_KEY is unset (local dev, CAPTCHA off in Supabase).
 * Tokens are single-use: bump `resetKey` after each submit to get a fresh one.
 */
export function Turnstile({ onToken, resetKey = 0 }: { onToken: (token: string | undefined) => void; resetKey?: number }) {
  const box = useRef<HTMLDivElement>(null)
  const id = useRef<string | undefined>(undefined)
  const cb = useRef(onToken)
  useEffect(() => {
    cb.current = onToken
  }, [onToken])

  useEffect(() => {
    if (!SITE_KEY) return
    let gone = false
    load()
      .then(() => {
        if (gone || !box.current || !window.turnstile) return
        id.current = window.turnstile.render(box.current, {
          sitekey: SITE_KEY,
          language: 'th',
          callback: (t) => cb.current(t),
          'expired-callback': () => cb.current(undefined),
        })
      })
      .catch(() => cb.current(undefined))
    return () => {
      gone = true
      if (id.current) window.turnstile?.remove(id.current)
      id.current = undefined
    }
  }, [])

  useEffect(() => {
    if (resetKey === 0 || !id.current) return
    cb.current(undefined)
    window.turnstile?.reset(id.current)
  }, [resetKey])

  return SITE_KEY ? <div ref={box} className="min-h-[65px]" /> : null
}
