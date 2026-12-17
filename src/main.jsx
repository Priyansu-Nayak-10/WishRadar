import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './styles/designSystem.css'
import App from './App.jsx'
import ErrorBoundary from './components/ErrorBoundary.jsx'

// Start Deals snapshot fetch in parallel with lazy Deals chunk when landing directly on /deals
if (typeof window !== 'undefined' && window.location.pathname.replace(/\/+$/, '') === '/deals') {
  import('./lib/dealsData.js').then((m) => m.fetchDealsData().catch(() => {}))
}

// Load Google Fonts non-blockingly so initial CSSOM/LCP is never delayed by fonts.googleapis.com
if (typeof document !== 'undefined' && !document.querySelector('link[data-wr-fonts]')) {
  const fontLink = document.createElement('link')
  fontLink.rel = 'stylesheet'
  fontLink.dataset.wrFonts = '1'
  fontLink.href =
    'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=Space+Grotesk:wght@500;600;700&display=swap'
  document.head.appendChild(fontLink)
}

if (
  import.meta.env.PROD &&
  typeof window !== 'undefined' &&
  'serviceWorker' in navigator
) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('/sw.js')
      .then((reg) => {
        if (reg.waiting) {
          window.dispatchEvent(
            new CustomEvent('wishradar:sw-update', { detail: { worker: reg.waiting } })
          )
        }
        reg.addEventListener('updatefound', () => {
          const nextWorker = reg.installing
          if (!nextWorker) return
          nextWorker.addEventListener('statechange', () => {
            if (nextWorker.state === 'installed' && navigator.serviceWorker.controller) {
              window.dispatchEvent(
                new CustomEvent('wishradar:sw-update', { detail: { worker: nextWorker } })
              )
            }
          })
        })
      })
      .catch(() => {
        // Ignore service worker registration failures
      })
  })
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
)

