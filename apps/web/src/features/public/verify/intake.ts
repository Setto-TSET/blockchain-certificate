import { unzipSync } from 'fflate'

/**
 * Turns what the person dropped on /verify into a flat list of files to check (D-035). Runs in the browser only;
 * nothing here leaves the device. The type comes from magic bytes, never from the file name.
 */
export type Kind = 'pdf' | 'png' | 'jpeg' | 'webp'
export type Item = { name: string; kind: Kind; bytes: Uint8Array }
export type Skip = { name: string; reason: 'unsupported' | 'too_large' | 'nested_zip' | 'too_many' }

export const LIMITS = {
  fileBytes: 20 * 1024 * 1024, // per dropped file and per file inside a ZIP
  zipEntries: 10, // files per check: their hashes plus their QR ids must fit the API batch of 20
  unzippedBytes: 50 * 1024 * 1024, // zip bomb guard
}

export class IntakeError extends Error {
  readonly code: 'verify_zip_invalid' | 'verify_zip_too_large'
  constructor(code: IntakeError['code']) {
    super(code)
    this.code = code
  }
}

const startsWith = (b: Uint8Array, sig: number[], at = 0) => sig.every((x, i) => b[at + i] === x)

export function sniff(b: Uint8Array): Kind | 'zip' | null {
  if (startsWith(b, [0x25, 0x50, 0x44, 0x46, 0x2d])) return 'pdf' // %PDF-
  if (startsWith(b, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'png'
  if (startsWith(b, [0xff, 0xd8, 0xff])) return 'jpeg'
  if (startsWith(b, [0x52, 0x49, 0x46, 0x46]) && startsWith(b, [0x57, 0x45, 0x42, 0x50], 8)) return 'webp' // RIFF....WEBP
  if (startsWith(b, [0x50, 0x4b, 0x03, 0x04])) return 'zip'
  return null
}

function unzip(name: string, bytes: Uint8Array): { items: Item[]; skipped: Skip[] } {
  const items: Item[] = []
  const skipped: Skip[] = []
  let total = 0
  let entries: Record<string, Uint8Array>
  try {
    entries = unzipSync(bytes, {
      // Header sizes can lie, so the real total is checked again below; this only avoids inflating the obvious.
      filter: (f) => {
        if (f.name.endsWith('/') || f.name.startsWith('__MACOSX/') || f.name.split('/').pop()?.startsWith('.')) return false
        if (f.originalSize > LIMITS.fileBytes) {
          skipped.push({ name: f.name, reason: 'too_large' })
          return false
        }
        total += f.originalSize
        if (total > LIMITS.unzippedBytes) throw new IntakeError('verify_zip_too_large')
        return true
      },
    })
  } catch (e) {
    if (e instanceof IntakeError) throw e
    throw new IntakeError('verify_zip_invalid')
  }
  let real = 0
  for (const [inner, b] of Object.entries(entries)) {
    real += b.length
    if (real > LIMITS.unzippedBytes) throw new IntakeError('verify_zip_too_large')
    const path = `${name}/${inner}`
    const kind = sniff(b)
    if (kind === 'zip') skipped.push({ name: path, reason: 'nested_zip' })
    else if (!kind) skipped.push({ name: path, reason: 'unsupported' })
    else if (b.length > LIMITS.fileBytes) skipped.push({ name: path, reason: 'too_large' })
    else items.push({ name: path, kind, bytes: b })
  }
  return { items, skipped }
}

export function intake(files: { name: string; bytes: Uint8Array }[]): { items: Item[]; skipped: Skip[] } {
  const items: Item[] = []
  const skipped: Skip[] = []
  for (const f of files) {
    const kind = sniff(f.bytes)
    if (kind === 'zip') {
      // A ZIP may be larger than one file; its contents are capped by LIMITS.unzippedBytes instead.
      if (f.bytes.length > LIMITS.unzippedBytes) throw new IntakeError('verify_zip_too_large')
      const r = unzip(f.name, f.bytes)
      items.push(...r.items)
      skipped.push(...r.skipped)
    } else if (!kind) skipped.push({ name: f.name, reason: 'unsupported' })
    else if (f.bytes.length > LIMITS.fileBytes) skipped.push({ name: f.name, reason: 'too_large' })
    else items.push({ name: f.name, kind, bytes: f.bytes })
  }
  for (const extra of items.splice(LIMITS.zipEntries)) skipped.push({ name: extra.name, reason: 'too_many' })
  return { items, skipped }
}
