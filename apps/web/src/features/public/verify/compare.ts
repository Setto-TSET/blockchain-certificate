import { comparePages, type ImageCompare } from './image'

/** `comparePages` off the main thread: ten pictures would otherwise freeze the page for some fifteen seconds. */
export async function compareInBackground(...pages: Parameters<typeof comparePages>): Promise<ImageCompare> {
  try {
    return await new Promise<ImageCompare>((resolve, reject) => {
      const worker = new Worker(new URL('./compare.worker.ts', import.meta.url), { type: 'module' })
      worker.onmessage = (e: MessageEvent<ImageCompare>) => { worker.terminate(); resolve(e.data) }
      worker.onerror = (e) => { worker.terminate(); reject(e) }
      worker.postMessage(pages)
    })
  } catch {
    return comparePages(...pages) // no module workers here: slow, but an answer
  }
}
