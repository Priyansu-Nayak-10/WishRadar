import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { paginateList } from '../listPagination.js'

describe('paginateList (AUD-20)', () => {
  it('paginates items cleanly and clamps safePage when removing the last item on a page', () => {
    const items = Array.from({ length: 11 }, (_, i) => ({ title: `Game ${i + 1}` }))

    const page2 = paginateList(items, 2, 10)
    assert.equal(page2.safePage, 2)
    assert.equal(page2.totalPages, 2)
    assert.deepEqual(
      page2.items.map((g) => g.title),
      ['Game 11']
    )

    // Remove the last item on page 2 -> clamps back to page 1
    const afterRemove = paginateList(items.slice(0, 10), 2, 10)
    assert.equal(afterRemove.safePage, 1)
    assert.equal(afterRemove.totalPages, 1)
    assert.equal(afterRemove.items.length, 10)
  })

  it('handles empty lists and out-of-range page numbers gracefully', () => {
    const empty = paginateList([], 3, 10)
    assert.equal(empty.safePage, 1)
    assert.equal(empty.totalPages, 1)
    assert.deepEqual(empty.items, [])

    const under = paginateList([{ title: 'A' }], -2, 10)
    assert.equal(under.safePage, 1)
    assert.equal(under.items.length, 1)
  })
})
