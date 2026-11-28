import { beforeEach, describe, expect, it, vi } from 'vitest'
import { isChunkLoadError, reloadForNewBuild } from './chunkReload'

describe('chunkReload', () => {
  beforeEach(() => sessionStorage.clear())

  it('recognises stale-chunk errors from each browser', () => {
    expect(isChunkLoadError(new TypeError('Failed to fetch dynamically imported module: https://x/assets/A.js'))).toBe(true)
    expect(isChunkLoadError(new TypeError('error loading dynamically imported module'))).toBe(true)
    expect(isChunkLoadError(new TypeError('Importing a module script failed.'))).toBe(true)
    expect(isChunkLoadError(new Error('boom'))).toBe(false)
    expect(isChunkLoadError(null)).toBe(false)
  })

  it('reloads once, then not again within 30 seconds', () => {
    const reload = vi.fn()
    expect(reloadForNewBuild(1_000_000, reload)).toBe(true)
    expect(reloadForNewBuild(1_010_000, reload)).toBe(false)
    expect(reloadForNewBuild(1_031_000, reload)).toBe(true)
    expect(reload).toHaveBeenCalledTimes(2)
  })
})
