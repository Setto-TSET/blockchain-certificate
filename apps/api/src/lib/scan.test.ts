import { describe, expect, it } from "vitest";
import { MAX_UPLOAD, scanFile } from "./scan";

const bytes = (s: string | number[]) => (typeof s === "string" ? new TextEncoder().encode(s) : new Uint8Array(s));
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0];
const JPG = [0xff, 0xd8, 0xff, 0xe0, 0, 0];

describe("scanFile", () => {
  it("accepts PDF, PNG and JPEG whose bytes match name and type", () => {
    expect(scanFile(bytes("%PDF-1.7\n1 0 obj << /Type /Catalog >>"), "a.pdf", "application/pdf")).toEqual({ ok: true, ext: "pdf", mime: "application/pdf" });
    expect(scanFile(bytes(PNG), "b.PNG", "image/png")).toMatchObject({ ok: true, ext: "png" });
    expect(scanFile(bytes(JPG), "c.jpeg", "image/jpeg")).toMatchObject({ ok: true, ext: "jpg" });
  });
  it("an .exe renamed to .pdf is a magic mismatch", () => {
    expect(scanFile(bytes("MZ\x90\x00"), "x.pdf", "application/pdf")).toEqual({ ok: false, reason: "magic_mismatch" });
  });
  it("declared type must match the extension too", () => {
    expect(scanFile(bytes(PNG), "b.png", "application/pdf")).toEqual({ ok: false, reason: "magic_mismatch" });
    expect(scanFile(bytes("%PDF-1.7"), "a.png", "image/png")).toEqual({ ok: false, reason: "magic_mismatch" });
  });
  it("refuses SVG, webp and files without an extension", () => {
    expect(scanFile(bytes("<svg/>"), "a.svg", "image/svg+xml")).toEqual({ ok: false, reason: "type_not_allowed" });
    expect(scanFile(bytes("RIFF"), "a.webp", "image/webp")).toEqual({ ok: false, reason: "type_not_allowed" });
    expect(scanFile(bytes("%PDF-"), "noext", "application/pdf")).toEqual({ ok: false, reason: "type_not_allowed" });
  });
  it("refuses PDFs with active content, including #xx-escaped names", () => {
    for (const body of ["/OpenAction 5 0 R", "/S /JavaScript", "<< /JS (app.alert(1)) >>", "/AA << >>", "/Launch", "/EmbeddedFile", "/J#61vaScript", "/Open#41ction"]) {
      expect(scanFile(bytes(`%PDF-1.7\n${body}`), "a.pdf", "application/pdf")).toEqual({ ok: false, reason: "pdf_active_content" });
    }
  });
  it("names that only start like an active one are fine", () => {
    expect(scanFile(bytes("%PDF-1.7\n/JSON /AAPL /Annots"), "a.pdf", "application/pdf")).toMatchObject({ ok: true });
  });
  it("empty and oversize", () => {
    expect(scanFile(new Uint8Array(0), "a.pdf", "application/pdf")).toEqual({ ok: false, reason: "empty" });
    const big = new Uint8Array(MAX_UPLOAD + 1);
    big.set(bytes("%PDF-"));
    expect(scanFile(big, "a.pdf", "application/pdf")).toEqual({ ok: false, reason: "too_large" });
  });
});
