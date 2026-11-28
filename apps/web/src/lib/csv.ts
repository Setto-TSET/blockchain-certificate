// PROJECT_PLAN §12.14: CSV is UTF-8 with a BOM so Excel opens Thai text correctly.
export type CsvColumn<T> = { header: string; value: (row: T) => string | number | null | undefined }

const cell = (v: string | number | null | undefined): string => {
  const s = v === null || v === undefined ? '' : String(v)
  // Quote every cell; double inner quotes. A leading = + - @ would be read as a formula by Excel, so neutralise it.
  const safe = /^[=+\-@]/.test(s) ? `'${s}` : s
  return `"${safe.replace(/"/g, '""')}"`
}

export function toCsv<T>(rows: T[], columns: CsvColumn<T>[]): string {
  const lines = [columns.map((c) => cell(c.header)).join(','), ...rows.map((r) => columns.map((c) => cell(c.value(r))).join(','))]
  return `﻿${lines.join('\r\n')}\r\n`
}

export function downloadCsv<T>(filename: string, rows: T[], columns: CsvColumn<T>[]): void {
  downloadCsvText(filename, toCsv(rows, columns))
}

/** Save CSV text that is already built (e.g. by toCsv) as a file. */
export function downloadCsvText(filename: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
