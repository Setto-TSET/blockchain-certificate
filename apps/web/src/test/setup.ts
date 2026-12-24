import '@testing-library/jest-dom/vitest'
import { afterEach, vi } from 'vitest'
import { cleanup } from '@testing-library/react'

// The real client throws without env vars; tests mock authService instead.
vi.mock('../lib/supabase', () => ({ supabase: {} }))

// jsdom has no layout, so nothing comes near the screen; a test of pictures brings its own.
vi.stubGlobal('IntersectionObserver', class { observe() {} disconnect() {} })

afterEach(() => {
  cleanup()
  sessionStorage.clear()
})
