import { test, expect } from '@playwright/test'

const MOCK_USER_ID = '00000000-0000-4000-8000-000000000123'
const SUPABASE_AUTH_STORAGE_KEY = 'sb-vaxxjwllizbdxueppnqa-auth-token'

async function setupMockedSupabase(page) {
  const state = {
    profile: {
      id: MOCK_USER_ID,
      display_name: 'RadarTester',
      avatar_id: 'radar',
    },
    notificationSettings: {
      user_id: MOCK_USER_ID,
      enabled: true,
      mode: 'all',
      platforms: ['pc'],
      ending_hours: 6,
      timezone: 'Asia/Kolkata',
      quiet_enabled: false,
      quiet_start: '23:00',
      quiet_end: '07:00',
      digest_mode: 'off',
      digest_hour: 9,
      digest_weekday: 1,
    },
    savedGames: [],
    savedGamesUpserts: [],
    savedGamesDeletes: [],
    notificationSaves: [],
    functionCalls: [],
    passwordUpdates: [],
    failSavedGamesExport: false,
    isAdmin: false,
  }

  const mockUser = {
    id: MOCK_USER_ID,
    aud: 'authenticated',
    role: 'authenticated',
    email: 'radartester@example.com',
    app_metadata: { provider: 'email', providers: ['email'] },
    user_metadata: { full_name: 'RadarTester' },
  }

  const mockSession = {
    access_token: 'mock-access-token',
    refresh_token: 'mock-refresh-token',
    token_type: 'bearer',
    expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    user: mockUser,
  }

  await page.addInitScript(
    ({ key, session }) => {
      window.localStorage.setItem(key, JSON.stringify(session))
    },
    { key: SUPABASE_AUTH_STORAGE_KEY, session: mockSession }
  )

  await page.route('https://*.supabase.co/**', async (route) => {
    const req = route.request()
    const url = new URL(req.url())
    const method = req.method()
    const accept = req.headers()['accept'] || ''
    const isSingleObject = accept.includes('application/vnd.pgrst.object+json')

    if (url.pathname.startsWith('/auth/v1/user')) {
      if (method === 'PUT') {
        const body = req.postDataJSON() || {}
        state.passwordUpdates.push(body)
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ user: mockUser }),
        })
      }
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(mockUser),
      })
    }

    if (url.pathname.startsWith('/auth/v1/token')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(mockSession),
      })
    }

    if (url.pathname === '/rest/v1/profiles') {
      if (method === 'GET') {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(isSingleObject ? state.profile : [state.profile]),
        })
      }
      if (method === 'POST' || method === 'PATCH') {
        const body = req.postDataJSON()
        const row = Array.isArray(body) ? body[0] : body
        state.profile = { ...state.profile, ...row }
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(isSingleObject ? state.profile : [state.profile]),
        })
      }
    }

    if (url.pathname === '/rest/v1/notification_settings') {
      if (method === 'GET') {
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(
            isSingleObject ? state.notificationSettings : [state.notificationSettings]
          ),
        })
      }
      if (method === 'POST' || method === 'PATCH') {
        const body = req.postDataJSON()
        const row = Array.isArray(body) ? body[0] : body
        state.notificationSettings = { ...state.notificationSettings, ...row }
        state.notificationSaves.push(row)
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(
            isSingleObject ? state.notificationSettings : [state.notificationSettings]
          ),
        })
      }
    }

    if (url.pathname === '/rest/v1/telegram_connections') {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(isSingleObject ? null : []),
      })
    }

    if (url.pathname === '/rest/v1/saved_games') {
      if (method === 'GET') {
        if (state.failSavedGamesExport && url.searchParams.get('order')?.startsWith('id.')) {
          return route.fulfill({
            status: 500,
            contentType: 'application/json',
            body: JSON.stringify({ message: 'Export failed' }),
          })
        }
        const rangeHeader = req.headers()['range'] || ''
        const rangeMatch = rangeHeader.match(/(\d+)-(\d+)$/)
        const offsetParam = url.searchParams.get('offset')
        const limitParam = url.searchParams.get('limit')
        if (rangeMatch) {
          const from = Number(rangeMatch[1])
          const to = Number(rangeMatch[2])
          return route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify(state.savedGames.slice(from, to + 1)),
          })
        }
        if (offsetParam !== null || limitParam !== null) {
          const offset = Number(offsetParam || 0)
          const limit = Number(limitParam || 1000)
          return route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify(state.savedGames.slice(offset, offset + limit)),
          })
        }
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(state.savedGames),
        })
      }
      if (method === 'POST' || method === 'PATCH') {
        const body = req.postDataJSON()
        const rows = Array.isArray(body) ? body : [body]
        state.savedGamesUpserts.push(...rows)
        for (const r of rows) {
          state.savedGames = state.savedGames.filter(
            (g) => !(g.list_type === r.list_type && g.title_key === r.title_key)
          )
          state.savedGames.push(r)
        }
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(rows),
        })
      }
      if (method === 'DELETE') {
        const listTypeParam = url.searchParams.get('list_type')?.replace(/^eq\./, '')
        const titleKeyParam = url.searchParams.get('title_key')?.replace(/^eq\./, '')
        state.savedGamesDeletes.push({ listType: listTypeParam, titleKey: titleKeyParam })
        state.savedGames = state.savedGames.filter((g) => {
          if (listTypeParam && g.list_type !== listTypeParam) return true
          if (titleKeyParam && g.title_key && g.title_key !== titleKeyParam) return true
          return false
        })
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify([]),
        })
      }
    }

    if (url.pathname === '/rest/v1/admin_users') {
      const payload = state.isAdmin
        ? isSingleObject
          ? { user_id: MOCK_USER_ID }
          : [{ user_id: MOCK_USER_ID }]
        : isSingleObject
          ? null
          : []
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(payload),
      })
    }

    if (url.pathname === '/functions/v1/delete-account') {
      const body = req.postDataJSON() || {}
      state.functionCalls.push({ name: 'delete-account', body })
      if (body.mode === 'data_only') {
        state.savedGames = []
        state.notificationSettings = {
          user_id: MOCK_USER_ID,
          enabled: true,
          mode: 'all',
          platforms: ['pc'],
          ending_hours: 6,
          timezone: 'Asia/Kolkata',
          quiet_enabled: false,
          quiet_start: '23:00',
          quiet_end: '07:00',
          digest_mode: 'off',
          digest_hour: 9,
          digest_weekday: 1,
        }
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ ok: true, mode: 'data_only' }),
        })
      }
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ ok: true }),
      })
    }

    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([]),
    })
  })

  return state
}

