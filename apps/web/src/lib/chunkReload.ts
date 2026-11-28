/**
 * After a deploy the hashed chunk names change, so a tab opened earlier asks for files that no
 * longer exist ("Failed to fetch dynamically imported module"). Reloading picks up the new build.
 * Guarded so a real outage cannot cause a reload loop: at most once per 30 seconds.
 */
const KEY = 'certchain:chunk-reload-at'
const WINDOW_MS = 30_000

export function isChunkLoadError(error: unknown): boolean {
  const msg = error instanceof Error ? `${error.name} ${error.message}` : String(error ?? '')
  return /Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed|ChunkLoadError|Unable to preload CSS/i.test(msg)
}

/** Reloads the page unless it already did so recently. Returns true when a reload was started. */
export function reloadForNewBuild(now = Date.now(), reload = () => window.location.reload()): boolean {
  try {
    const last = Number(sessionStorage.getItem(KEY) ?? 0)
    if (now - last < WINDOW_MS) return false
    sessionStorage.setItem(KEY, String(now))
  } catch {
    return false // storage blocked: show the error page instead of risking a loop
  }
  reload()
  return true
}
