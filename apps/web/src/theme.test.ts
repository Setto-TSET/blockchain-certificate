import { describe, expect, it } from 'vitest'
import css from './index.css?raw'
import html from '../index.html?raw'
import script from '../public/theme.js?raw'

const sources = import.meta.glob<string>('./**/*.tsx', { query: '?raw', import: 'default', eager: true })

/** `--name: value` pairs of one theme block. */
function tokens(selector: string): Record<string, string> {
  const start = css.indexOf(selector)
  expect(start, `${selector} is in index.css`).toBeGreaterThan(-1)
  const open = css.indexOf('{', start)
  const body = css.slice(open, css.indexOf('}', open))
  return Object.fromEntries([...body.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})/gi)].map((m) => [m[1]!, m[2]!]))
}
const channel = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
const lum = (hex: string) => [1, 3, 5].reduce((sum, i, n) => sum + [0.2126, 0.7152, 0.0722][n]! * channel(parseInt(hex.slice(i, i + 2), 16) / 255), 0)
const ratio = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x! + 0.05) / (y! + 0.05) }

const fixed = tokens('/* The same in both themes. */')
const light = { ...fixed, ...tokens(':root, [data-theme="light"]') }
const themes = { light, dark: { ...light, ...tokens('[data-theme="dark"] {') } } as Record<string, Record<string, string>>

/** [text, background] pairs the site uses. ink-soft and the status colours are not used on brand or picked. */
const TEXT: [string, string][] = [
  ...['paper', 'surface', 'surface-sunk'].flatMap((bg) => ['ink', 'ink-soft', 'muted', 'seal', 'amber', 'void'].map((t): [string, string] => [t, bg])),
  ['ink', 'brand'], ['ink', 'picked'],
  ['on-primary', 'primary'], ['on-primary', 'primary-hover'], ['on-primary', 'seal'], ['on-void', 'void'],
  ['on-dark', 'deep'], ['mint', 'deep'],
  ['album-1-ink', 'album-1'], ['album-2-ink', 'album-2'], ['album-3-ink', 'album-3'], ['album-4-ink', 'album-4'],
]

describe.each(Object.keys(themes))('%s theme', (name) => {
  const t = themes[name]!
  it.each(TEXT)('%s on %s is at least 4.5:1', (fg, bg) => {
    expect(ratio(t[fg]!, t[bg]!)).toBeGreaterThanOrEqual(4.5)
  })
  it.each(['paper', 'surface', 'surface-sunk'])('input borders and the focus ring are at least 3:1 on %s', (bg) => {
    expect(ratio(t.field!, t[bg]!)).toBeGreaterThanOrEqual(3)
    expect(ratio(t.focus!, t[bg]!)).toBeGreaterThanOrEqual(3)
  })
  // D-090: the seal on the ground of its own colour (bg-seal/12 and so on over a card). A drawing needs 3:1.
  it.each(['seal', 'void', 'amber', 'muted'])('the %s seal is at least 3:1 on its own tint', (tone) => {
    const part = (hex: string, i: number) => parseInt(hex.slice(i, i + 2), 16)
    const tint = '#' + [1, 3, 5].map((i) => Math.round(part(t[tone]!, i) * 0.12 + part(t.paper!, i) * 0.88).toString(16).padStart(2, '0')).join('')
    expect(ratio(t[tone]!, tint)).toBeGreaterThanOrEqual(3)
  })
  // D-086: one meaning, one colour. "Verified" was the colour of the main button, and a ticked row the colour of a heading band.
  it.each([['seal', 'primary'], ['picked', 'brand']])('%s and %s are different colours', (a, b) => expect(t[a]).not.toBe(t[b]))
  it('the bar of the browser has the colour of the page', () => expect(script).toContain(t.surface))
})
// D-088: the colours the owner sent. Each is used as it is in at least one theme.
it.each(['#004146', '#018076', '#03BFB5', '#949398', '#EFF5F9'])('the colour %s of the owner is in use', (hex) =>
  expect(Object.values(themes).flatMap((t) => Object.values(t).map((v) => v.toUpperCase()))).toContain(hex))
it('the bar of the browser starts in the light colour', () => expect(html).toContain(`name="theme-color" content="${light.surface}"`))

describe('source rules', () => {
  const lines = Object.entries(sources).filter(([f]) => !f.includes('.test.')).flatMap(([f, s]) => s.split('\n').map((l, i) => ({ at: `${f}:${i + 1}`, l })))
  const bad = (re: RegExp) => lines.filter(({ l }) => re.test(l)).map(({ at }) => at)
  it('themes switch by token, never by a dark: class', () => expect(bad(/["'`\s]dark:[a-z[]/)).toEqual([]))
  it('ink is not a background under white text', () => expect(bad(/(?<![\w/-])bg-ink(?![\w/-])[^"'`]*text-on-dark/)).toEqual([]))
  it('checkboxes and radios take their colour from a token, not the blue of the browser', () => expect(css).toMatch(/^html \{[^}]*accent-color: var\(--primary\)/m))
  it('a component never writes a colour value of its own', () => expect(bad(/\[#[0-9a-f]{3,8}\]/i)).toEqual([]))
  it('no solid block shadows', () => expect(bad(/shadow-\[[^\]]*var\(--ink\)/)).toEqual([]))
})

it('draws every line icon with one stroke (D-095)', () => {
  // DocMarkBadge is a small seal, not an icon.
  const odd = Object.entries(sources).flatMap(([file, text]) => [...text.matchAll(/viewBox="0 0 24 24"[^>]*strokeWidth="([^"]+)"/g)]
    .filter((m) => m[1] !== '2' && !file.endsWith('/CertThumb.tsx')).map((m) => `${file} ${m[1]}`))
  expect(odd).toEqual([])
  expect(sources['./components/ui/Icons.tsx']).toContain('strokeWidth: 2,')
})
