import { lazy, StrictMode, Suspense, type ComponentType } from 'react'
import { createRoot } from 'react-dom/client'
import { Privacy } from './pages/Privacy.tsx'
import { Visitor } from './pages/Visitor.tsx'
import '@fontsource/grandstander/latin-800.css'
import '@fontsource/grandstander/latin-900.css'
import '@fontsource/nunito/latin-600.css'
import '@fontsource/nunito/latin-800.css'
import './style.css'

// Kids only download the visitor page. The club pages load when they are opened.
const pages: Record<string, ComponentType> = {
  '/': Visitor,
  '/privacy': Privacy,
  '/station': lazy(() => import('./pages/Station.tsx')),
  '/stats': lazy(() => import('./pages/Stats.tsx')),
  '/password': lazy(() => import('./pages/Password.tsx')),
}
const Current = pages[location.pathname.replace(/(.)\/$/, '$1')] ?? Visitor

createRoot(document.getElementById('root')!).render(
  <StrictMode><Suspense><Current /></Suspense></StrictMode>,
)
