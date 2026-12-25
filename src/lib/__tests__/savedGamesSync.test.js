import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  computeSyncedListUpdate,
  mergeSavedGames,
  syncListDiffToSupabase,
} from '../savedGamesSync.js'

function createMockSupabase({ failSelect = false, failUpsert = false } = {}) {
  const upserts = []
  const deletes = []

  return {
    upserts,
    deletes,
    from(table) {
      assert.equal(table, 'saved_games')
      return {
        select() {
          return {
            async eq() {
              if (failSelect) return { data: null, error: new Error('Initial sync failed') }
              return { data: [], error: null }
            },
          }
        },
        async upsert(rows) {
          if (failUpsert) return { error: new Error('Upsert failed') }
          upserts.push(...rows)
          return { error: null }
        },
        delete() {
          const filters = {}
          const chain = {
            eq(col, val) {
              filters[col] = val
              if (col === 'title_key') {
                deletes.push({ ...filters })
                return Promise.resolve({ error: null })
              }
              return chain
            },
          }
          return chain
        },
      }
    },
  }
}

describe('savedGamesSync (AUD-08)', () => {
  it('enforces wishlist/library exclusivity in computeSyncedListUpdate without side effects', () => {
    const ownedGames = [{ title: 'Elden Ring' }]
    const currentWishlist = [{ title: 'Hades' }]

    const nextWishlist = computeSyncedListUpdate({
      currentGames: currentWishlist,
      updater: (prev) => [...prev, { title: 'Elden Ring' }, { title: 'Hollow Knight' }],
      listType: 'wishlist',
      ownedGames,
    })

    assert.deepEqual(
      nextWishlist.map((g) => g.title),
      ['Hades', 'Hollow Knight']
    )
  })

  it('syncListDiffToSupabase upserts added items and deletes removed items outside state updater', async () => {
    const supabase = createMockSupabase()
    const currentGames = [{ title: 'Hades' }, { title: 'Celeste' }]
    const nextGames = [{ title: 'Hades' }, { title: 'Hollow Knight' }]

    await syncListDiffToSupabase({
      supabase,
      userId: 'user-1',
      listType: 'wishlist',
      currentGames,
      nextGames,
    })

    assert.equal(supabase.upserts.length, 2)
    assert.deepEqual(
      supabase.deletes.map((d) => d.title_key),
      ['celeste']
    )
  })

  it('merges guest games into cloud on first sign-in and keeps library over wishlist', () => {
    const localLib = [{ title: 'Elden Ring', platform: 'PC' }]
    const dbRows = [
      { list_type: 'wishlist', title: 'Elden Ring', platform: 'PC' },
      { list_type: 'wishlist', title: 'Hades', platform: 'PC' },
    ]

    const mergedLib = mergeSavedGames(localLib, dbRows, 'library', true)
    const mergedWish = mergeSavedGames([], dbRows, 'wishlist', true).filter(
      (g) => !mergedLib.some((l) => l.title === g.title)
    )

    assert.deepEqual(mergedLib.map((g) => g.title), ['Elden Ring'])
    assert.deepEqual(mergedWish.map((g) => g.title), ['Hades'])
  })

  it('propagates Supabase sync error instead of swallowing it', async () => {
    const supabase = createMockSupabase({ failUpsert: true })
    await assert.rejects(
      () =>
        syncListDiffToSupabase({
          supabase,
          userId: 'user-1',
          listType: 'wishlist',
          currentGames: [],
          nextGames: [{ title: 'Hades' }],
        }),
      /Upsert failed/
    )
  })
})
