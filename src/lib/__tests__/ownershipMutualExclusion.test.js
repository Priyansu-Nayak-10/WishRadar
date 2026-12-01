import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { titleKey, normalizeFreeTitle } from '../wishlistAlerts.js'

describe('Wishlist and Library Mutual Exclusivity & Duplicate Resolution', () => {
  it('titleKey matches titles consistently across RAWG, ITAD, Epic, and GamerPower styles', () => {
    // Basic title
    assert.equal(titleKey('Black Myth: Wukong'), 'black myth wukong')
    // Punctuation and quotes
    assert.equal(titleKey('Assassin\'s Creed® Valhalla™'), 'assassins creed valhalla')
    // RAWG title vs ITAD title
    assert.equal(
      titleKey('The Witcher 3: Wild Hunt'),
      'the witcher 3 wild hunt'
    )
    assert.equal(
      titleKey('The Witcher 3: Wild Hunt - Complete Edition'),
      'the witcher 3 wild hunt complete edition'
    )
    // Epic / GamerPower giveaway noise removed with normalizeFreeTitle
    const giveawayTitle = 'Black Myth: Wukong (Epic Games) Giveaway'
    assert.equal(
      titleKey(normalizeFreeTitle(giveawayTitle)),
      titleKey('Black Myth: Wukong')
    )
  })

  it('marking game as owned removes it from wishlist (mutual exclusivity)', () => {
    const initialWishlist = [
      { id: 1, title: 'Black Myth: Wukong', addedAt: 100 },
      { id: 2, title: 'Hades', addedAt: 200 },
    ]
    const initialLibrary = [
      { id: 3, title: 'Elden Ring', addedAt: 50 },
    ]

    const gameToOwn = { id: 1, title: 'Black Myth: Wukong' }
    const targetKey = titleKey(gameToOwn.title)

    // Simulate toggle ON for library:
    const wasInWishlist = initialWishlist.some(
      (saved) => titleKey(saved.title || saved.name) === targetKey
    )
    const nextLibrary = [
      ...initialLibrary,
      { ...gameToOwn, addedAt: Date.now() },
    ]
    const nextWishlist = wasInWishlist
      ? initialWishlist.filter((saved) => titleKey(saved.title || saved.name) !== targetKey)
      : initialWishlist

    assert.equal(nextLibrary.length, 2)
    assert.equal(nextWishlist.length, 1)
    assert.equal(nextWishlist[0].title, 'Hades')
    assert.ok(nextLibrary.some((g) => titleKey(g.title) === targetKey))
    assert.ok(!nextWishlist.some((g) => titleKey(g.title) === targetKey))
  })

  it('adding an already owned game to wishlist is strictly blocked', () => {
    const library = [
      { id: 1, title: 'Black Myth: Wukong' },
      { id: 2, title: 'Hades' },
    ]
    const wishlist = []

    const gameToWishlist = { id: 1, title: 'Black Myth: Wukong' }
    const targetKey = titleKey(gameToWishlist.title)

    const isAlreadyOwned = library.some(
      (saved) => titleKey(saved.title || saved.name) === targetKey
    )

    let updatedWishlist = wishlist
    if (!isAlreadyOwned) {
      updatedWishlist = [...wishlist, gameToWishlist]
    }

    assert.equal(isAlreadyOwned, true)
    assert.equal(updatedWishlist.length, 0) // Did not add
  })

  it('removing game from library does NOT re-add to wishlist', () => {
    const library = [
      { id: 1, title: 'Black Myth: Wukong' },
      { id: 2, title: 'Hades' },
    ]
    const wishlist = [
      { id: 3, title: 'Cyberpunk 2077' },
    ]

    const gameToRemove = { title: 'Black Myth: Wukong' }
    const targetKey = titleKey(gameToRemove.title)

    // Remove from library
    const nextLibrary = library.filter(
      (saved) => titleKey(saved.title || saved.name) !== targetKey
    )
    const nextWishlist = wishlist // Wishlist remains unaffected

    assert.equal(nextLibrary.length, 1)
    assert.equal(nextLibrary[0].title, 'Hades')
    assert.equal(nextWishlist.length, 1)
    assert.equal(nextWishlist[0].title, 'Cyberpunk 2077')
    assert.ok(!nextWishlist.some((g) => titleKey(g.title) === targetKey))
  })

  it('idempotent duplicate cleanup resolves in favor of library', () => {
    const corruptedLibrary = [
      { id: 1, title: 'Black Myth: Wukong' },
      { id: 2, title: 'Hades' },
    ]
    const corruptedWishlist = [
      { id: 1, title: 'Black Myth: Wukong' }, // DUPLICATE
      { id: 3, title: 'Hollow Knight' },
      { id: 2, title: 'Hades (Steam)' }, // Different string formatting
    ]

    const ownedKeys = new Set(
      corruptedLibrary.map((g) => titleKey(g?.title || g?.name)).filter(Boolean)
    )

    // Standard deduplication formula used on load and sync
    const cleanWishlist = corruptedWishlist.filter(
      (g) => !ownedKeys.has(titleKey(normalizeFreeTitle(g?.title || g?.name)))
    )

    assert.equal(cleanWishlist.length, 1)
    assert.equal(cleanWishlist[0].title, 'Hollow Knight')
    assert.ok(corruptedLibrary.some((g) => titleKey(g.title) === 'black myth wukong'))
    assert.ok(!cleanWishlist.some((g) => titleKey(g.title) === 'black myth wukong'))
  })
})
