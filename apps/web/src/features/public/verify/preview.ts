import { sniff } from './intake'
import { fetchOriginal } from './original'
import { toDataUrl } from './pipeline'
import { readQr } from './qr'
import { decode, pixelate } from './raster'
import { codeAreas } from './template'
import { idFromText } from './text'

const WIDTH = 1200

/**
 * The original as a picture with its QR code and printed code blurred (D-081). Fails closed: when the QR code is not
 * found, or can still be read afterwards, there is no preview at all.
 */
export async function previewOf(ticket: string, docHash: string): Promise<string | null> {
  const o = await fetchOriginal(ticket, docHash)
  if (!o.ok) return null
  const kind = sniff(o.bytes)
  if (!kind || kind === 'zip') return null
  const { image, text } = await decode(o.bytes, kind)
  const qr = readQr(image)
  if (!qr) return null
  const masked = pixelate(image, codeAreas(qr.corners, image, text !== null && idFromText(text) !== null))
  return readQr(masked) ? null : toDataUrl(masked, WIDTH)
}
