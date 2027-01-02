let drawing: Promise<unknown> = Promise.resolve()

/** First page of a PDF as a picture, drawn in this browser. One at a time for the whole site: a page can hold 20 of them, and each
 *  needs its own download, worker and large canvases. Null when it cannot be drawn. */
export function firstPage(from: string | Blob, signal: AbortSignal): Promise<string | null> {
  const next = drawing.then(() => draw(from, signal))
  drawing = next.catch(() => undefined)
  return next
}

async function bytesOf(from: string | Blob, signal: AbortSignal): Promise<ArrayBuffer | null> {
  if (typeof from !== 'string') return from.arrayBuffer()
  const res = await fetch(from, { signal })
  return res.ok ? res.arrayBuffer() : null
}

async function draw(from: string | Blob, signal: AbortSignal): Promise<string | null> {
  signal.throwIfAborted() // left the page while waiting in the queue
  try {
    const [bytes, { decode }, { toDataUrl }] = await Promise.all([bytesOf(from, signal), import('../features/public/verify/raster'), import('../features/public/verify/pipeline')])
    if (!bytes) return null
    return toDataUrl((await decode(new Uint8Array(bytes), 'pdf')).image, 800)
  } catch {
    signal.throwIfAborted() // an aborted run must not be cached as "cannot be drawn"
    return null
  }
}
