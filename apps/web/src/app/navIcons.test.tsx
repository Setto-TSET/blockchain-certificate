import { expect, it } from 'vitest'
import { render } from '@testing-library/react'
import { NavIcon } from './navIcons'

// Icons borrowed by pages that are not menus: a missing entry would silently turn into the folder.
it.each(['jobs', 'revoke', 'members', 'dashboard'])('institution/%s still has its own icon', (path) => {
  const draw = (p: string) => render(<NavIcon zone="institution" path={p} />).container.innerHTML
  expect(draw(path)).not.toBe(draw('no-such-path'))
})
