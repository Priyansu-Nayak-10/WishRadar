import { Component } from 'react'

export default class HeroErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { hasError: false }
  }

  static getDerivedStateFromError() {
    return { hasError: true }
  }

  componentDidCatch(error, errorInfo) {
    if (import.meta.env?.DEV) {
      console.error('HeroErrorBoundary caught an error:', error, errorInfo)
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="home-hero-wrap">
          <div className="lr-art-fallback">WISHRADAR</div>
          <div className="home-hero-overlay" />
          <div className="home-hero-copy">
            <span className="lr-badge lr-badge--lime">WISHRADAR</span>
            <h1>Featured Gaming Radar</h1>
            <p>Track PC deals, free giveaways, and upcoming game alerts.</p>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}
