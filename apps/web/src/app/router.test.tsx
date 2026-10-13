import { render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it } from 'vitest';
import { routes } from './router';

const renderAt = (path: string) =>
  render(<RouterProvider router={createMemoryRouter(routes, { initialEntries: [path] })} />);

describe('routes', () => {
  it('renders the home page at /', async () => {
    renderAt('/');
    expect(await screen.findByRole('heading', { level: 1, name: 'CertChain' })).toBeInTheDocument();
  });

  it('renders the Thai not-found page for unknown paths', async () => {
    renderAt('/does-not-exist');
    expect(await screen.findByText('ไม่พบหน้าที่ต้องการ')).toBeInTheDocument();
  });
});