test('Mocked signed-in Account settings saves Alert Preferences and persists across reload', async ({ page }) => {
  const state = await setupMockedSupabase(page)
  await page.setViewportSize({ width: 1366, height: 900 })
  await page.goto('/account', { waitUntil: 'domcontentloaded' })

  const digestGroup = page.getByRole('radiogroup', { name: 'Digest frequency' })
  const dailyRadio = digestGroup.getByRole('radio', { name: 'Daily' })
  await expect(dailyRadio).toBeVisible({ timeout: 10000 })
  await dailyRadio.click()

  const saveBtn = page.getByRole('button', { name: 'Save Preferences' })
  await expect(saveBtn).toBeVisible()
  await saveBtn.click()

  await expect.poll(() => state.notificationSaves.length).toBeGreaterThan(0)
  expect(state.notificationSettings.digest_mode).toBe('daily')

  await page.reload({ waitUntil: 'domcontentloaded' })
  await expect(
    page.getByRole('radiogroup', { name: 'Digest frequency' }).getByRole('radio', { name: 'Daily' })
  ).toHaveAttribute('aria-checked', 'true', { timeout: 10000 })
})

test('Mocked signed-in wishlist/library sync and Undo restore game to Wishlist', async ({ page }) => {
  const state = await setupMockedSupabase(page)
  await page.setViewportSize({ width: 1366, height: 900 })
  await page.goto('/deals', { waitUntil: 'domcontentloaded' })

  const firstCard = page.locator('[data-testid="deal-card"]').first()
  const wishBtn = firstCard.locator('button[aria-label*="wishlist"]')
  await expect(wishBtn).toBeVisible({ timeout: 10000 })
  await wishBtn.click()
  await expect(wishBtn).toHaveAttribute('aria-pressed', 'true')

  await expect.poll(() => state.savedGames.filter((g) => g.list_type === 'wishlist').length).toBe(1)

  const ownBtn = firstCard.locator('button[aria-label*="owned"]')
  await ownBtn.click()
  await expect(ownBtn).toHaveAttribute('aria-pressed', 'true')

  const undoBtn = page.locator('button.app-toast__undo-btn')
  await expect(undoBtn).toBeVisible({ timeout: 5000 })

  await expect.poll(() => state.savedGames.filter((g) => g.list_type === 'library').length).toBe(1)
  await expect.poll(() => state.savedGames.filter((g) => g.list_type === 'wishlist').length).toBe(0)

  await undoBtn.click()

  await expect.poll(() => state.savedGames.filter((g) => g.list_type === 'wishlist').length).toBe(1)
  await expect.poll(() => state.savedGames.filter((g) => g.list_type === 'library').length).toBe(0)

  await page.goto('/wishlist', { waitUntil: 'domcontentloaded' })
  await expect(page.locator('.wl-fullbleed-card')).toHaveCount(1, { timeout: 10000 })
})

