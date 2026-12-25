import { useEffect, useState } from 'react'

export default function RouteFallback() {
  const [showSpinner, setShowSpinner] = useState(false)
  useEffect(() => {
    const id = window.setTimeout(() => setShowSpinner(true), 150)
    return () => window.clearTimeout(id)
  }, [])
  return (
    <div className="lr-page-loader" role="status" aria-label="Loading page">
      {showSpinner && <div className="lr-page-loader__spinner" />}
    </div>
  )
}
