// D-068 prototype (not wired into งานออกเกียรติบัตรหลายใบ yet): แบบเกียรติบัตรของสถาบัน.
// Same fields as apps/api/src/lib/customCert.ts customSchema.
export type CustomLayout = { background_url: string; name_x: number; name_y: number; name_size: number; name_color: string }

export const MAX_BACKGROUND_BYTES = 1024 * 1024
export const DEFAULT_LAYOUT: Omit<CustomLayout, 'background_url'> = { name_x: 0.5, name_y: 0.5, name_size: 36, name_color: '#16283f' }
export const clamp = (v: number) => Math.round(Math.min(0.95, Math.max(0.05, v)) * 1000) / 1000

/** A click inside the design → the name's centre/baseline as page fractions (the PDF has the same 842 × 595 shape). */
export function placeAt(x: number, y: number, rect: { left: number; top: number; width: number; height: number }) {
  return { name_x: clamp((x - rect.left) / rect.width), name_y: clamp((y - rect.top) / rect.height) }
}

/** Checked before uploading; the server checks again. */
export function checkBackground(f: { type: string; size: number }): string | null {
  if (!['image/png', 'image/jpeg'].includes(f.type)) return 'ใช้ได้เฉพาะไฟล์ PNG หรือ JPEG'
  if (f.size > MAX_BACKGROUND_BYTES) return 'แบบเกียรติบัตรต้องมีขนาดไม่เกิน 1 MB บันทึกเป็น JPEG หรือลดความละเอียดแล้วลองใหม่'
  return null
}

