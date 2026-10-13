import '@testing-library/jest-dom/vitest'
import { afterEach, vi } from 'vitest'
import { cleanup } from '@testing-library/react'

// The real client throws without env vars; tests mock authService instead.
vi.mock('../lib/supabase', () => ({ supabase: {} }))

afterEach(() => {
  cleanup()
  sessionStorage.clear()
})
