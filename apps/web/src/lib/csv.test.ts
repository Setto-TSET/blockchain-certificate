import { describe, expect, it } from 'vitest'
import { toCsv } from './csv'

describe('toCsv', () => {
  it('starts with a BOM, quotes cells and escapes quotes', () => {
    const out = toCsv([{ a: 'เกียรติบัตร "ทดสอบ"', b: 3 }], [{ header: 'ชื่อ', value: (r) => r.a }, { header: 'จำนวน', value: (r) => r.b }])
    expect(out.startsWith('﻿')).toBe(true)
    expect(out).toContain('"ชื่อ","จำนวน"')
    expect(out).toContain('"เกียรติบัตร ""ทดสอบ""","3"')
  })

  it('neutralises spreadsheet formulas', () => {
    expect(toCsv([{ a: '=HYPERLINK("x")' }], [{ header: 'h', value: (r) => r.a }])).toContain(`"'=HYPERLINK(""x"")"`)
  })
})
