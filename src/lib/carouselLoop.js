/**
 * Pure helper functions for the infinite forward-looping carousel.
 * Handles clone-assisted forward looping, backward wraparound, and dot normalization.
 */

/**
 * Returns the next slide index.
 * When on the last real slide (count - 1), returns `count` (the clone index).
 */
export function getNextSlideIndex(currentIndex, count) {
  if (!count || count <= 1) return 0
  if (currentIndex >= count - 1) {
    return count // Move forward onto the clone
  }
  return currentIndex + 1
}

/**
 * Returns the previous navigation targets.
 * When on slide 0, requires an instant jump to the clone position (index `count`),
 * followed by a smooth scroll back to `count - 1`.
 */
export function getPrevSlideTarget(currentIndex, count) {
  if (!count || count <= 1) return { jumpTo: null, scrollTo: 0 }
  if (currentIndex <= 0) {
    return { jumpTo: count, scrollTo: count - 1 }
  }
  return { jumpTo: null, scrollTo: currentIndex - 1 }
}

/**
 * Normalizes any slide index (including the clone at index `count`)
 * to the corresponding active dot index in range [0, count - 1].
 */
export function normalizeActiveDotIndex(index, count) {
  if (!count || count <= 0) return 0
  return ((index % count) + count) % count
}

/**
 * Checks whether an index represents the appended clone slide.
 */
export function isCloneIndex(index, count) {
  return count > 1 && index === count
}