test('Mocked signed-in Delete my data resets user data while keeping account signed in', async ({ page }) => {
  const state = await setupMockedSupabase(page)
  state.savedGames = [
    {
      user_id: MOCK_USER_ID,
      list_type: 'wishlist',
      title_key: 'cyberpunk 2077',
      title: 'Cyberpunk 2077',
      game_data: { title: 'Cyberpunk 2077' },
    },
  ]

  await page.setViewportSize({ width: 1366, height: 900 })
  await page.goto('/account', { waitUntil: 'domcontentloaded' })

  await expect(page.getByRole('button', { name: '1 Wishlisted' })).toBeVisible({ timeout: 10000 })
  await page.getByRole('button', { name: 'Delete my data' }).click()

  const dialog = page.getByRole('alertdialog')
  await expect(dialog).toBeVisible()
  await dialog.getByLabel(/Please type/i).fill('DELETE')
  await dialog.getByRole('button', { name: 'Delete My Data' }).click()

  await expect.poll(() => state.functionCalls.length).toBe(1)
  expect(state.functionCalls[0]).toEqual({ name: 'delete-account', body: { mode: 'data_only' } })
  await expect(page.getByRole('button', { name: '0 Wishlisted' })).toBeVisible({ timeout: 10000 })
  await expect(page.getByRole('heading', { name: 'Account & Radar Settings' })).toBeVisible()
})

test('Mocked password recovery link routes to Reset Password page and updates password', async ({ page }) => {
  const state = await setupMockedSupabase(page)
  await page.setViewportSize({ width: 1366, height: 900 })
  await page.goto('/account#access_token=mock-token&type=recovery', { waitUntil: 'domcontentloaded' })

  await expect(page.getByRole('heading', { name: 'Set a new password' })).toBeVisible({ timeout: 10000 })
  await page.locator('#auth-password').fill('NewPass123!')
  await page.locator('#auth-confirm-password').fill('NewPass123!')
  await page.getByRole('button', { name: 'Update password' }).click()

  await expect.poll(() => state.passwordUpdates.length).toBe(1)
  expect(state.passwordUpdates[0].password).toBe('NewPass123!')
  await expect(page.getByRole('heading', { name: 'Account & Radar Settings' })).toBeVisible({ timeout: 10000 })
})

