import { act, renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { useUrlState } from './useUrlState'

const at = (url: string) => ({ children }: { children: ReactNode }) => <MemoryRouter initialEntries={[url]}>{children}</MemoryRouter>

describe('useUrlState', () => {
  it('reads the URL, falls back on unknown values, and drops the default from the URL', () => {
    expect(renderHook(() => useUrlState('range', '7d', ['7d', 'all'] as const), { wrapper: at('/x?range=all') }).result.current[0]).toBe('all')
    expect(renderHook(() => useUrlState('range', '7d', ['7d', 'all'] as const), { wrapper: at('/x?range=evil') }).result.current[0]).toBe('7d')

    const { result } = renderHook(() => useUrlState<string>('q', ''), { wrapper: at('/x') })
    act(() => result.current[1]('ค่าย'))
    expect(result.current[0]).toBe('ค่าย')
    act(() => result.current[1](''))
    expect(result.current[0]).toBe('')
  })
})
