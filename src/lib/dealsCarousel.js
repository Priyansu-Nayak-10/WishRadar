/**
 * Pure helpers for DealsHeroCard carousel navigation, swipe thresholds, and autoplay state.
 */

export const AUTOPLAY_INTERVAL_MS = 6000
export const DRAG_CLICK_THRESHOLD_PX = 8
export const SWIPE_DISTANCE_THRESHOLD_PX = 40
export const SWIPE_FLICK_VELOCITY = 0.35

export function wrapSlideIndex(index, count) {
  if (!Number.isFinite(count) || count <= 0) return 0
  return ((index % count) + count) % count
}

export function isDragGesture(distancePx, thresholdPx = DRAG_CLICK_THRESHOLD_PX) {
  return Math.abs(Number(distancePx) || 0) >= thresholdPx
}

export function resolveSwipeDelta({
  deltaX = 0,
  velocityX = 0,
  thresholdPx = SWIPE_DISTANCE_THRESHOLD_PX,
  flickVelocity = SWIPE_FLICK_VELOCITY,
} = {}) {
  if (deltaX <= -thresholdPx || velocityX <= -flickVelocity) return 1
  if (deltaX >= thresholdPx || velocityX >= flickVelocity) return -1
  return 0
}

export function shouldAutoAdvance({
  count = 0,
  isPaused = false,
  isTabHidden = false,
  reducedMotion = false,
} = {}) {
  return count >= 2 && !isPaused && !isTabHidden && !reducedMotion
}