test('Mocked signed-in Security card updates password from /account', async ({ page }) => {
  const state = await setupMockedSupabase(page)
  await page.setViewportSize({ width: 1366, height: 900 })
  await page.goto('/account', { waitUntil: 'domcontentloaded' })

  await expect(page.getByRole('heading', { name: 'Security & Password' })).toBeVisible({ timeout: 10000 })
  await page.locator('#security-new-password').fill('StrongPass99!')
  await page.locator('#security-confirm-password').fill('StrongPass99!')
  await page.getByRole('button', { name: 'Update Password' }).click()

  await expect.poll(() => state.passwordUpdates.length).toBe(1)
  expect(state.passwordUpdates[0].password).toBe('StrongPass99!')
})

test('Signed-in /account at mobile-360 has no horizontal overflow', async ({ page }) => {
  await setupMockedSupabase(page)
  await page.setViewportSize({ width: 360, height: 800 })
  await page.goto('/account', { waitUntil: 'domcontentloaded' })
  await expect(page.getByRole('heading', { name: 'Account & Radar Settings' })).toBeVisible({ timeout: 10000 })

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  expect(overflow).toBeLessThanOrEqual(0)
})

test('/reset-password without session at mobile-360 shows invalid or expired state and no overflow', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 })
  await page.goto('/reset-password', { waitUntil: 'domcontentloaded' })

  await expect(page.getByRole('alert')).toContainText('This link is invalid or expired', { timeout: 10000 })
  await expect(page.getByRole('button', { name: 'Request a new reset link' }).first()).toBeVisible()

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  expect(overflow).toBeLessThanOrEqual(0)
})

test('Export Data paginates >1000 saved_games and surfaces error without downloading on failure', async ({ page }) => {
  const state = await setupMockedSupabase(page)
  state.savedGames = Array.from({ length: 1050 }, (_, idx) => ({
    id: idx + 1,
    user_id: MOCK_USER_ID,
    list_type: 'wishlist',
    title_key: `game ${idx + 1}`,
    title: `Game ${idx + 1}`,
    game_data: { title: `Game ${idx + 1}` },
    added_at: '2026-12-26T00:00:00.000Z',
  }))

  await page.setViewportSize({ width: 1366, height: 900 })
  await page.goto('/account', { waitUntil: 'domcontentloaded' })
  const exportBtn = page.getByRole('button', { name: 'Export Data (JSON)' })
  await expect(exportBtn).toBeVisible({ timeout: 10000 })

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    exportBtn.click(),
  ])
  const stream = await download.createReadStream()
  const chunks = []
  for await (const c of stream) chunks.push(c)
  const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'))
  expect(parsed.savedGames.length).toBe(state.savedGames.length)
  expect(parsed.savedGames.length).toBeGreaterThanOrEqual(1050)

  state.failSavedGamesExport = true
  let unexpectedDownload = false
  page.once('download', () => {
    unexpectedDownload = true
  })
  await exportBtn.click()
  await expect(page.getByText('Could not export your saved games right now. Please try again.')).toBeVisible({
    timeout: 5000,
  })
  expect(unexpectedDownload).toBe(false)
})

test('Mocked signed-in admin user sees Admin badge, bot-only Telegram text, and Delete my account disabled while Delete my data stays enabled', async ({ page }) => {
  const state = await setupMockedSupabase(page)
  state.isAdmin = true

  await page.setViewportSize({ width: 1366, height: 900 })
  await page.goto('/account', { waitUntil: 'domcontentloaded' })

  await expect(page.getByTestId('admin-badge')).toHaveText('Admin', { timeout: 10000 })
  await expect(page.getByTestId('admin-delete-note')).toBeVisible({ timeout: 10000 })
  const deleteAccountBtn = page.getByRole('button', { name: 'Delete my account' })
  await expect(deleteAccountBtn).toBeDisabled()

  const deleteDataBtn = page.getByRole('button', { name: 'Delete my data' })
  await expect(deleteDataBtn).toBeEnabled()
})
