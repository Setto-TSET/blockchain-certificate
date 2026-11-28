import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { BackButton } from './BackButton'
import { TextField } from './ui/TextField'

function routerAt(path: string) {
  return createMemoryRouter(
    [
      { path: '/', element: <p>หน้าแรก<BackButton /></p> },
      { path: '/verify', element: <BackButton /> },
      { path: '/me/dashboard', element: <p>ภาพรวม</p> },
      { path: '/me/profile', element: <BackButton fallback="/me/dashboard" /> },
    ],
    { initialEntries: [path] },
  )
}

describe('BackButton', () => {
  it('is hidden on the home page', () => {
    render(<RouterProvider router={routerAt('/')} />)
    expect(screen.queryByRole('button', { name: 'ย้อนกลับ' })).toBeNull()
  })

  it('goes to the fallback when there is no in-app history (opened from a QR code or link)', async () => {
    const router = routerAt('/me/profile')
    render(<RouterProvider router={router} />)
    await userEvent.click(screen.getByRole('button', { name: 'ย้อนกลับ' }))
    expect(router.state.location.pathname).toBe('/me/dashboard')
  })
})

describe('TextField password', () => {
  it('toggles between hidden and visible with an eye button', async () => {
    render(<TextField label="รหัสผ่าน" type="password" defaultValue="secret12" />)
    const input = screen.getByLabelText('รหัสผ่าน')
    expect(input).toHaveAttribute('type', 'password')
    await userEvent.click(screen.getByRole('button', { name: 'แสดงรหัสผ่าน' }))
    expect(input).toHaveAttribute('type', 'text')
    await userEvent.click(screen.getByRole('button', { name: 'ซ่อนรหัสผ่าน' }))
    expect(input).toHaveAttribute('type', 'password')
  })

  it('adds no eye button to other fields', () => {
    render(<TextField label="อีเมล" type="email" />)
    expect(screen.queryByRole('button')).toBeNull()
  })
})
