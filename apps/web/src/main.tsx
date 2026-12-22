import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createBrowserRouter, RouterProvider } from 'react-router-dom'
import './index.css'
import { routes } from './app/router'
import { AuthProvider } from './features/auth/useAuth'
import { Toaster } from './components/ui/Toaster'
import { TopProgress } from './components/TopProgress'
import { DemoBanner } from './features/auth/DemoPicker'
import { DEMO } from './lib/demo'
import { defaultStaleTime } from './lib/freshness'
import { RouteError } from './app/RouteError'
import { reloadForNewBuild } from './lib/chunkReload'

// Web fonts load off the critical path (index.html); text shows in the system font first (font-display: swap).
document.getElementById('webfonts')?.setAttribute('media', 'all')
// A printed verify result is evidence: show the folded technical details on paper (DESIGN_SYSTEM §8).
window.addEventListener('beforeprint', () => document.querySelectorAll('details').forEach((d) => { d.open = true }))

const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: defaultStaleTime, retry: 1, refetchOnWindowFocus: false } } })
// One error page for every route; a stale chunk after a deploy reloads the page once.
const router = createBrowserRouter([{ errorElement: <RouteError />, children: routes }])
window.addEventListener('vite:preloadError', (e) => {
  if (reloadForNewBuild()) e.preventDefault()
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <TopProgress />
      {DEMO && <DemoBanner />}
      <AuthProvider>
        <RouterProvider router={router} />
        <Toaster />
      </AuthProvider>
    </QueryClientProvider>
  </StrictMode>,
)
