import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import script from '../../public/theme.js?raw'
import { getTheme, setTheme } from './theme'

let deviceDark = false
let deviceChanged = () => {}
let off = new AbortController()
/** The real file runs once per page; its listeners are removed after each test. */
function runScript() {
  vi.mocked(window.addEventListener).mockRestore?.() // a second run in one test
  const add = window.addEventListener.bind(window)
  vi.spyOn(window, 'addEventListener').mockImplementation((type: string, fn: EventListenerOrEventListenerObject) => add(type, fn, { signal: off.signal }))
  new Function(script)()
}

beforeEach(() => {
  deviceDark = false
  off = new AbortController()
  localStorage.clear()
  vi.stubGlobal('matchMedia', () => ({ get matches() { return deviceDark }, addEventListener: (_: string, fn: () => void) => { deviceChanged = fn } }))
  document.head.innerHTML = '<meta name="theme-color" content="">'
})
afterEach(() => { off.abort(); vi.restoreAllMocks(); vi.unstubAllGlobals(); delete document.documentElement.dataset.theme })

const shown = () => document.documentElement.dataset.theme

describe('theme', () => {
  it('follows the device until a theme is chosen, then remembers the choice', () => {
    runScript()
    expect(shown()).toBe('light')
    deviceDark = true
    deviceChanged()
    expect(shown()).toBe('dark')
    setTheme('light')
    expect(shown()).toBe('light')
    expect(getTheme()).toBe('light')
    expect(document.querySelector('meta[name=theme-color]')).toHaveAttribute('content', '#F0FDFA')
    runScript() // the next visit
    expect(shown()).toBe('light')
    setTheme('system')
    expect(shown()).toBe('dark')
    expect(localStorage.getItem('certchain-theme')).toBeNull()
  })
  it('ignores an unknown stored value', () => {
    localStorage.setItem('certchain-theme', 'purple')
    runScript()
    expect(shown()).toBe('light')
    expect(getTheme()).toBe('system')
  })
  it('follows a choice made in another tab', () => {
    runScript()
    localStorage.setItem('certchain-theme', 'dark')
    window.dispatchEvent(new StorageEvent('storage', { key: 'certchain-theme' }))
    expect(shown()).toBe('dark')
  })
  // Last: the choice stays in the module's memory when storage is blocked.
  it('still switches for this visit when storage is blocked', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked') })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked') })
    runScript()
    expect(shown()).toBe('light')
    setTheme('dark')
    expect(shown()).toBe('dark')
    expect(getTheme()).toBe('dark')
  })
})
