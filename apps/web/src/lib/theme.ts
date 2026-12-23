export type Theme = 'light' | 'dark' | 'system'
const KEY = 'certchain-theme'
const valid = (v: unknown): Theme => (v === 'light' || v === 'dark' ? v : 'system')
let blocked: Theme | null = null // the choice for this visit when storage cannot be used

export function getTheme(): Theme {
  if (blocked) return blocked
  try { return valid(localStorage.getItem(KEY)) } catch { return 'system' }
}

/** public/theme.js listens for the event and paints. */
export function setTheme(theme: Theme): void {
  try {
    if (theme === 'system') localStorage.removeItem(KEY); else localStorage.setItem(KEY, theme)
    blocked = null
  } catch { blocked = theme }
  window.dispatchEvent(new CustomEvent('certchain-theme', { detail: theme }))
}
