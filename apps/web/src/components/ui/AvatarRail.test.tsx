import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { AvatarRail, AvatarRailSkeleton } from './AvatarRail'

describe('AvatarRail', () => {
  it('lists round links named after each item, with the fallback when there is no image', () => {
    render(
      <MemoryRouter>
        <AvatarRail label="สถาบันที่เข้าร่วม" items={[
          { key: 'a', to: '/org/a', name: 'วิทยาลัย ก', image: 'https://example.test/a.png', fallback: <span>ไม่มีโลโก้</span> },
          { key: 'b', to: '/org/b', name: 'วิทยาลัย ข', image: null, fallback: <span>ไม่มีโลโก้</span> },
        ]} />
      </MemoryRouter>,
    )
    expect(screen.getByRole('list', { name: 'สถาบันที่เข้าร่วม' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'วิทยาลัย ก' })).toHaveAttribute('href', '/org/a')
    expect(screen.getByRole('link', { name: /วิทยาลัย ข/ })).toHaveTextContent('ไม่มีโลโก้')
  })

  it('renders nothing without items', () => {
    const { container } = render(<MemoryRouter><AvatarRail label="ว่าง" items={[]} /></MemoryRouter>)
    expect(container).toBeEmptyDOMElement()
  })

  it('skeleton is a busy list', () => {
    render(<AvatarRailSkeleton count={3} />)
    expect(screen.getByRole('list', { name: 'กำลังโหลด' })).toHaveAttribute('aria-busy', 'true')
  })
})
