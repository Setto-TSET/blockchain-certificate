import { expect, it } from 'vitest'
import { act, render } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { IDLE_SIGN_OUT, LeaveGuard } from './LeaveGuard'

it('lets the idle sign-out through, but not a later visit to the history entry it left', async () => {
  const router = createMemoryRouter([{ path: '/run', element: <LeaveGuard /> }, { path: '*', element: <LeaveGuard /> }],
    { initialEntries: [{ pathname: '/out', state: IDLE_SIGN_OUT }, '/run'], initialIndex: 1 })
  render(<RouterProvider router={router} />)
  const go = async (move: () => unknown) => { await act(async () => {}); await act(async () => { await move() }) }
  await go(() => router.navigate(-1))
  expect(router.state.location.pathname).toBe('/run')
  await go(() => router.navigate('/out', { state: IDLE_SIGN_OUT }))
  expect(router.state.location.pathname).toBe('/run')
  await go(() => router.navigate('/', { replace: true, state: IDLE_SIGN_OUT }))
  expect(router.state.location.pathname).toBe('/')
})
