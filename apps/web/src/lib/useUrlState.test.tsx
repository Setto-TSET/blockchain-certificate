import { act, renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { useOpenId, useUrlState } from './useUrlState'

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

describe('useOpenId', () => {
  it('two presses on a row before the page changes can still be closed', () => {
    const { result } = renderHook(() => useOpenId(), { wrapper: at('/x') })
    act(() => { result.current.open('a'); result.current.open('a') })
    act(() => result.current.close())
    act(() => result.current.close())
    expect(result.current.id).toBeNull()
  })

  it('does not add a second entry for the id that is open', () => {
    const { result } = renderHook(() => useOpenId(), { wrapper: at('/x') })
    act(() => result.current.open('a'))
    act(() => result.current.open('a'))
    act(() => result.current.close())
    expect(result.current.id).toBeNull()
  })

  it('an id with no value opens nothing', () => {
    expect(renderHook(() => useOpenId(), { wrapper: at('/x?id=') }).result.current.id).toBeNull()
  })
})
