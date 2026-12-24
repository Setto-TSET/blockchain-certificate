/** Cover colour (--album-1..4) from a stable key (activity name, portfolio slug), so a card keeps its colour wherever it is listed.
 * It carries no meaning and may repeat. */
export function coverOf(key: string): 1 | 2 | 3 | 4 {
  let h = 0
  for (const ch of key) h = (h * 31 + ch.codePointAt(0)!) >>> 0
  return ((h % 4) + 1) as 1 | 2 | 3 | 4
}
