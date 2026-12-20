import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { isAlertDue } from '../wishlistAlerts.js'
import {
  buildAlertMessage,
  buildFreeGameAlertCandidates,
  buildSentAlertKeySet,
  buildWindowsFromSnapshots,
  computeHoursLeft,
  createRateLimiter,
  filterConnectionsForMode,
  hasAlreadySentAlert,
  isExpiredDeal,
  isOwnedTitle,
  normalizeOwnedTitle,
  resolveFreeGameWindowsWithFirstSeen,
  resolveWindowStart,
  selectBotTokenForUser,
  sendPhotoOrText,
  sendWithRetries,
  shouldSendFreeGameForUser,
  shouldSendWishlistDealForUser,
  shouldSkipMidWindowForRecentLateDayBefore,
} from '../../../scripts/lib/telegramAlertHelpers.mjs'

describe('telegramAlertHelpers', () => {
  it('merges Epic and GamerPower windows with the same dedupeKey and keeps Epic start/end', () => {
    const epic = {
      current: [
        {
          id: 'epic-1',
          title: 'Bread and Fred',
          slug: 'bread-and-fred',
          startDate: '2026-11-26T16:00:00.000Z',
          endDate: '2026-12-03T16:00:00.000Z',
          image: '',
        },
        {
          id: 'epic-2',
          title: 'Contractor: The Clean Up Part II',
          slug: 'contractor-2',
          startDate: '2026-11-26T16:00:00.000Z',
          endDate: '2026-12-03T16:00:00.000Z',
          image: 'https://cdn.example/c2.jpg',
        },
      ],
      upcoming: [],
    }
    const gamerPower = {
      games: [
        {
          id: 9001,
          title: 'Bread and Fred (Epic Games) Giveaway',
          type: 'Game',
          platforms: 'PC, Epic Games Store',
          worth: '$4.99',
          end_date: '2026-12-03 23:59:00',
          open_giveaway_url: 'https://www.gamerpower.com/open/bread-and-fred',
          thumbnail: 'https://www.gamerpower.com/offers/1/bf.jpg',
        },
        {
          id: 9002,
          title: 'Contractor: The Clean Up Part 2 (Epic Games) Giveaway',
          type: 'Game',
          platforms: 'PC, Epic Games Store',
          end_date: '2026-12-03 23:59:00',
          open_giveaway_url: 'https://www.gamerpower.com/open/contractor-2',
        },
      ],
    }

    const windows = buildWindowsFromSnapshots({ epic, gamerPower })
    assert.equal(windows.length, 2)

    const bread = windows.find((w) => w.title === 'Bread and Fred')
    assert.ok(bread)
    assert.equal(bread.source, 'Epic Games Store')
    assert.equal(bread.start_at, '2026-11-26T16:00:00.000Z')
    assert.equal(bread.end_at, '2026-12-03T16:00:00.000Z')
    assert.equal(bread.image, 'https://www.gamerpower.com/offers/1/bf.jpg')
    assert.equal(bread.worth, '$4.99')
    assert.equal(bread.game_key, 'title:bread and fred')
    assert.equal(bread.legacy_keys.length, 2)
  })

  it('excludes mobile, DLC, Loot, and cleans store/giveaway suffixes from titles', () => {
    const gamerPower = {
      games: [
        {
          id: 1,
          title: 'A Tiny Sticker Tale (Mobile) Giveaway',
          type: 'Game',
          platforms: 'Android, iOS',
          end_date: '2026-12-03 23:59:00',
        },
        {
          id: 2,
          title: 'Firestone: Free $100 Welcome Gift',
          type: 'DLC',
          platforms: 'PC, Steam',
          end_date: '2026-12-03 23:59:00',
        },
        {
          id: 3,
          title: 'World of Warships: Black Friday Giveaway',
          type: 'Loot',
          platforms: 'PC',
          end_date: '2026-12-04 23:59:00',
        },
        {
          id: 4,
          title: 'Last Room (IndieGala) Giveaway',
          type: 'Game',
          platforms: 'PC, DRM-Free',
          end_date: '2026-12-04 23:59:00',
          open_giveaway_url: 'https://www.gamerpower.com/open/last-room',
        },
      ],
    }

    const windows = buildWindowsFromSnapshots({ epic: {}, gamerPower })
    assert.equal(windows.length, 1)
    assert.equal(windows[0].title, 'Last Room')
  })

  it('treats legacy source-based sent_alerts keys as already sent', () => {
    const window = {
      game_key: 'title:bread and fred',
      legacy_keys: ['epic:epic-1:2026-11-26T16:00:00.000Z:2026-12-03T16:00:00.000Z'],
    }
    const sentKeys = new Set([
      'user-1|epic:epic-1:2026-11-26T16:00:00.000Z:2026-12-03T16:00:00.000Z|2026-11-26T16:00:00.000Z|mid_window',
    ])

    assert.equal(
      hasAlreadySentAlert({
        sentKeys,
        userId: 'user-1',
        window,
        windowStart: '2026-11-26T16:00:00.000Z',
        alertKind: 'mid_window',
      }),
      true
    )
    assert.equal(
      hasAlreadySentAlert({
        sentKeys,
        userId: 'user-1',
        window,
        windowStart: '2026-11-26T16:00:00.000Z',
        alertKind: 'ending_soon',
      }),
      false
    )
  })

  it('builds a free-game alert with escaped HTML, price, IST time, and two buttons', () => {
    const window = {
      title: 'Game & <Friends>',
      platform: 'PC, PlayStation 5, Xbox One',
      store: 'Epic Games Store',
      image: 'https://cdn.example/game.jpg',
      worth: { amount: 539, currency: 'INR' },
      start_at: '2026-12-03T16:00:00.000Z',
      end_at: '2026-12-10T18:00:00.000Z',
      link: 'https://store.epicgames.com/en-US/p/hollow-knight',
    }
    const message = buildAlertMessage({
      kind: 'mid_window',
      window,
      now: new Date('2026-12-10T17:30:00.000Z'),
    })

    assert.equal(message.photo, window.image)
    assert.equal(message.parseMode, 'HTML')
    assert.match(message.text, /^STILL FREE\n/)
    assert.match(message.text, /<b>Game &amp; &lt;Friends&gt;<\/b>/)
    assert.match(message.text, /Epic Games Store - PC \/ PlayStation \/ Xbox/)
    assert.match(message.text, /Normally ₹539, now FREE/)
    assert.match(message.text, /Under 1 hour left · Ends 10 Dec 2026, 11:30 PM IST/)
    assert.deepEqual(
      message.replyMarkup.inline_keyboard[0].map((button) => button.text),
      ['Claim now', 'Open WishRadar']
    )
    assert.equal(message.replyMarkup.inline_keyboard[0][1].url, 'https://wishradar.vercel.app')
  })

  it('labels day_before as FREE NOW, mid_window as STILL FREE, and ending_soon with hours', () => {
    const window = {
      title: 'Hollow Knight',
      platform: 'Epic',
      start_at: '2026-12-03T16:00:00.000Z',
      end_at: '2026-12-10T16:00:00.000Z',
      link: 'https://store.epicgames.com/en-US/p/hollow-knight',
    }
    const freeNow = buildAlertMessage({
      kind: 'day_before',
      window,
      now: new Date('2026-12-03T16:00:00.000Z'),
    })
    assert.match(freeNow.text, /^FREE NOW\n/)
    assert.ok(!freeNow.text.includes('FREE TOMORROW'))

    const stillFree = buildAlertMessage({
      kind: 'mid_window',
      window,
      now: new Date('2026-12-07T04:00:00.000Z'),
    })
    assert.match(stillFree.text, /^STILL FREE\n/)

    const ending = buildAlertMessage({
      kind: 'ending_soon',
      window,
      now: new Date('2026-12-10T10:20:00.000Z'),
      endingHours: 6,
    })
    assert.match(ending.text, /^ENDING IN 6 HOURS\n/)
    assert.match(ending.text, /Ends 10 Dec 2026, 09:30 PM IST/)

    const underOneHour = buildAlertMessage({
      kind: 'ending_soon',
      window: { ...window, end_at: '2026-12-10T18:00:00.000Z' },
      now: new Date('2026-12-10T17:45:00.000Z'),
    })
    assert.match(underOneHour.text, /^ENDING IN 1 HOUR\n/)
    assert.match(underOneHour.text, /Under 1 hour left/)
  })

  it('never fires before start_at, fires at start_at, and skips mid_window for <72h offers', () => {
    const sevenDay = {
      start_at: '2026-12-03T16:00:00.000Z',
      end_at: '2026-12-10T16:00:00.000Z',
    }
    const sevenCandidates = buildFreeGameAlertCandidates(sevenDay)
    assert.deepEqual(sevenCandidates.map(({ kind }) => kind), ['day_before', 'mid_window', 'ending_soon'])
    assert.equal(sevenCandidates[0].target.toISOString(), '2026-12-03T16:00:00.000Z')

    assert.equal(
      isAlertDue({
        kind: 'day_before',
        target: sevenCandidates[0].target,
        end: new Date(sevenDay.end_at),
        candidates: sevenCandidates,
        now: new Date('2026-12-03T15:59:59.000Z'),
      }),
      false
    )
    assert.equal(
      isAlertDue({
        kind: 'day_before',
        target: sevenCandidates[0].target,
        end: new Date(sevenDay.end_at),
        candidates: sevenCandidates,
        now: new Date('2026-12-03T16:00:00.000Z'),
      }),
      true
    )

    const shortOffer = {
      start_at: '2026-12-03T16:00:00.000Z',
      end_at: '2026-12-04T16:00:00.000Z',
    }
    assert.deepEqual(
      buildFreeGameAlertCandidates(shortOffer).map(({ kind }) => kind),
      ['day_before', 'ending_soon']
    )
  })

  it('handles GamerPower first_seen, changed end_date, N/A end_date, and first deployment safely', () => {
    const now = new Date('2026-12-14T08:00:00.000Z')
    const rawWindows = [
      { game_key: 'title:new gp', title: 'New GP', start_at: null, end_at: '2026-12-20T16:00:00.000Z' },
      { game_key: 'title:na gp', title: 'NA GP', start_at: null, end_at: null },
      { game_key: 'title:changed end', title: 'Changed End', start_at: null, end_at: '2026-12-25T16:00:00.000Z' },
      { game_key: 'title:already live', title: 'Already Live', start_at: null, end_at: '2026-12-18T16:00:00.000Z' },
      { game_key: 'title:reoffered', title: 'Reoffered', start_at: null, end_at: '2026-12-22T16:00:00.000Z' },
    ]
    const existingWindows = [
      { game_key: 'title:changed end', start_at: '2026-12-12T00:00:00.000Z', end_at: '2026-12-19T16:00:00.000Z', updated_at: '2026-12-12T00:00:00.000Z' },
      { game_key: 'title:already live', start_at: null, end_at: '2026-12-18T16:00:00.000Z', updated_at: '2026-12-13T00:00:00.000Z' },
      { game_key: 'title:reoffered', start_at: '2026-11-01T00:00:00.000Z', end_at: '2026-11-08T00:00:00.000Z', updated_at: '2026-11-01T00:00:00.000Z' },
    ]
    const resolved = resolveFreeGameWindowsWithFirstSeen({ windows: rawWindows, existingWindows, now })
    const byKey = new Map(resolved.map((w) => [w.game_key, w]))

    assert.equal(byKey.get('title:new gp').start_at, now.toISOString())
    assert.equal(byKey.get('title:new gp').skipFirstAlert, false)
    assert.equal(byKey.get('title:na gp').skipFirstAlert, true)
    assert.equal(buildFreeGameAlertCandidates(byKey.get('title:na gp')).length, 0)
    assert.equal(byKey.get('title:changed end').start_at, '2026-12-12T00:00:00.000Z')
    assert.equal(byKey.get('title:changed end').skipFirstAlert, false)
    assert.equal(byKey.get('title:already live').start_at, '2026-12-13T00:00:00.000Z')
    assert.equal(byKey.get('title:already live').skipFirstAlert, true)
    assert.equal(byKey.get('title:reoffered').start_at, now.toISOString())
    assert.equal(byKey.get('title:reoffered').skipFirstAlert, false)
  })

  it('allows same title in a different window and dedupes null-start_at windows stably', () => {
    const win1 = {
      game_key: 'title:hollow knight',
      start_at: '2026-11-01T16:00:00.000Z',
      end_at: '2026-11-08T16:00:00.000Z',
      legacy_keys: [],
    }
    const win2 = {
      game_key: 'title:hollow knight',
      start_at: '2026-12-20T16:00:00.000Z',
      end_at: '2026-12-27T16:00:00.000Z',
      legacy_keys: [],
    }
    const gpNoStart = {
      game_key: 'title:dead age 2',
      start_at: null,
      end_at: '2026-11-30T23:59:00.000Z',
      legacy_keys: ['gamerpower:3800:2026-11-30T23:59:00.000Z'],
    }

    const sentKeys = buildSentAlertKeySet([
      {
        user_id: 'u1',
        game_key: 'title:hollow knight',
        window_start: '2026-11-01T16:00:00+00:00',
        alert_kind: 'day_before',
      },
      {
        user_id: 'u1',
        game_key: 'gamerpower:3800:2026-11-30T23:59:00.000Z',
        window_start: '2026-11-30T23:59:00+00:00',
        alert_kind: 'ending_soon',
      },
    ])

    // Same window & kind -> blocked
    assert.equal(
      hasAlreadySentAlert({
        sentKeys,
        userId: 'u1',
        window: win1,
        windowStart: resolveWindowStart(win1),
        alertKind: 'day_before',
      }),
      true
    )
    // Different window for same title -> NOT blocked
    assert.equal(
      hasAlreadySentAlert({
        sentKeys,
        userId: 'u1',
        window: win2,
        windowStart: resolveWindowStart(win2),
        alertKind: 'day_before',
      }),
      false
    )
    // Window without start_at -> stable non-null windowStart & matches legacy key across runs
    const gpStart = resolveWindowStart(gpNoStart)
    assert.equal(gpStart, '2026-11-30T23:59:00.000Z')
    assert.equal(
      hasAlreadySentAlert({
        sentKeys,
        userId: 'u1',
        window: gpNoStart,
        windowStart: gpStart,
        alertKind: 'ending_soon',
      }),
      true
    )
  })

  it('builds deal alerts with old/new prices and only confirms lowest-ever when supported', () => {
    const msg = buildAlertMessage({
      kind: 'wishlist_deal',
      title: 'Hades II',
      platform: 'PC',
      deal: {
        store: 'Steam',
        price: 650,
        regular: 1300,
        cut: 50,
        historyLow: 650,
        isLowestEver: true,
        expiry: '2026-12-04T18:00:00.000Z',
        url: 'https://store.steampowered.com/app/1145350/Hades_II/',
      },
      now: new Date('2026-12-04T12:00:00.000Z'),
    })
    assert.match(msg.text, /^PRICE DROP\n/)
    assert.match(msg.text, /Was ₹1,300, now ₹650 \(-50%\)/)
    assert.match(msg.text, /Lowest ever/)
    assert.equal(msg.buttonLabel, 'View deal')
    assert.equal(msg.urlHost, 'store.steampowered.com')
    assert.equal(msg.replyMarkup.inline_keyboard[0][0].text, 'View deal')

    const ordinaryDeal = buildAlertMessage({
      kind: 'wishlist_deal',
      title: 'Some Game',
      deal: { store: 'Steam', price: 100, cut: 25, url: 'https://store.steampowered.com/' },
    })
    assert.match(ordinaryDeal.text, /Now ₹100 \(-25%\)/)
    assert.ok(!ordinaryDeal.text.includes('Lowest ever'))
    assert.ok(!ordinaryDeal.text.includes('Was ₹0'))
    const zeroOriginal = buildAlertMessage({
      kind: 'wishlist_deal',
      title: 'Some Game',
      deal: { store: 'Steam', price: 100, regular: 0, cut: 25 },
    })
    assert.ok(!zeroOriginal.text.includes('Was FREE'))
  })

  it('omits unknown free-game worth and handles invalid links without sending broken buttons', () => {
    const message = buildAlertMessage({
      kind: 'mid_window',
      window: {
        title: 'Unknown Worth',
        platform: 'PC',
        worth: null,
        image: 'http://insecure.example/game.jpg',
        link: 'javascript:alert(1)',
      },
    })
    assert.equal(message.photo, null)
    assert.ok(!message.text.includes('Normally'))
    assert.match(message.text, /Now FREE/)
    assert.deepEqual(message.replyMarkup.inline_keyboard[0], [
      { text: 'Open WishRadar', url: 'https://wishradar.vercel.app' },
    ])

    const knownGamerPowerWorth = buildAlertMessage({
      kind: 'mid_window',
      window: { title: 'Known Worth', platform: 'PC', worth: '$3.99' },
    })
    assert.match(knownGamerPowerWorth.text, /Normally \$3\.99, now FREE/)
  })

  it('escapes special characters and safely truncates long photo captions', () => {
    const message = buildAlertMessage({
      kind: 'mid_window',
      window: {
        title: `Game & <Friends> " ${'A'.repeat(1500)}`,
        platform: 'PC',
        image: 'https://cdn.example/game.jpg',
      },
    })
    assert.ok(message.text.length <= 1024)
    assert.match(message.text, /&amp; &lt;Friends&gt; &quot;/)
    assert.equal((message.text.match(/<b>/g) || []).length, 1)
    assert.equal((message.text.match(/<\/b>/g) || []).length, 1)

    const textMessage = buildAlertMessage({
      kind: 'mid_window',
      window: { title: 'B'.repeat(10000), platform: 'PC' },
    })
    assert.ok(textMessage.text.length <= 4096)
    assert.equal((textMessage.text.match(/<\/b>/g) || []).length, 1)
  })

  it('supports PC, PlayStation, and Xbox labels', () => {
    for (const [platform, expected] of [
      ['PC', 'PC'],
      ['PlayStation 5', 'PlayStation'],
      ['Xbox Series X', 'Xbox'],
    ]) {
      const message = buildAlertMessage({
        kind: 'mid_window',
        window: { title: 'Game', platform },
      })
      assert.match(message.text, new RegExp(`Store - ${expected}`))
    }
  })

  it('falls back from a rejected photo to HTML text using mocked Telegram calls', async () => {
    const calls = []
    const result = await sendPhotoOrText({
      chatId: 'mock-chat',
      payload: {
        photo: 'https://cdn.example/game.jpg',
        text: '<b>Sample</b>',
        parseMode: 'HTML',
        replyMarkup: { inline_keyboard: [[{ text: 'Open WishRadar', url: 'https://wishradar.vercel.app' }]] },
      },
      sendFn: async (chatId, method, body) => {
        calls.push({ chatId, method, body })
        return { status: calls.length === 1 ? 400 : 200, ok: calls.length !== 1 }
      },
    })
    assert.equal(result.status, 200)
    assert.deepEqual(calls.map((call) => call.method), ['sendPhoto', 'sendMessage'])
    assert.equal(calls[1].body.text, '<b>Sample</b>')
    assert.equal(calls[1].body.parse_mode, 'HTML')
  })

  it('creates three alert candidates only when the free window has both dates', () => {
    const window = {
      start_at: '2026-12-03T16:00:00.000Z',
      end_at: '2026-12-10T16:00:00.000Z',
    }
    const candidates = buildFreeGameAlertCandidates(window)
    assert.deepEqual(candidates.map(({ kind }) => kind), ['day_before', 'mid_window', 'ending_soon'])
    for (const candidate of candidates) {
      assert.equal(
        isAlertDue({
          kind: candidate.kind,
          target: candidate.target,
          end: new Date(window.end_at),
          candidates,
          now: candidate.target,
        }),
        true
      )
    }
    assert.deepEqual(
      buildFreeGameAlertCandidates({ start_at: null, end_at: '2026-12-10T16:00:00.000Z' })
        .map(({ kind }) => kind),
      ['ending_soon']
    )
  })

  it('matches owned editions and Part II/Part 2, then respects notification preferences', () => {
    const owned = new Set([normalizeOwnedTitle('The Last of Us Part II Deluxe Edition')])
    assert.equal(isOwnedTitle(owned, 'The Last of Us Part 2'), true)
    assert.equal(isOwnedTitle(owned, 'The Last of Us Part 2: Left Behind DLC'), true)

    const window = { title: 'Hollow Knight', platform: 'PC, Steam' }
    assert.equal(shouldSendFreeGameForUser({ setting: { enabled: false }, window }), false)
    assert.equal(shouldSendFreeGameForUser({ setting: { enabled: true, mode: 'all' }, window }), true)
    assert.equal(
      shouldSendFreeGameForUser({
        setting: { enabled: true, mode: 'wishlist' },
        window,
        wishlistTitles: new Set(),
      }),
      false
    )
    assert.equal(
      shouldSendFreeGameForUser({
        setting: { enabled: true, mode: 'platform', platforms: ['Xbox'] },
        window,
      }),
      false
    )
    assert.equal(
      shouldSendWishlistDealForUser({
        setting: { enabled: true, mode: 'platform', platforms: ['PC'] },
        game: { title: 'Hollow Knight', platform: 'PC' },
        ownedTitles: new Set(),
      }),
      true
    )
    assert.equal(
      shouldSendWishlistDealForUser({
        setting: { enabled: true, mode: 'all' },
        game: { title: 'Hollow Knight', notify: false },
        ownedTitles: new Set(),
      }),
      false
    )
  })

  it('rejects expired deals and permits active or undated deals', () => {
    const now = new Date('2026-12-04T18:00:00.000Z')
    assert.equal(isExpiredDeal({ expiry: '2026-12-04T17:59:59.000Z' }, now), true)
    assert.equal(isExpiredDeal({ expiry: '2026-12-04T18:00:01.000Z' }, now), false)
    assert.equal(isExpiredDeal({ expiry: null }, now), false)
  })

  it('computes hoursLeft with Math.ceil and minimum 1', () => {
    const end = new Date('2026-12-03T16:00:00.000Z')
    assert.equal(computeHoursLeft(end, new Date('2026-12-03T15:50:00.000Z')), 1)
    assert.equal(computeHoursLeft(end, new Date('2026-12-03T10:15:00.000Z')), 6)
  })

  it('enforces >= 1100ms per-chat spacing in rate limiter', async () => {
    let clock = 10000
    const sleeps = []
    const limiter = createRateLimiter({
      perChatMs: 1100,
      minGlobalGapMs: 50,
      now: () => clock,
      sleep: async (ms) => {
        sleeps.push(ms)
        clock += ms
      },
    })

    await limiter.wait('chat-1')
    clock += 200 // only 200ms elapsed since last send to chat-1
    await limiter.wait('chat-1')
    assert.deepEqual(sleeps, [900])
  })

  it('retries 429 using retryAfter and succeeds on 2nd attempt', async () => {
    const sleeps = []
    let calls = 0
    const res = await sendWithRetries({
      chatId: 'chat-1',
      payload: { text: 'hi' },
      sleep: async (ms) => sleeps.push(ms),
      sendFn: async () => {
        calls++
        if (calls === 1) return { status: 429, ok: false, retryAfter: 4 }
        return { status: 200, ok: true }
      },
    })

    assert.equal(res.ok, true)
    assert.equal(res.retried, true)
    assert.equal(res.givenUp, false)
    assert.deepEqual(sleeps, [5000])
  })

  it('gives up after 3 failed 429 attempts without throwing', async () => {
    const sleeps = []
    let calls = 0
    const res = await sendWithRetries({
      chatId: 'chat-1',
      payload: { text: 'hi' },
      sleep: async (ms) => sleeps.push(ms),
      sendFn: async () => {
        calls++
        return { status: 429, ok: false, retryAfter: 1 }
      },
    })

    assert.equal(calls, 3)
    assert.equal(res.ok, false)
    assert.equal(res.givenUp, true)
    assert.deepEqual(sleeps, [2000, 2000])
  })

  it('calls on403 on HTTP 403 without retrying', async () => {
    let blockedChat = null
    let calls = 0
    const res = await sendWithRetries({
      chatId: 'chat-403',
      payload: { text: 'hi' },
      sleep: async () => {},
      on403: async (id) => {
        blockedChat = id
      },
      sendFn: async () => {
        calls++
        return { status: 403, ok: false }
      },
    })

    assert.equal(calls, 1)
    assert.equal(res.ok, false)
    assert.equal(res.status, 403)
    assert.equal(res.givenUp, true)
    assert.equal(blockedChat, 'chat-403')
  })

  it('deactivates only on allow-listed permanent 400 descriptions without retrying', async () => {
    const permanentDescriptions = [
      'Bad Request: chat not found',
      'Bad Request: user is deactivated',
      'Forbidden: bot was blocked by the user',
      "Bad Request: bot can't initiate conversation with a user",
    ]
    for (const description of permanentDescriptions) {
      let inactiveChat = null
      let calls = 0
      const res = await sendWithRetries({
        chatId: 'chat-400',
        payload: { text: 'safe' },
        sleep: async () => {},
        on400: async (id) => {
          inactiveChat = id
        },
        sendFn: async () => {
          calls++
          return { status: 400, ok: false, description }
        },
      })

      assert.equal(calls, 1)
      assert.equal(res.status, 400)
      assert.equal(res.givenUp, true)
      assert.equal(res.permanent, true)
      assert.equal(inactiveChat, 'chat-400')
    }
  })

  it('does NOT deactivate a connection on non-permanent 400 errors (e.g. bad HTML) and sanitizes reason', async () => {
    let inactiveChat = null
    let calls = 0
    const res = await sendWithRetries({
      chatId: 'chat-400-html',
      payload: { text: '<b>oops' },
      sleep: async () => {},
      on400: async (id) => {
        inactiveChat = id
      },
      sendFn: async () => {
        calls++
        return {
          status: 400,
          ok: false,
          description: "Bad Request: can't parse entities via bot12345:SECRET_TOKEN",
        }
      },
    })

    assert.equal(calls, 1)
    assert.equal(res.status, 400)
    assert.equal(res.givenUp, true)
    assert.equal(res.permanent, false)
    assert.equal(inactiveChat, null)
    assert.ok(!res.reason.includes('SECRET_TOKEN'))
    assert.ok(res.reason.includes('[REDACTED]'))
  })

  it('selects bot token per user without falling back from dev to main', () => {
    assert.deepEqual(
      selectBotTokenForUser(
        { user_id: 'u1', telegram_bot: 'main' },
        { mainToken: 'main-tok', devToken: 'dev-tok' }
      ),
      { bot: 'main', token: 'main-tok' }
    )
    assert.deepEqual(
      selectBotTokenForUser(
        { user_id: 'u2' },
        { mainToken: 'main-tok', devToken: 'dev-tok' }
      ),
      { bot: 'main', token: 'main-tok' }
    )
    assert.deepEqual(
      selectBotTokenForUser(
        { user_id: 'u3', telegram_bot: 'dev' },
        { mainToken: 'main-tok', devToken: 'dev-tok' }
      ),
      { bot: 'dev', token: 'dev-tok' }
    )
    assert.deepEqual(
      selectBotTokenForUser(
        { user_id: 'u3', telegram_bot: 'dev' },
        { mainToken: 'main-tok', devToken: '' }
      ),
      { bot: 'dev', token: null }
    )
  })

  it('filters connections to dev-only when --dev-only mode is enabled', () => {
    const conns = [
      { user_id: 'u1', telegram_bot: 'main' },
      { user_id: 'u2', telegram_bot: 'dev' },
      { user_id: 'u3' },
    ]
    assert.equal(filterConnectionsForMode(conns, { devOnly: false }).length, 3)
    assert.deepEqual(
      filterConnectionsForMode(conns, { devOnly: true }).map((c) => c.user_id),
      ['u2']
    )
  })
})
