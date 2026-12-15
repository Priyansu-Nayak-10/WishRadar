import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './styles/designSystem.css'
import App from './App.jsx'
import ErrorBoundary from './components/ErrorBoundary.jsx'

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

