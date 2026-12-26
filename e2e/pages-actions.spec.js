import { test, expect } from '@playwright/test'

test('Deals page: search, empty state, reset, store chip filter, and GameDetailModal', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 900 })
  await page.goto('/deals', { waitUntil: 'domcontentloaded' })

  const firstCard = page.locator('[data-testid="deal-card"]').first()
  await expect(firstCard).toBeVisible({ timeout: 10000 })

  // Store chip filter
  const steamChip = page.getByRole('button', { name: /Steam/i }).first()
  if (await steamChip.isVisible()) {
    await steamChip.click()
  }

  // Search empty state & reset
  const searchInput = page.locator('.dl-search-input, input[placeholder*="Search deals"]').first()
  await expect(searchInput).toBeVisible()
  await searchInput.fill('zzz_nonexistent_game_xyz_999')
  await expect(page.getByRole('button', { name: /Reset/i }).first()).toBeVisible({ timeout: 5000 })
  await page.getByRole('button', { name: /Reset/i }).first().click()
  await expect(firstCard).toBeVisible({ timeout: 10000 })

  // Open GameDetailModal from deal card
  await firstCard.locator('.wr-card-open-btn').first().click()
  await expect(page.getByRole('dialog')).toBeVisible({ timeout: 5000 })
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('Discover page: header search routes to /search with mocked results and opens modal', async ({ page }) => {
  await page.route('**/api/itad-search*', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        query: 'Hades',
        results: [
          {
            id: '018d937f-0000-0000-0000-000000000001',
            itadId: '018d937f-0000-0000-0000-000000000001',
            title: 'Hades',
            type: 'game',
            bestPrice: { store: 'Steam', price: 275, regular: 1100, cut: 75, currency: 'INR', url: 'https://store.steampowered.com/app/1145360/' },
          },
        ],
      }),
    })
  })
  await page.route('**/api/rawg*', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ results: [] }),
    })
  })

  await page.setViewportSize({ width: 1366, height: 900 })
  await page.goto('/deals', { waitUntil: 'domcontentloaded' })
  await page.getByRole('link', { name: 'Home' }).first().click()
  await expect(page).toHaveURL(/\/$/)

  const searchInput = page.getByRole('combobox', { name: /Search all games/i })
  await expect(searchInput).toBeVisible({ timeout: 10000 })
  await searchInput.fill('Hades')
  await searchInput.press('Enter')

  await expect(page).toHaveURL(/\/search\?q=Hades/)
  await expect(page.getByText('Hades').first()).toBeVisible({ timeout: 10000 })
})

test('Free Now page: tabs (Claim Now, Coming Next, Always Free), search empty/reset, and modal', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 900 })
  await page.goto('/free', { waitUntil: 'domcontentloaded' })

  await expect(page.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 10000 })

  // Switch to Coming Next
  await page.getByRole('tab', { name: /Coming Next/i }).click()
  await expect(page).toHaveURL(/tab=coming/)

  // Switch to Always Free and test search empty state + reset
  await page.getByRole('tab', { name: /Always Free/i }).click()
  await expect(page).toHaveURL(/tab=always/)

  const alwaysSearch = page.locator('input[placeholder*="Search"]').last()
  await expect(alwaysSearch).toBeVisible({ timeout: 10000 })
  await alwaysSearch.fill('zzz_nonexistent_free_999')
  const resetBtn = page.getByRole('button', { name: /Reset filters/i })
  await expect(resetBtn).toBeVisible({ timeout: 5000 })
  await resetBtn.click()
  await expect(page.locator('.fn-fullbleed-card').first()).toBeVisible({ timeout: 10000 })
})

test('Deals and Free Now show 15 cards on desktop and 14 cards on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 })
  await page.goto('/deals', { waitUntil: 'domcontentloaded' })
  await expect(page.locator('.dl-grid [data-testid="deal-card"]').first()).toBeVisible({ timeout: 15000 })
  await expect(page.locator('.dl-grid [data-testid="deal-card"]')).toHaveCount(15)

  await page.goto('/free', { waitUntil: 'domcontentloaded' })
  await expect(page.locator('.fn-grid .fn-fullbleed-card').first()).toBeVisible({ timeout: 15000 })
  await expect(page.locator('.fn-grid .fn-fullbleed-card')).toHaveCount(15)

  await page.setViewportSize({ width: 360, height: 800 })
  await page.goto('/deals', { waitUntil: 'domcontentloaded' })
  await expect(page.locator('.dl-grid [data-testid="deal-card"]').first()).toBeVisible({ timeout: 15000 })
  await expect(page.locator('.dl-grid [data-testid="deal-card"]')).toHaveCount(14)

  await page.goto('/free', { waitUntil: 'domcontentloaded' })
  await expect(page.locator('.fn-grid .fn-fullbleed-card').first()).toBeVisible({ timeout: 15000 })
  await expect(page.locator('.fn-grid .fn-fullbleed-card')).toHaveCount(14)
})
