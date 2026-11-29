import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  getNextSlideIndex,
  getPrevSlideTarget,
  normalizeActiveDotIndex,
  isCloneIndex,
} from '../carouselLoop.js'

describe('carouselLoop index helpers', () => {
  const count = 5

  it('increments index normally before the last slide', () => {
    assert.equal(getNextSlideIndex(0, count), 1)
    assert.equal(getNextSlideIndex(1, count), 2)
    assert.equal(getNextSlideIndex(2, count), 3)
    assert.equal(getNextSlideIndex(3, count), 4)
  })

  it('navigates onto the clone (index count) when advancing from last slide', () => {
    // When on slide 4 (last real slide in 5 items), next is index 5 (the clone)
    assert.equal(getNextSlideIndex(4, count), 5)
  })

  it('identifies the clone index correctly', () => {
    assert.equal(isCloneIndex(5, count), true)
    assert.equal(isCloneIndex(4, count), false)
    assert.equal(isCloneIndex(0, count), false)
    assert.equal(isCloneIndex(5, 1), false) // only 1 slide has no clone
  })

  it('normalizes dot index so the clone maps back to dot 0', () => {
    assert.equal(normalizeActiveDotIndex(0, count), 0)
    assert.equal(normalizeActiveDotIndex(4, count), 4)
    // Clone at index 5 maps to dot 0
    assert.equal(normalizeActiveDotIndex(5, count), 0)
  })

  it('handles previous navigation targets cleanly', () => {
    // Normal decrement
    const midStep = getPrevSlideTarget(2, count)
    assert.equal(midStep.jumpTo, null)
    assert.equal(midStep.scrollTo, 1)

    // Wraparound from slide 0: instant jump to clone (5), then smooth scroll to slide 4
    const wrapStep = getPrevSlideTarget(0, count)
    assert.equal(wrapStep.jumpTo, 5)
    assert.equal(wrapStep.scrollTo, 4)
  })

  it('handles edge case when count <= 1', () => {
    assert.equal(getNextSlideIndex(0, 1), 0)
    const prev = getPrevSlideTarget(0, 1)
    assert.equal(prev.jumpTo, null)
    assert.equal(prev.scrollTo, 0)
    assert.equal(normalizeActiveDotIndex(0, 1), 0)
  })
})
