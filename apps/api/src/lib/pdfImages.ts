/** The part of pdfkit's opened image used below; a JPEG has no `image`. */
type OpenedImage = { image?: { decodePixels?: (use: (pixels: Uint8Array) => void) => void } | null };

/**
 * Draws images so the same certificate always gives the same bytes (its hash goes on chain, §15.5).
 * pdfkit unpacks a transparent PNG in the background and numbers its PDF objects when that ends, so two images (or one and
 * the QR code) could finish in either order. Here they are unpacked one after another; await `ready()` before the QR code.
 */
export function orderedImages(doc: PDFKit.PDFDocument) {
  let unpacked = Promise.resolve();
  return {
    draw(bytes: Uint8Array, x: number, y: number, box: PDFKit.Mixins.ImageOption) {
      const img = (doc as unknown as { openImage(src: Buffer): OpenedImage }).openImage(Buffer.from(bytes));
      const png = img.image;
      if (png?.decodePixels) {
        const decode = png.decodePixels.bind(png);
        png.decodePixels = (use) => {
          unpacked = unpacked.then(() => new Promise<void>((next) => decode((pixels) => { use(pixels); next(); })));
        };
      }
      doc.image(img as unknown as Buffer, x, y, box);
    },
    ready: () => unpacked,
  };
}
