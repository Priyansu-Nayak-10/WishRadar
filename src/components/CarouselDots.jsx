import '../styles/carouselDots.css'

/**
 * Shared carousel pagination dots (matches Home hero carousel styling).
 * Keeps visual 6px/18px pill dots with >= 44px touch targets via ::after.
 */
export default function CarouselDots({
  slides = [],
  activeIndex = 0,
  onSelect,
  centered = false,
  ariaLabel = 'Slide pagination',
}) {
  if (!Array.isArray(slides) || slides.length <= 1) return null

  return (
    <div
      className={`home-hero-controls ${centered ? 'home-hero-controls--centered' : ''}`.trim()}
      role="tablist"
      aria-label={ariaLabel}
    >
      {slides.map((slide, index) => {
        const isActive = activeIndex === index
        return (
          <button
            type="button"
            key={slide?.id || slide?.itadId || index}
            role="tab"
            aria-selected={isActive}
            aria-current={isActive ? 'true' : undefined}
            aria-label={`Go to slide ${index + 1}`}
            className={`home-hero-dot ${isActive ? 'is-active' : ''}`}
            onClick={() => onSelect?.(index)}
          >
            <span className="home-hero-dot__inner" aria-hidden="true" />
          </button>
        )
      })}
    </div>
  )
}
