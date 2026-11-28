/**
 * Structural file scan for SCAN_PROVIDER=basic (PROJECT_PLAN §12.13 layers 1–3, D-027).
 * MVP limits: no image re-encode and no AV engine — see DECISIONS D-027.
 */
export const MAX_UPLOAD = 4 * 1024 * 1024; // Vercel request body limit is 4.5 MB (D-027)

export type ScanReason = "empty" | "too_large" | "type_not_allowed" | "magic_mismatch" | "pdf_active_content";
export type ScanResult = { ok: true; ext: "pdf" | "png" | "jpg"; mime: string } | { ok: false; reason: ScanReason };

const KINDS = [
  { ext: "pdf", mime: "application/pdf", exts: ["pdf"], magic: [0x25, 0x50, 0x44, 0x46, 0x2d] }, // %PDF-
  { ext: "png", mime: "image/png", exts: ["png"], magic: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] },
  { ext: "jpg", mime: "image/jpeg", exts: ["jpg", "jpeg"], magic: [0xff, 0xd8, 0xff] },
] as const;

// PDF names that run code or carry hidden payloads (§12.13). Matched after decoding #xx escapes in names.
const PDF_ACTIVE = ["/JavaScript", "/JS", "/OpenAction", "/AA", "/Launch", "/EmbeddedFile", "/RichMedia", "/XFA"];

function startsWith(bytes: Uint8Array, magic: readonly number[]): boolean {
  return magic.every((b, i) => bytes[i] === b);
}

function hasActivePdfContent(bytes: Uint8Array): boolean {
  // latin1 keeps one char per byte; then undo name escapes such as /J#61vaScript → /JavaScript.
  const text = Buffer.from(bytes).toString("latin1").replace(/#([0-9a-fA-F]{2})/g, (_, h: string) => String.fromCharCode(Number.parseInt(h, 16)));
  // A name ends at whitespace or a delimiter, so /JSON or /AAxyz do not count as /JS or /AA.
  return PDF_ACTIVE.some((name) => new RegExp(`${name.replace("/", "\\/")}(?![A-Za-z0-9])`).test(text));
}

export function scanFile(bytes: Uint8Array, fileName: string, declaredType: string): ScanResult {
  if (bytes.length === 0) return { ok: false, reason: "empty" };
  if (bytes.length > MAX_UPLOAD) return { ok: false, reason: "too_large" };
  const ext = fileName.toLowerCase().split(".").pop() ?? "";
  const kind = KINDS.find((k) => (k.exts as readonly string[]).includes(ext));
  if (!kind) return { ok: false, reason: "type_not_allowed" };
  // Extension, declared type and the bytes themselves must all agree; the browser-supplied type alone is never trusted.
  if (declaredType !== kind.mime || !startsWith(bytes, kind.magic)) return { ok: false, reason: "magic_mismatch" };
  if (kind.ext === "pdf" && hasActivePdfContent(bytes)) return { ok: false, reason: "pdf_active_content" };
  return { ok: true, ext: kind.ext, mime: kind.mime };
}
