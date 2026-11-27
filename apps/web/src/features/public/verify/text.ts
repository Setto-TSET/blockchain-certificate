/**
 * Text of a modified PDF against the original's (D-035). PDF text extraction is not stable for Thai: a
 * re-saved file may emit the same glyphs in a different order or with different spacing, so both sides are
 * normalised before comparing.
 */
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i

// Above/below vowels (and mai han-akat) belong before tone marks; extraction sometimes emits ่ before ี.
const VOWEL_MARK = /[ัิ-ฺ]/
const TONE_MARK = /[็-๎]/

export function normalizeThai(s: string): string {
  const chars = [...s.normalize('NFC').replace(/[\s​-‍﻿]+/g, '')]
  // Sort each run of combining marks so vowels come before tone marks.
  for (let i = 0; i < chars.length; i++) {
    let j = i
    while (j < chars.length && (VOWEL_MARK.test(chars[j]!) || TONE_MARK.test(chars[j]!))) j++
    if (j - i > 1) {
      const run = chars.slice(i, j).sort((a, b) => Number(TONE_MARK.test(a)) - Number(TONE_MARK.test(b)))
      chars.splice(i, run.length, ...run)
    }
    i = Math.max(i, j)
  }
  return chars.join('')
}

/** The certificate id printed under the QR code ("รหัสเกียรติบัตร <uuid>"); used when the QR itself cannot be read. */
export function idFromText(text: string): string | null {
  return text.match(UUID)?.[0]?.toLowerCase() ?? null
}

export type TextCompare = { equal: boolean; missing: string[] }

/**
 * Equal only when the whole normalised text matches, so added text counts as a difference too.
 * `missing` lists the original lines that cannot be found in the copy (what to point the person at).
 */
export function compareText(original: string, copy: string): TextCompare {
  const have = normalizeThai(copy)
  const missing = original
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !have.includes(normalizeThai(l)))
  return { equal: have.length > 0 && have === normalizeThai(original), missing }
}
