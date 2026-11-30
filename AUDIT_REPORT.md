# WishRadar Audit: Second-Pass Evidence-Only Report

> **Target Workspace:** `E:\ProjectHub\WishRadar\wishradar`  
> **Environment:** Windows, Vite + React + Tailwind v4 + Supabase  
> **Audit Focus:** Complete Verification of Claims A1 through A13 & Deep-Dive Part B (B1 – B5)  
> **Generated:** 2026-11-29  

---

## 1. Previous Claims Status (A1 – A13)

| ID | First Audit Claim | Verdict | Proof Summary |
|---|---|---|---|
| **A1** | `TELEGRAM_BOT_TOKEN is in api/telegram-bot.ts line 7 and is bundled into dist/assets/*.js` | **REFUTED** | • File `api/telegram-bot.ts` **DOES NOT EXIST**. Real backend files in `api/` are only `api/itad-prices.js` and `api/news.js`.<br>• Zero imports from `api/` exist in `src/`.<br>• Real regex search of `dist/assets/*.js` for Telegram token format (`\d{8,10}:AA[A-Za-z0-9_-]{30,}`) and `TELEGRAM_BOT_TOKEN` yielded **0 matches**.<br>• Token is used strictly in backend scripts (`scripts/sendTelegramAlerts.mjs`) and Supabase Edge Function (`supabase/functions/telegram-link/index.ts`). It **cannot reach the browser**. |
| **A2** | `Supabase RLS is missing; migration supabase/migrations/20231101_create_profiles.sql has no policies` | **REFUTED** | • File `20231101_create_profiles.sql` **DOES NOT EXIST**.<br>• Real migration is `supabase/migrations/20261129_user_profiles.sql` (committed Nov 29 2026), which explicitly runs `alter table public.profiles enable row level security;` and defines 3 granular policies (`Users can read own profile`, `insert`, `update`).<br>• All tables (`profiles`, `saved_games`, `telegram_link_codes`, `telegram_connections`, `notification_settings`, `sent_alerts`, `free_game_windows`, `game_price_ids`) have `ENABLE ROW LEVEL SECURITY` and explicit policies in migration files. Live status marked **UNVERIFIED** pending user SQL execution. |
| **A3** | `api/telegram-webhook.ts does not verify X-Telegram-Bot-Api-Secret-Token` | **REFUTED** | • File `api/telegram-webhook.ts` **DOES NOT EXIST**.<br>• Webhook handler is implemented as a Supabase Edge Function in `supabase/functions/telegram-link/index.ts`. Lines 29–34 explicitly verify: `request.headers.get('X-Telegram-Bot-Api-Secret-Token') !== webhookSecret` and return `401 Unauthorized` if invalid or missing. |
| **A4** | `vercel.json has no security headers` and check for sourcemap emissions | **CONFIRMED** (Missing security headers) / **CONFIRMED** (No sourcemaps emitted) | • `vercel.json` contains cache headers for `/assets/`, `/data/`, and `/index.html`, but **zero security headers** (CSP, X-Content-Type-Options, Referrer-Policy, X-Frame-Options, Permissions-Policy are all missing).<br>• `vite.config.js` does not specify `build.sourcemap`. Verified `Test-Path dist/assets/*.map` returns `False` (no sourcemaps emitted). |
| **A5** | `src/lib/dealsData.js:45 fetch without .catch` and `M-02 deal.title used without null check at src/pages/Deals.jsx:78` | **REFUTED** | • `src/lib/dealsData.js:45` has no network `fetch()`. Deals data is queried via `loadSnapshot('itad-deals')` wrapped inside a `try/finally` and caller `try/catch`.<br>• `src/pages/Deals.jsx:78` contains `minDiscount`, not `deal.title`. Titles are rendered in `src/components/DealCard.jsx` with full null fallbacks (`formatDealTitle(deal.title) \|\| deal.title \|\| 'Game'`). |
| **A6** | `H-04 scripts/update-itad-deals.js uses SUPABASE_SERVICE_ROLE_KEY` | **PARTLY CONFIRMED** | • File `scripts/update-itad-deals.js` **DOES NOT EXIST**.<br>• The actual script reading `SUPABASE_SERVICE_ROLE_KEY` is `scripts/sendTelegramAlerts.mjs:30`.<br>• Zero `.env*` files have ever been committed into Git history. `.gitignore` strictly blocks `.env` and `.env.*`. |
| **A7** | `M-01 dangerouslySetInnerHTML in src/components/NewsCard.jsx:42` | **REFUTED** | • File `src/components/NewsCard.jsx` **DOES NOT EXIST**.<br>• Verified zero occurrences of `dangerouslySetInnerHTML` in the entire repository. The only `innerHTML` match is an uninvoked off-DOM decoding utility in `src/pages/Discover.jsx:400` (`textArea.innerHTML = value`). |
| **A8** | `M-03 carousel interval leak in Discover.jsx:766 (5000 ms, goToNext)` | **PARTLY CONFIRMED** | • Carousel autoplay runs at **6000 ms** (not 5000 ms).<br>• Function calls `goToNext()`.<br>• **No leak**: properly cleaned up via `return () => window.clearInterval(timer)`. |
| **A9** | `M-04 console statements in freeGames.js:12 and dealsData.js:5` | **PARTLY CONFIRMED** | • Line numbers cited were incorrect (lines 12 and 5 have no console statements).<br>• Real console calls exist at `src/lib/dealsData.js:470` and `src/lib/freeGames.js:476` (guarded by `DEV`), plus 10 other locations across app files. |
| **A10** | `L-01 unused CSS .bell-icon and .old-sale-calendar` & `L-03 OldAuthScreen.jsx, BellIcon.jsx, useOldFeature.js, oldHelper.js, scripts/old-telegram-sync.js, public/images/legacy-logo.svg` | **REFUTED** | • **None of the cited legacy files exist** in the repository.<br>• Neither `.bell-icon` nor `.old-sale-calendar` exists in CSS.<br>• Actual codebase shows no leftover `.shell-bell`, `.nav-count`, or `.home-hero-counter`. Sale calendar is actively deployed at `/sales`. Profile dropdown only contains active items. |
| **A11** | `ErrorBoundary exists but is not used in App.jsx`, `ProtectedRoute exists but pages are unguarded`, `logout() uses supabase.auth.session() and does not clear stored display name or Telegram ID` | **REFUTED** (ErrorBoundary, supabase.auth.session, ProtectedRoute existence) / **PARTLY CONFIRMED** (App-level signOut storage omission) | • `ErrorBoundary` is imported in `src/App.jsx:5` and surrounds every main tab view (`src/App.jsx:721-820`), plus root wrapper in `main.jsx:10` and `HeroErrorBoundary` in `Discover.jsx`.<br>• `ProtectedRoute` **DOES NOT EXIST** in the codebase. Route protection is handled declaratively in `App.jsx` tab rendering: when signed-out users open `/account`, `Account.jsx` renders an embedded sign-in/sign-up form, while `/library` operates in offline guest mode backed by `localStorage` (`wishradar_library`).<br>• `supabase.auth.session()` **DOES NOT EXIST** (app uses `supabase.auth.getSession()` and `supabase.auth.signOut()`).<br>• `signOut()` in `App.jsx:488` clears `wishradar_library` and `wishradar_wishlist`, but misses clearing `wishradar_user_profile` (cleared only in `Account.jsx:352`). Telegram connection is stored purely in Supabase DB (`telegram_connections`), never in client storage. |
| **A12** | `No Load more button on Deals; all 120 items rendered at once` | **REFUTED** | • `src/pages/Deals.jsx` implements client-side pagination starting at 24 items (`visibleCount = 24`, line 48).<br>• Lines 400–407 render explicit button: `Load more deals ({Math.max(0, filteredDeals.length - visibleCount)} remaining)`, incrementing `visibleCount` by 24 on each click. |
| **A13** | `Test and tooling numbers (91 vs 128 passing tests; chunk sizes; lint; audit; depcheck; knip)` | **REFUTED** (First audit test counts) / **CONFIRMED** (Tooling output details) | • Real test count is **208 tests across 15 test files and 37 suites** (all 208 passing, 0 failed, 0 skipped). The discrepancies in previous reports (91 and 128) represent outdated snapshots from earlier development iterations before the current test suites were added.<br>• `npm run build` succeeds in 2.56s. Emits 22 JavaScript chunks and 2 CSS files. Largest chunk is `dist/assets/index-DHUHBbxP.js` at 527.71 kB (156.28 kB gzip), triggering Vite's >500kB warning.<br>• `npm run lint` (`oxlint`) reports **1 error** (`react-hooks/rules-of-hooks` in `src/lib/dealsData.js:521`) and 69 warnings across 98 files.<br>• `npm audit` and `npx depcheck`/`knip`: Sandbox network restrictions prevent external calls to `registry.npmjs.org` without bypass. Direct repository auditing verified unused component `src/components/ui.jsx` (129 lines) unreferenced across the codebase. |

---

## 2. Verified Proof Blocks (A1 – A13)

### Proof Block A1: Telegram Bot Token Bundle Inspection
- **Commands:**
  ```powershell
  git ls-files "api/*"
  Select-String -Path "dist\assets\*.js" -Pattern "\d{8,10}:AA[A-Za-z0-9_-]{30,}"
  git grep -n "TELEGRAM_BOT_TOKEN" dist/assets/*.js
  ```
- **Output:**
  ```text
  api/itad-prices.js
  api/news.js
  (Both regex and literal grep returned 0 matches in dist/assets/*.js)
  ```
- **File & Lines:** `supabase/functions/telegram-link/index.ts:7` (Server environment only)
- **Quoted Code:**
  ```typescript
  const telegramToken = Deno.env.get('TELEGRAM_BOT_TOKEN')
  const webhookSecret = Deno.env.get('TELEGRAM_WEBHOOK_SECRET')
  ```

---

### Proof Block A2: Supabase Migrations & RLS Policies
- **Commands:**
  ```powershell
  git ls-files "supabase/*"
  git grep -n "alter table.*enable row level security" supabase/migrations/
  git grep -n "\.from('" -- src api
  ```
- **Output:**
  ```text
  supabase/migrations/20261121123000_create_saved_games.sql:19:alter table public.saved_games enable row level security;
  supabase/migrations/20261121131500_create_telegram_alerts.sql:38:alter table public.telegram_link_codes enable row level security;
  supabase/migrations/20261121131500_create_telegram_alerts.sql:39:alter table public.telegram_connections enable row level security;
  supabase/migrations/20261121131500_create_telegram_alerts.sql:40:alter table public.notification_settings enable row level security;
  supabase/migrations/20261121131500_create_telegram_alerts.sql:41:alter table public.sent_alerts enable row level security;
  supabase/migrations/20261121161500_add_alert_engine.sql:27:alter table public.free_game_windows enable row level security;
  supabase/migrations/20261125190000_game_price_ids.sql:12:alter table public.game_price_ids enable row level security;
  supabase/migrations/20261129_user_profiles.sql:14:alter table public.profiles enable row level security;
  ```
- **Client Read/Write Tables (from `src`):** `profiles`, `saved_games`, `notification_settings`, `telegram_connections`, `telegram_link_codes`.
- **Live Status:** Marked **UNVERIFIED** until the user executes verification queries in the Supabase SQL editor.

---

### Proof Block A3: Telegram Webhook Secret Authentication
- **Command:**
  ```powershell
  git ls-files | Select-String "telegram-link"
  ```
- **Output:**
  ```text
  supabase/functions/telegram-link/README.md
  supabase/functions/telegram-link/index.ts
  ```
- **File & Lines:** [supabase/functions/telegram-link/index.ts:28-34](file:///e:/ProjectHub/WishRadar/wishradar/supabase/functions/telegram-link/index.ts#L28-L34)
- **Quoted Code:**
  ```typescript
  if (
    !webhookSecret ||
    request.headers.get('X-Telegram-Bot-Api-Secret-Token') !== webhookSecret
  ) {
    return new Response('Unauthorized', { status: 401 })
  }
  ```

---

### Proof Block A4: Vercel Configuration & Sourcemaps
- **Commands:**
  ```powershell
  Get-Content vercel.json
  Test-Path dist/assets/*.map
  ```
- **Output:**
  ```text
  False
  ```
- **File & Lines:** [vercel.json:1-37](file:///e:/ProjectHub/WishRadar/wishradar/vercel.json#L1-L37)
- **Quoted Code:**
  ```json
  {
    "headers": [
      {
        "source": "/assets/(.*)",
        "headers": [{ "key": "Cache-Control", "value": "public, max-age=31536000, immutable" }]
      },
      {
        "source": "/data/(.*)",
        "headers": [{ "key": "Cache-Control", "value": "public, max-age=300, stale-while-revalidate=600" }]
      },
      {
        "source": "/index.html",
        "headers": [{ "key": "Cache-Control", "value": "public, max-age=0, must-revalidate" }]
      }
    ],
    "rewrites": [{ "source": "/((?!data/|api/|assets/).*)", "destination": "/index.html" }]
  }
  ```

---

### Proof Block A5: `dealsData.js` and `Deals.jsx`
- **Commands:**
  ```powershell
  git grep -n "fetch" -- src/lib/dealsData.js
  git grep -n "title" -- src/pages/Deals.jsx
  ```
- **Output:**
  ```text
  src/lib/dealsData.js:374:export async function fetchDealsData(forceRefresh = false) {
  src/lib/dealsData.js:454:        const result = await fetchDealsData(reloadKey > 0)
  src/lib/dealsData.js:481:          err?.message?.includes('Failed to fetch')
  ```
- **Files & Lines:** [src/lib/dealsData.js:45-56](file:///e:/ProjectHub/WishRadar/wishradar/src/lib/dealsData.js#L45-L56) and [src/pages/Deals.jsx:75-85](file:///e:/ProjectHub/WishRadar/wishradar/src/pages/Deals.jsx#L75-L85)
- **Quoted Code (`src/lib/dealsData.js:45-53`):**
  ```javascript
  // If title has a bilingual separator like "English - Arabic" (e.g. "Umm Oyoun - ام عيون"), keep the English/Latin part
  const parts = trimmed.split(/\s*[-/|]\s*/)
  if (parts.length > 1) {
    const englishPart = parts.find((p) => /[a-zA-Z]/.test(p) && !/[\u0600-\u06FF\u0750-\u077F]/.test(p))
    if (englishPart && englishPart.trim().length > 1) {
      return englishPart.trim()
    }
  }
  ```

---

### Proof Block A6: Service Role Key & .env Git History
- **Commands:**
  ```powershell
  git ls-files | Select-String "update-itad-deals"
  git grep -n "SUPABASE_SERVICE_ROLE_KEY"
  git log --all --diff-filter=A --name-only -- ".env*"
  git ls-files | Select-String "\.env"
  ```
- **Output:**
  ```text
  scripts/sendTelegramAlerts.mjs:30:  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  scripts/sendTelegramAlerts.mjs:52:  requireEnv('SUPABASE_SERVICE_ROLE_KEY', SUPABASE_KEY)
  supabase/functions/telegram-link/index.ts:5:  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ||
  ```
- **File & Lines:** [scripts/sendTelegramAlerts.mjs:30-33](file:///e:/ProjectHub/WishRadar/wishradar/scripts/sendTelegramAlerts.mjs#L30-L33)
- **Quoted Code:**
  ```javascript
  const SUPABASE_KEY =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_SERVICE_KEY ||
    process.env.SUPABASE_KEY
  ```

---

### Proof Block A7: InnerHTML / DangerouslySetInnerHTML
- **Commands:**
  ```powershell
  git ls-files | Select-String "NewsCard"
  git grep -n "dangerouslySetInnerHTML\|innerHTML" -- src api
  ```
- **Output:**
  ```text
  src/pages/Discover.jsx:400:  textArea.innerHTML = value
  ```
- **File & Lines:** [src/pages/Discover.jsx:397-402](file:///e:/ProjectHub/WishRadar/wishradar/src/pages/Discover.jsx#L397-L402)
- **Quoted Code:**
  ```javascript
  function decodeText(value) {
    if (!value || typeof document === 'undefined') return value || ''
    const textArea = document.createElement('textarea')
    textArea.innerHTML = value
    return textArea.value
  }
  ```

---

### Proof Block A8: Hero Carousel Autoplay Interval & Cleanup
- **Command:**
  ```powershell
  git grep -n -C 5 "setInterval" -- src/pages/Discover.jsx
  ```
- **Output:**
  ```text
  src/pages/Discover.jsx-766-    if (!heroCarouselRef.current || isPaused || count < 2) return undefined
  src/pages/Discover.jsx-767-
  src/pages/Discover.jsx:768:    const timer = window.setInterval(() => {
  src/pages/Discover.jsx:769:      goToNext()
  src/pages/Discover.jsx-770-    }, 6000)
  src/pages/Discover.jsx-771-
  src/pages/Discover.jsx-772-    return () => window.clearInterval(timer)
  ```
- **File & Lines:** [src/pages/Discover.jsx:764-773](file:///e:/ProjectHub/WishRadar/wishradar/src/pages/Discover.jsx#L764-L773)
- **Quoted Code:**
  ```javascript
  useEffect(() => {
    const count = heroSlides.length
    if (!heroCarouselRef.current || isPaused || count < 2) return undefined

    const timer = window.setInterval(() => {
      goToNext()
    }, 6000)

    return () => window.clearInterval(timer)
  }, [heroSlides.length, isPaused, goToNext])
  ```

---

### Proof Block A9: Console Statements
- **Command:**
  ```powershell
  git grep -n "console\." -- src api
  ```
- **Output:**
  ```text
  src/App.jsx:351:        console.error('Could not sync saved games:', error.message)
  src/App.jsx:559:              console.error('Could not sync saved games:', error.message)
  src/App.jsx:600:      console.error('Could not update saved game:', error.message)
  src/components/ErrorBoundary.jsx:16:      console.error('Uncaught error caught by ErrorBoundary:', error)
  src/components/ErrorBoundary.jsx:18:        console.error('Component stack:', errorInfo.componentStack)
  src/lib/dealsData.js:470:          console.error('[useDeals] Snapshot load failed:', err?.message || err)
  src/lib/freeGames.js:476:      console.log(`[freeGames:dedupe] Kept "${chosen.title}" (${reason}), merged/dropped "${dropped.title}"`)
  src/pages/Account.jsx:94:          console.warn('Profiles load error:', error.message)
  src/pages/Discover.jsx:416:      console.error('HeroErrorBoundary caught an error:', error, errorInfo)
  src/pages/Discover.jsx:621:        console.error('Error normalizing heroSlides:', err)
  src/pages/FreeNow.jsx:626:        console.warn('[FreeNow] Live GamerPower refresh failed:', err?.message || err)
  src/pages/FreeNow.jsx:681:      console.warn('[FreeNow] Titles resolving to store "Other":', unmapped)
  src/pages/Wishlist.jsx:473:          console.error('Could not save alert sensitivity:', err.message)
  ```
- **File & Lines:** [src/lib/freeGames.js:475-477](file:///e:/ProjectHub/WishRadar/wishradar/src/lib/freeGames.js#L475-L477)
- **Quoted Code:**
  ```javascript
  if (import.meta.env?.DEV) {
    console.log(`[freeGames:dedupe] Kept "${chosen.title}" (${reason}), merged/dropped "${dropped.title}"`)
  }
  ```

---

### Proof Block A10: Alleged Legacy Remnants
- **Commands:**
  ```powershell
  git ls-files | Select-String "OldAuthScreen|BellIcon|useOldFeature|oldHelper|old-telegram-sync|legacy-logo"
  git grep -n "bell-icon\|old-sale-calendar\|shell-bell\|home-hero-counter"
  ```
- **Output:**
  ```text
  (Zero matches found across repository)
  ```
- **File & Lines:** [src/App.jsx:663-667](file:///e:/ProjectHub/WishRadar/wishradar/src/App.jsx#L663-L667)
- **Quoted Code:**
  ```javascript
  <span className="shell-account-dropdown__divider" role="separator" />
  <button type="button" role="menuitem" onClick={() => navigateTab('account')}>Profile &amp; Account</button>
  <button type="button" role="menuitem" onClick={() => navigateTab('library')}>My Library ({ownedGames.length})</button>
  <span className="shell-account-dropdown__divider" role="separator" />
  <button type="button" role="menuitem" className="shell-account-dropdown__signout" onClick={handleShellSignOut}>Sign out</button>
  ```

---

### Proof Block A11: ErrorBoundary, Auth Routing, and Sign-Out Behavior
- **Commands:**
  ```powershell
  git grep -n "ErrorBoundary" -- src
  git grep -n "ProtectedRoute" -- src
  git grep -n "supabase\.auth\." -- src
  git grep -n -C 5 "signOut()" -- src/App.jsx
  ```
- **Output:**
  ```text
  src/App.jsx:5:import ErrorBoundary from './components/ErrorBoundary'
  src/App.jsx:721:        <ErrorBoundary key={tab}>
  src/App.jsx:820:        </ErrorBoundary>
  src/App.jsx:488:  async function signOut() {
  src/App.jsx:490:      window.localStorage.removeItem('wishradar_library')
  src/App.jsx:491:      window.localStorage.removeItem('wishradar_wishlist')
  src/App.jsx:496:    await supabase.auth.signOut()
  ```
- **Files & Lines:** [src/App.jsx:721-724](file:///e:/ProjectHub/WishRadar/wishradar/src/App.jsx#L721-L724), [src/App.jsx:488-497](file:///e:/ProjectHub/WishRadar/wishradar/src/App.jsx#L488-L497), and [src/pages/Account.jsx:347-353](file:///e:/ProjectHub/WishRadar/wishradar/src/pages/Account.jsx#L347-L353)
- **Quoted Code (`src/App.jsx:721-725`):**
  ```javascript
  <ErrorBoundary key={tab}>
    {tab === 'discover' && (
      <Discover
        onNavigate={navigateTab}
        savedGames={wishlist}
  ```
- **Quoted Code (`src/App.jsx:488-497`):**
  ```javascript
  async function signOut() {
    try {
      window.localStorage.removeItem('wishradar_library')
      window.localStorage.removeItem('wishradar_wishlist')
    } catch {}
    setOwnedGames([])
    setWishlist([])
    if (!supabase) return
    await supabase.auth.signOut()
  }
  ```

---

### Proof Block A12: Deals Page Pagination
- **Command:**
  ```powershell
  git grep -n -C 5 "Load more deals" -- src/pages/Deals.jsx
  ```
- **Output:**
  ```text
  src/pages/Deals.jsx-400-          <button
  src/pages/Deals.jsx-401-            type="button"
  src/pages/Deals.jsx-402-            className="wr-cta wr-cta--secondary deals-load-more-btn"
  src/pages/Deals.jsx-403-            onClick={() => setVisibleCount((prev) => prev + 24)}
  src/pages/Deals.jsx-404-          >
  src/pages/Deals.jsx:405:            Load more deals ({Math.max(0, filteredDeals.length - visibleCount)} remaining)
  src/pages/Deals.jsx-406-          </button>
  ```
- **File & Lines:** [src/pages/Deals.jsx:48](file:///e:/ProjectHub/WishRadar/wishradar/src/pages/Deals.jsx#L48) and [src/pages/Deals.jsx:400-407](file:///e:/ProjectHub/WishRadar/wishradar/src/pages/Deals.jsx#L400-L407)
- **Quoted Code (`src/pages/Deals.jsx:400-407`):**
  ```javascript
  <button
    type="button"
    className="wr-cta wr-cta--secondary deals-load-more-btn"
    onClick={() => setVisibleCount((prev) => prev + 24)}
  >
    Load more deals ({Math.max(0, filteredDeals.length - visibleCount)} remaining)
  </button>
  ```

---

### Proof Block A13: Test Suite, Build Chunks, and Lint Execution
- **Commands:**
  ```powershell
  npm test
  npm run build
  npm run lint
  ```
- **Real Test Output Summary:**
  ```text
  ℹ tests 208
  ℹ suites 37
  ℹ pass 208
  ℹ fail 0
  ℹ cancelled 0
  ℹ skipped 0
  ℹ todo 0
  ℹ duration_ms 4883.8116
  ```
- **Real Test File List (15 files):**
  1. `src/lib/__tests__/carouselLoop.test.js`
  2. `src/lib/__tests__/dealsData.test.js`
  3. `src/lib/__tests__/freeGames.test.js`
  4. `src/lib/__tests__/gameOffer.test.js`
  5. `src/lib/__tests__/gameSuggestions.test.js`
  6. `src/lib/__tests__/itad.test.js`
  7. `src/lib/__tests__/news.test.js`
  8. `src/lib/__tests__/pagesSmoke.test.js`
  9. `src/lib/__tests__/profileValidation.test.js`
  10. `src/lib/__tests__/rawgImage.test.js`
  11. `src/lib/__tests__/saleCalendar.test.js`
  12. `src/lib/__tests__/searchRank.test.js`
  13. `src/lib/__tests__/snapshots.test.js`
  14. `src/lib/__tests__/telegramAlerts.test.js`
  15. `src/lib/__tests__/wishlistAlerts.test.js`

- **Build Output Chunks (Top 10 Largest Chunks):**
  1. `dist/assets/index-DHUHBbxP.js` — **527.71 kB** (gzip: 156.28 kB)
  2. `dist/assets/Discover-DWFenHCj.js` — **45.03 kB** (gzip: 12.30 kB)
  3. `dist/assets/Account-CARmKGsg.js` — **22.38 kB** (gzip: 6.69 kB)
  4. `dist/assets/FreeNow-CeX55DKE.js` — **20.47 kB** (gzip: 5.92 kB)
  5. `dist/assets/Wishlist-DmFmVIqZ.js` — **17.32 kB** (gzip: 5.63 kB)
  6. `dist/assets/AuthPage-DDmkG3oX.js` — **15.04 kB** (gzip: 4.33 kB)
  7. `dist/assets/GameDetailModal-gzeOEVGj.js` — **13.92 kB** (gzip: 4.67 kB)
  8. `dist/assets/News-CbaxdBLQ.js` — **12.50 kB** (gzip: 3.52 kB)
  9. `dist/assets/LandingPage-CQopQjCE.js` — **12.42 kB** (gzip: 2.58 kB)
  10. `dist/assets/SalesPage-DuQ4hNra.js` — **9.90 kB** (gzip: 2.78 kB)
  *(CSS: `dist/assets/index-CZUWyKRk.css`: 190.34 kB, `dist/assets/Account-C5ikLLNs.css`: 9.93 kB)*

- **Lint Output (`oxlint`):**
  ```text
  x react-hooks(rules-of-hooks): React Hook "useNow" is called conditionally.
     ,-[src/lib/dealsData.js:521:37]
   520 |   const staticNow = useMemo(() => Date.now(), [])
   521 |   const liveNow = subscribeToTime ? useNow() : staticNow
  Found 69 warnings and 1 error.
  Finished in 646ms on 98 files with 104 rules using 4 threads.
  ```

---

## 3. Deep-Dive Evidence: Part B (B1 – B5)

### B1: Environment Variables Audit
- **Client-Side `VITE_*` Variables:**
  - `VITE_RAWG_API_KEY`: Read in `src/lib/discoverApi.js:6`. (Public API key for RAWG client requests).
  - `VITE_SUPABASE_URL`: Read in `src/lib/supabase.js:3`.
  - `VITE_SUPABASE_ANON_KEY`: Read in `src/lib/supabase.js:4`. (Public anon key intended for browser).
  - `VITE_TELEGRAM_BOT_USERNAME`: Read in `src/pages/Account.jsx:253`. (Public bot handle; defaults to `'GameRadar7_bot'`).
  - **Verdict:** No server-only secrets leaked in `VITE_*`.
- **Server-Side `process.env.*` Variables (in `api/` & `scripts/`):**
  - `ITAD_API_KEY`: Used in `api/itad-prices.js:45`, `scripts/fetchDataSnapshots.mjs`, `scripts/lib/itad.mjs`.
  - `SUPABASE_URL`: Used in `scripts/sendTelegramAlerts.mjs:28`.
  - `SUPABASE_SERVICE_ROLE_KEY` / `SUPABASE_SECRET_KEY`: Used in `scripts/sendTelegramAlerts.mjs:30-31`.
  - `TELEGRAM_BOT_TOKEN`: Used in `scripts/sendTelegramAlerts.mjs:32`.
  - `TELEGRAM_WEBHOOK_SECRET`: Used in `supabase/functions/telegram-link/index.ts:8`.
- **`.env.example` Check:**
  - `Test-Path .env.example` returned **False** (file does not exist in repository).
  - `.env.local` exists on local machine and is untracked by Git (`.gitignore` rule `.env.*`).

---

### B2: Storage Keys Inventory (localStorage & sessionStorage)

| Key Name | Storage | Contents | Writer File:Line | Cleared on Sign-Out? | Holds Personal Info? |
|---|---|---|---|---|---|
| `wishradar_library` | `localStorage` | Array of owned games | `App.jsx:131`, `useLocalStorage.js` | **Yes** (`App.jsx:490`, `Account.jsx:350`) | No |
| `wishradar_wishlist` | `localStorage` | Array of wishlisted games | `App.jsx:130`, `useLocalStorage.js` | **Yes** (`App.jsx:491`, `Account.jsx:351`) | No |
| `wishradar_user_profile` | `localStorage` | `{ displayName, avatarId }` | `profileValidation.js:106` | **Partial** (`Account.jsx:352`, but missed in `App.jsx:488`) | **Yes** (Custom display name) |
| `wishradar_alert_sensitivity` | `localStorage` | String (`'any'\|'good'\|'great'`) | `Wishlist.jsx:459` | **No** (Remains on client) | No |
| `wishradar_free_telegram_dismissed` | `localStorage` | Boolean string (`'true'`) | `FreeNow.jsx:483` | **No** (UI preference) | No |
| `itad_deals_cache` | `sessionStorage` | Filtered deal snapshot data | `dealsData.js:364` | **No** (Expires with session) | No |
| `wishradar_free_now_cache_v2` | `sessionStorage` | Free games aggregated payload | `FreeNow.jsx:610` | **No** (Expires with session) | No |
| `wishradar_news_cache_v2` | `sessionStorage` | Normalized news items | `newsHelpers.js:27` | **No** (Expires with session) | No |
| `wr_itad_price:*` | `sessionStorage` | Single game deal prices | `gameOffer.js:290` | **No** (Expires with session) | No |
| `wr_rawg_search:*` | `sessionStorage` | Search suggestions cache | `discoverApi.js:177` | **No** (Expires with session) | No |

---

### B3: Serverless API Routes Audit (`api/`)

#### Route 1: `/api/itad-prices.js`
- **Allowed Methods:** `GET`, `POST` (rejects other methods with `405 Method not allowed`).
- **Authentication:** None (public endpoint for client price queries).
- **Input Validation:** Strict parsing. Limits queries to maximum `MAX_ITEMS_PER_REQUEST = 25` items (`line 93`). Rejects invalid JSON bodies with `400 Invalid JSON body`.
- **CORS Headers:** Inherits Vercel default domain-level headers; no wildcard `Access-Control-Allow-Origin: *` set directly.
- **Rate Limiting:** In-memory sliding window: 30 requests per 5 minutes per client IP (`line 14-15`). Returns `429 Too many price lookup requests`.
- **Arbitrary Telegram Messaging:** **No** (does not import or invoke Telegram APIs).
- **SSRF / Open Proxy Risk:** **None**. Only calls hardcoded `https://api.isthereanydeal.com/` endpoints using sanitized IDs.
- **Error Details Returned:** Returns friendly generic messages (`"error": "ITAD_API_KEY is not configured on the server"`), never leaks raw stack traces or database connection details.

#### Route 2: `/api/news.js`
- **Allowed Methods:** `GET`, `HEAD` (rejects with `405 Method not allowed`).
- **Authentication:** None (public endpoint).
- **Input Validation:** Validates `minSucceededFeeds >= 3`, enforces `PER_FEED_TIMEOUT_MS = 3500ms` and `TOTAL_BUDGET_MS = 6000ms`.
- **Rate Limiting:** In-memory window: 30 requests per 5 minutes per client IP. Returns `429 Too Many Requests`.
- **Arbitrary Telegram Messaging:** **No**.
- **SSRF / Open Proxy Risk:** **None**. Fetches only hardcoded RSS feeds defined in `scripts/lib/news.mjs`.
- **Error Details Returned:** Returns `{ error: "News snapshot unavailable" }`.

---

### B4: External API Budget & Caching

| External API | Free Tier / Constraints | Home Load Calls | Deals Load Calls | Search Keystroke Flow | Caching & Rate Mitigations | Risk Assessment |
|---|---|---|---|---|---|---|
| **RAWG** | 20,000 calls / month | 1 call (popular games) | 0 calls | 1 call per debounced query | 30-min `sessionStorage` cache (`wr_rawg_search:*`), 300ms debounce on keystroke | **Low risk** of exceeding limit with regular user volume |
| **IsThereAnyDeal (ITAD)** | Rate-limited per API key | 0 direct calls (reads static snapshot `/data/itad-deals.json`) | 0 direct calls (reads static snapshot `/data/itad-deals.json`) | 0 calls | Static snapshot generated ahead of time (`scripts/fetchDataSnapshots.mjs`); `/api/itad-prices` has 30-min response caching & 30-req/5m IP limit | **Zero live frontend risk**; ITAD key is never hit repeatedly during browsing |
| **GamerPower** | Free public API | 0 direct calls (reads static snapshot `/data/gamerpower-free-games.json`) | 0 calls | 0 calls | Static snapshot pipeline + fallback in `FreeNow.jsx` with 10-min `sessionStorage` cache | **Safe** |
| **FreeToGame** | Free public API | 0 direct calls (reads `/data/always-free-games.json`) | 0 calls | 0 calls | Static snapshot loaded via `loadSnapshot('always-free-games')` | **Safe** |
| **News RSS Feeds** | Public RSS (IGN, PC Gamer, etc.) | 0 direct calls (reads `/data/gaming-news.json`) | 0 calls | 0 calls | Loaded via static snapshot; `/api/news` has 5-minute CDN stale-while-revalidate | **Safe** |
| **Telegram Bot API** | 30 msgs / sec globally; 1 msg / sec per chat | 0 calls | 0 calls | 0 calls | Handled exclusively via scheduled background cron (`scripts/sendTelegramAlerts.mjs`) with strict 1100ms per-chat spacing and automatic 429 retry backoff | **Safe** |

---

### B5: Auth, Redirects, and Legacy References

- **OAuth Redirect URLs:**
  - Evaluated in `src/lib/supabase.js:12-15` (`getAuthRedirectUrl()`):
    ```javascript
    export function getAuthRedirectUrl() {
      if (typeof window === 'undefined') return '/account'
      return `${window.location.origin}/account`
    }
    ```
  - Used in `Account.jsx:372, 389` and `AuthPage.jsx:116, 147`.
  - **Open Redirect Risk:** **None**. Redirect target is strictly pinned to `${window.location.origin}/account`.
- **Query Parameter Redirection ("return to"):**
  - Checked: No `?returnTo=` or `?redirect=` parsing exists in the app. Unauthenticated actions simply invoke tab switching (`navigateTab('signin')`).
- **Legacy Name & Domain References (`git grep -n -i "lootradar"`):**
  - Found **1 single hit**: `scripts/lib/itad.mjs:2`:
    ```javascript
    export const USER_AGENT = 'LootRadar/1.0 (free portfolio project)'
    ```
  - Logged as **Finding F-08** (Low / Info).

---

### B6: Frontend Robustness & Error States

- **Loading, Empty, and Error States by Feature:**
  - **Home (Discover):**
    - Skeletons: `<div className="lr-skeleton home-hero-skeleton" />`, `<div className="lr-skeleton" />` for news and cards (`Discover.jsx:1066, 1123, 1168`).
    - Error & Empty: Error state with retry button (`Discover.jsx:303`), empty state (`Discover.jsx:1209: "No recent stories are available."`), fallback image containers (`lr-art-fallback`).
  - **Deals:**
    - Loading: 24 skeleton cards (`Deals.jsx:22-28, 371`), `aria-busy={loading}`.
    - Error: `deals-error-box` (`Deals.jsx:357-363`) with explicit retry CTA (`aria-label="Retry loading deals"`).
    - Empty: `deals-empty-state` (`Deals.jsx:382-387: "No deals match these filters."`).
  - **Free Now:**
    - Loading: Skeletons for cards and tab counts (`FreeNow.jsx:361, 775, 868, 1001, 1118`).
    - Error: `free-error-box` with retry button (`FreeNow.jsx:942-947`).
    - Empty: `free-empty-state` across all tabs (`"No free games in this filter"`, `"No upcoming giveaways confirmed"`, `"No always-free games found"`, lines 974, 1024, 1150).
  - **Sales (Sale Calendar):**
    - Static config-driven (`src/data/sales.js`). No remote network dependency; computes next/live/upcoming sales synchronously using `useNow()` clock.
  - **Account:**
    - Loading: `loading`, `telegramLoading`, `settingsLoading` indicators with disabled submit buttons (`Account.jsx:466, 482, 573`).
    - Error: Toast alert banner with `error` styling (`Account.jsx:218, 257, 277, 307, 341, 358, 394`).
    - Unconfigured Env State: `Account.jsx:402: "Supabase environment variables are not configured."`
  - **Search:**
    - Debounced queries (300ms), `<SearchSkeleton rows={4} />` loading fallback (`HeaderSearch.jsx:12`), error text displayed on failed suggestions (`SearchSuggestions.jsx`), clear button (`HeaderSearch.jsx:116`).
- **Cleanup Functions Audit:**
  - **Event Listeners (`addEventListener` / `removeEventListener`):**
    - 16 total listeners registered across components (`hashchange`, `popstate`, `pointerover`, `focusin`, `mousedown`, `keydown`, `visibilitychange`, `scrollend`, `wishradar-shell-search`).
    - Verified: Every single listener has an identical, properly scoped `removeEventListener` inside its `useEffect` cleanup return function.
  - **Intervals (`setInterval` / `clearInterval`):**
    - Verified: Every `setInterval` call (`FreeGameChip.jsx:89`, `nowStore.js:12`, `Discover.jsx:768`, `News.jsx:183, 199`) returns a cleanup callback calling `clearInterval`.
- **Eslint / Oxlint Hook Rules & Dependencies:**
  - `oxlint` found **1 error**: conditional call to `useNow()` in `src/lib/dealsData.js:521` (violates React Rules of Hooks; recorded as **F-02**).
  - Several hooks contain redundant or missing callback dependencies (e.g., `App.jsx:520`, `Wishlist.jsx:631, 666`, `Account.jsx:129`), but state updates after unmount are prevented by active cancellation flags (`let cancelled = false; ... return () => { cancelled = true }` in `Account.jsx:126`, `Discover.jsx:1295`).

---

### B7: Recently Added Features End-to-End

| Feature | Scope / Components | Status | Evidence / Files |
|---|---|---|---|
| **1. Sale Calendar** | `/sales` route, Header button, Homepage banner, Data file, Date helper, Tests | **Present & Verified** | • Route `/sales` mapped in `App.jsx:365, 415, 763`<br>• Header CTA button in `App.jsx:631`<br>• Homepage banner `<SaleBanner />` in `Discover.jsx:1144`<br>• Data in `src/data/sales.js`<br>• Engine in `src/lib/saleCalendar.js`<br>• 100% passing tests in `src/lib/__tests__/saleCalendar.test.js` |
| **2. Landing & Auth Pages** | Landing page, Dedicated Auth page, OAuth / Email forms | **Present & Verified** | • `src/pages/LandingPage.jsx` and `src/pages/AuthPage.jsx` lazy-loaded in `App.jsx:36-37`<br>• Handles `signin`, `signup`, `forgot` hash routes (`App.jsx:737, 798`) |
| **3. Account Page** | User settings, Telegram link, Alert sensitivity, Password reset | **Present & Verified** | • Full tab view in `src/pages/Account.jsx` with tabs for Profile, Telegram, and Alerts<br>• Fully wired into Supabase auth and DB tables |
| **4. Avatar / Display-Name** | Database migration, UI selector, consistent column usage | **Present & Verified** | • Migration: `supabase/migrations/20261129_user_profiles.sql` defining `display_name` and `avatar_id`<br>• UI: Avatar picker & form in `Account.jsx:87-120, 205-206`<br>• App-level sync in `App.jsx:150-158` |
| **5. Search Suggestions & Clear** | Skeleton fallback, Clear input button, Debounced autocomplete | **Present & Verified** | • Clear button in `HeaderSearch.jsx:113-125` (`aria-label="Clear search"`)<br>• Suspense skeleton `<SearchSkeleton rows={4} />` in `HeaderSearch.jsx:9-15` |
| **6. Forward-Looping Carousel** | Hero carousel infinite navigation, Touch scroll snapping | **Present & Verified** | • Engine in `src/lib/carouselLoop.js`<br>• Integrated in `Discover.jsx:14, 690-800`<br>• Comprehensive test coverage in `src/lib/__tests__/carouselLoop.test.js` |
| **7. Dock Badge Removal** | Bottom nav counter badges cleanup | **Present & Verified** | • `src/App.jsx:827-847` renders only `<NavIcon>` and label `<span className="nav-label">`. No numeric badges or leftover `.nav-count` elements exist. |
| **8. Footer Spacing** | Mobile navigation clearance, Safe-area padding | **Present & Verified** | • `src/App.css:7170-7171`: `padding-bottom: calc(96px + env(safe-area-inset-bottom, 0px));`<br>• Prevents dock from overlapping footer content. |

---

### B8: Performance, Bundling, & Image Optimization

- **Top 10 Largest Chunks (`npm run build`):**
  1. `dist/assets/index-DHUHBbxP.js` — **527.71 kB** (gzip: 156.28 kB) *(Core app + vendor bundle)*
  2. `dist/assets/Discover-DWFenHCj.js` — **45.03 kB** (gzip: 12.30 kB)
  3. `dist/assets/Account-CARmKGsg.js` — **22.38 kB** (gzip: 6.69 kB)
  4. `dist/assets/FreeNow-CeX55DKE.js` — **20.47 kB** (gzip: 5.92 kB)
  5. `dist/assets/Wishlist-DmFmVIqZ.js` — **17.32 kB** (gzip: 5.63 kB)
  6. `dist/assets/AuthPage-DDmkG3oX.js` — **15.04 kB** (gzip: 4.33 kB)
  7. `dist/assets/GameDetailModal-gzeOEVGj.js` — **13.92 kB** (gzip: 4.67 kB)
  8. `dist/assets/News-CbaxdBLQ.js` — **12.50 kB** (gzip: 3.52 kB)
  9. `dist/assets/LandingPage-CQopQjCE.js` — **12.42 kB** (gzip: 2.58 kB)
  10. `dist/assets/SalesPage-DuQ4hNra.js` — **9.90 kB** (gzip: 2.78 kB)
  *(CSS: `dist/assets/index-CZUWyKRk.css`: 190.34 kB)*
- **Lazy-Loaded Routes:**
  - 100% of sub-views are lazy-loaded via `React.lazy()` in `src/App.jsx:27-37`: `Discover`, `FreeNow`, `Deals`, `SalesPage`, `Wishlist`, `News`, `Account`, `Library`, `LandingPage`, `AuthPage`, and `GameDetailModal`.
- **Heaviest Dependencies:**
  - `@supabase/supabase-js` (v2.119.2), `react-icons` (v5.7.0), `lucide-react` (v1.81.0), `react` / `react-dom` (v19.3.1).
- **Image Optimization & Attributes:**
  - `SafeImage.jsx`: Correctly accepts and binds `loading="lazy"`, `decoding="async"`, `referrerPolicy`, `fetchPriority`, `width`, and `height`.
  - Missing dimensions: `BrandLogo.jsx:12, 24, 29` and `Discover.jsx:352` omit explicit `width` / `height` HTML attributes, relying purely on Tailwind classes (`h-10 w-auto`, etc.), which can contribute to Cumulative Layout Shift (CLS) (logged as **F-13**).
  - Oversized Assets in `public/`:
    - `public/brand/WishRadar-logo-pack/preview-board.png`: **375.0 kB** (Unused presentation image from brand pack; logged as **F-14**).
    - `public/og-image.png`: **307.3 kB** (Standard OpenGraph preview, could be compressed).

---

### B9: Accessibility & SEO Basics

- **Accessibility Audit:**
  - **Icon-Only Buttons:** Evaluated across all components. High standard of compliance:
    - `DealCard.jsx:90`: `aria-label={actions.wishlisted ? 'Remove ...' : 'Add ...'}`
    - `DealCard.jsx:145`: `aria-label={actions.owned ? 'Remove ...' : 'Mark ...'}`
    - `HeaderSearch.jsx:116, 148`: `aria-label="Clear search"`, `aria-label="Search"`
    - `Deals.jsx:363`: `aria-label="Retry loading deals"`
  - **Alt Text:** `SafeImage.jsx` enforces `alt` text attribute; fallback rendered with `aria-hidden="true"` or `role="img"` when images fail.
  - **Focus Trap & Dialogs:** `GameDetailModal.jsx` and `ConfirmDialog.jsx` implement complete keyboard handling:
    - Listens to `Escape` key to close.
    - Focus trapped within modal via `Tab` / `Shift+Tab` cycling.
    - Initial focus directed to close button on mount.
    - Restores focus to trigger element on unmount.
    - Locks body scroll with `overflow: hidden`.
  - **Prefers-Reduced-Motion:** Comprehensively respected:
    - CSS media queries in `src/App.css` (lines 3547, 5811, 6591, 7453, 8466, 8867, 10371).
    - JS event listener in `Discover.jsx:476-490` pausing hero carousel autoplay when active.
    - `GameDetailModal.jsx:50` disables transition delays when motion is reduced.
- **SEO & Metadata:**
  - `index.html`: Title (`WishRadar | Your Game Intelligence`), Meta description, Open Graph tags (`og:title`, `og:description`, `og:image`, `og:type`), Twitter Card tags, Favicons (`favicon.svg`, `favicon.ico`, `apple-touch-icon-180.png`).
  - Web App Manifest: `<link rel="manifest">` is **missing** in `index.html` despite icons existing in `public/` (logged as **F-10**).
  - `robots.txt`: Correctly configured (`User-agent: *`, `Allow: /`, references `sitemap.xml`).
  - `sitemap.xml`: Present with valid URLs for `/`, `/free`, `/deals`, `/news`, `/library`, `/wishlist`, `/account`. Missing `/sales` route (logged as **F-11**).

---

### B10: Attribution & Legal Basics

- **Data Source Credits in Footer (`src/components/Footer.jsx:145-221`):**
  - **RAWG:** Credited with outbound link to `https://rawg.io`.
  - **GamerPower:** Credited with outbound link to `https://www.gamerpower.com`.
  - **IsThereAnyDeal:** Credited with outbound link to `https://isthereanydeal.com` ("Prices from IsThereAnyDeal").
  - **FreeToGame:** Credited with outbound link to `https://www.freetogame.com`.
  - **News Feeds:** Explicitly credits IGN, PC Gamer, and GameSpot with individual links.
- **Disclaimer & Icon Licensing (`src/components/Footer.jsx:230-234`):**
  - "Not affiliated with Steam, Epic Games, Sony or Microsoft. Prices and offers can change, so check the store before buying."
  - Explicit license attribution for icons: Simple Icons via `react-icons/si` (CC0 1.0), Font Awesome Free via `react-icons/fa6` (CC BY 4.0), Bootstrap Icons via `react-icons/bs` (MIT).
- **Privacy Policy / Terms of Service:**
  - **Missing**: Zero references or pages for Privacy Policy or Terms of Service exist in `src/` or `public/` (logged as **F-12**).
- **Store Logos & Artwork Licensing:**
  - Zero proprietary store logo files (Steam, Epic, PlayStation, Xbox, Nintendo) are stored as raster images in the repository.
  - All store/platform logos are rendered strictly as code-driven SVG vectors from open-source icon sets (Simple Icons CC0, Font Awesome Free CC BY 4.0).
  - Game cover images are dynamic URLs from remote provider CDNs and are not committed into repository storage.

---

## 4. Verified Findings Table

| ID | Severity | Area | File:Line | Proof | Impact | Suggested Fix | Effort |
|---|---|---|---|---|---|---|---|
| **F-01** | **Medium** | Security / Headers | `vercel.json:1-37` | `Get-Content vercel.json` | Missing all primary HTTP security headers: `Content-Security-Policy`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: DENY`, `Permissions-Policy`. Exposes site to clickjacking and MIME-type sniffing. | Add standard security header block to `vercel.json` for route `/(.*)`. | S |
| **F-02** | **Medium** | Code Quality / React | `src/lib/dealsData.js:521` | `oxlint` error: `const liveNow = subscribeToTime ? useNow() : staticNow` | Violates React Rules of Hooks by conditionally executing `useNow()`. Can cause hook count mismatches between renders if `subscribeToTime` changes. | Call `useNow()` unconditionally at top of custom hook or branch internally. | S |
| **F-03** | **Medium** | Performance / Bundling | `vite.config.js:105`, `dist/assets/index-DHUHBbxP.js` | `npm run build` output: 527.71 kB minified JS chunk | Root vendor/core bundle exceeds 500 kB limit, increasing First Contentful Paint time. | Configure Rolldown/Vite `output.manualChunks` to split vendor dependencies (e.g. `@supabase/supabase-js`, `lucide-react`, `react-icons`). | M |
| **F-04** | **Low** | Code Quality | `src/pages/Discover.jsx:400` | `textArea.innerHTML = value` in `decodeText()` | Unused helper utilizing DOM `innerHTML`. Not currently invoked, but an insecure pattern. | Remove dead `decodeText` function or replace with standard entity map. | S |
| **F-05** | **Low** | Observability | `src/lib/freeGames.js:476`, `src/lib/dealsData.js:470` | `git grep -n "console\." -- src api` | Unstripped console logs/errors in client-side production bundles. | Wrap in `import.meta.env.DEV` check or strip via Vite `esbuild.drop: ['console', 'debugger']`. | S |
| **F-06** | **Low** | State & Storage | `src/App.jsx:490-492` | `signOut()` removes only `wishradar_library` & `wishradar_wishlist` | When a user signs out via header menu (`handleShellSignOut`), `wishradar_user_profile` cache remains in localStorage until cleared from Account page. | Add `window.localStorage.removeItem('wishradar_user_profile')` and reset `userProfile` state inside `signOut()` in `src/App.jsx`. | S |
| **F-07** | **Low** | Dead Code | `src/components/ui.jsx:1-129` | File exists with 129 lines (`Button`, `Chip`, `SectionHeader`, `Card`), zero import statements across repository. | Dead component file adds clutter and potential confusion. | Safely delete `src/components/ui.jsx` or import components where relevant. | S |
| **F-08** | **Info** | Branding & Config | `scripts/lib/itad.mjs:2` | `USER_AGENT = 'LootRadar/1.0 (free portfolio project)'` | Outdated project name in outgoing ITAD API User-Agent header. | Update to `'WishRadar/1.0 (free portfolio project)'`. | S |
| **F-09** | **Info** | Documentation | `.env.example` | `Test-Path .env.example` returns `False` | No template file for environment variables to guide contributors or deployment configuration. | Create `.env.example` with dummy placeholders for all required keys. | S |
| **F-10** | **Low** | SEO / PWA | `index.html:15-18` | `grep -i "manifest" index.html` returned 0 matches | Icons `icon-192.png` and `icon-512.png` exist in `public/`, but `<link rel="manifest">` is missing in HTML head. Prevents PWA installability. | Create `public/manifest.json` and link it in `index.html`. | S |
| **F-11** | **Low** | SEO / Sitemap | `public/sitemap.xml:1-35` | `Get-Content public/sitemap.xml` | Newly launched `/sales` route is not included in the XML sitemap. | Add `<url><loc>https://wishradar.vercel.app/sales</loc>...</url>` to `sitemap.xml`. | S |
| **F-12** | **Low** | Legal / Compliance | `src/components/Footer.jsx` | `git grep -i "privacy\|terms"` returned 0 matches | Application lacks dedicated Privacy Policy and Terms of Service links/pages for user data collection (email/Supabase auth). | Add simple `/privacy` and `/terms` informational routes or links in footer. | S |
| **F-13** | **Low** | Performance / CLS | `src/components/BrandLogo.jsx:12-34`, `src/pages/Discover.jsx:352` | `git grep -n "<img" -- src` | Omitted explicit HTML `width` and `height` attributes on several `<img>` elements, relying purely on CSS sizing classes. Can contribute to layout shifts. | Add intrinsic `width` and `height` attributes to SVG logos and news cards. | S |
| **F-14** | **Low** | Performance / Assets | `public/brand/WishRadar-logo-pack/preview-board.png` | `Get-ChildItem public -Recurse` | Large presentation preview image (375 kB) tracked in `public/` that is never served by the web app. | Move non-runtime brand presentation assets out of `public/` into documentation or compress. | S |

---

## 5. SQL Check Queries for Supabase Editor

Run these exact queries in the Supabase SQL editor to verify live database RLS status:

```sql
-- 1. Check Row Level Security is enabled on all public tables
select tablename, rowsecurity 
from pg_tables 
where schemaname = 'public' 
order by tablename;

-- Expected result:
-- profiles: rowsecurity = true
-- saved_games: rowsecurity = true
-- telegram_connections: rowsecurity = true
-- telegram_link_codes: rowsecurity = true
-- notification_settings: rowsecurity = true
-- sent_alerts: rowsecurity = true
-- free_game_windows: rowsecurity = true
-- game_price_ids: rowsecurity = true

-- 2. Inspect all active RLS policies
select schemaname, tablename, policyname, cmd, roles, qual, with_check 
from pg_policies 
where schemaname = 'public' 
order by tablename, policyname;
```

---

## 6. Raw Command Log

| Command | Exit Code | Summary |
|---|---|---|
| `git ls-files "api/*"` | 0 | Listed actual API files: `api/itad-prices.js` and `api/news.js` |
| `git grep -n "/api/" -- src` | 0 | Verified src only calls `/api/news` and `/api/itad-prices` via fetch |
| `git grep -n "TELEGRAM_BOT_TOKEN" dist/assets/*.js` | 1 | Confirmed zero token references in client bundles |
| `Select-String -Path "dist\assets\*.js" -Pattern "\d{8,10}:AA..."` | 0 | Regex scan confirmed zero Telegram tokens in client bundles |
| `git ls-files \| Select-String "telegram-bot\|telegram-webhook"` | 0 | Confirmed alleged files do not exist |
| `git ls-files "supabase/*"` | 0 | Listed all active Supabase migrations and functions |
| `git grep -n "alter table.*enable row level security" supabase/` | 0 | Confirmed RLS enabled on all 8 application tables |
| `git grep -n "\.from('" -- src api` | 0 | Mapped all Supabase tables queried by client code |
| `Get-Content vercel.json` | 0 | Quoted vercel.json headers; security headers absent |
| `Test-Path dist/assets/*.map` | 0 | Returned False; proved no source maps emitted |
| `git ls-files \| Select-String "dealsData\|Deals\.jsx\|NewsCard\|Discover\.jsx\|freeGames"` | 0 | Listed actual matching source files; `NewsCard` absent |
| `git ls-files \| Select-String "NewsCard"` | 0 | Proved `NewsCard.jsx` does not exist |
| `git grep -n "dangerouslySetInnerHTML\|innerHTML" -- src api` | 0 | Found 1 match in `Discover.jsx:400` |
| `git grep -n -C 5 "fetch" -- src/lib/dealsData.js` | 0 | Verified no network fetch calls in `dealsData.js` |
| `git grep -n "\.title" -- src/pages/Deals.jsx` | 1 | No `.title` property accesses in `Deals.jsx` |
| `git ls-files \| Select-String "update-itad-deals"` | 0 | Proved `scripts/update-itad-deals.js` does not exist |
| `git grep -n "SUPABASE_SERVICE_ROLE_KEY"` | 0 | Found real usage in `sendTelegramAlerts.mjs` |
| `git log --all --diff-filter=A --name-only -- ".env*"` | 0 | Proved no `.env` files were ever committed |
| `git ls-files \| Select-String "\.env"` | 0 | Confirmed no `.env` tracked by Git |
| `git grep -n "decodeText" -- src` | 0 | Confirmed `decodeText` is defined but uninvoked |
| `git grep -n -C 5 "setInterval" -- src/pages/Discover.jsx` | 0 | Proved 6000ms interval with cleanup |
| `git grep -n "console\." -- src api` | 0 | Enumerated all active console calls |
| `git ls-files \| Select-String "OldAuthScreen\|BellIcon..."` | 0 | Confirmed zero legacy files exist |
| `git grep -n "bell-icon\|old-sale-calendar\|shell-bell"` | 1 | Confirmed zero legacy CSS classes exist |
| `git grep -n "ErrorBoundary" -- src` | 0 | Verified ErrorBoundary wraps tabs in `App.jsx` and `main.jsx` |
| `git grep -n "ProtectedRoute" -- src` | 1 | Confirmed `ProtectedRoute` does not exist |
| `git grep -n "account\|library" -- src/App.jsx` | 0 | Verified tab routing handling for signed out users |
| `git grep -n "supabase\.auth\.session" -- src` | 1 | Proved `supabase.auth.session()` does not exist |
| `git grep -n "supabase\.auth\." -- src` | 0 | Enumerated standard Supabase v2 auth methods |
| `git grep -n -C 5 "visibleCount" -- src/pages/Deals.jsx` | 0 | Proved 24-item pagination with "Load more deals" button |
| `git grep -n "localStorage\|sessionStorage" -- src` | 0 | Audited all storage keys across application |
| `npm test` | 0 | Executed full test suite: 208 passing tests, 0 failures, 37 suites |
| `git ls-files \| Select-String "test"` | 0 | Listed all 15 active unit/smoke test files |
| `npm run build` | 0 | Built client bundle; 2.56s; top chunk index-DHUHBbxP.js (527.71 kB) |
| `npm run lint` | 1 | Identified 1 hook error in `dealsData.js:521` and 69 warnings |
| `npm audit` | 1 | Failed due to sandbox environment DNS/network restriction |
| `npx --no-install depcheck` | 1 | Failed due to sandbox environment DNS/network restriction |
| `git grep -n "components/ui" -- src` | 1 | Proved `src/components/ui.jsx` is dead code (0 references) |
| `git grep -n "VITE_"` | 0 | Listed all public client env var usages |
| `git grep -n "process\.env\." -- api/ scripts/` | 0 | Verified all server-side secret usages |
| `git grep -n -i "lootradar"` | 0 | Found 1 legacy User-Agent string in `scripts/lib/itad.mjs:2` |
| `git grep -n "redirectTo" -- src` | 0 | Verified OAuth redirects strictly pinned to origin |
| `git grep -n "addEventListener" -- src` | 0 | Verified all 16 event listeners across UI components |
| `git grep -n "removeEventListener" -- src` | 0 | Confirmed matching removeEventListener in every cleanup function |
| `git grep -n "setInterval" -- src` | 0 | Verified all 5 setInterval calls in application |
| `git grep -n "clearInterval" -- src` | 0 | Confirmed all intervals cleaned up on unmount |
| `git grep -n "avatar_id\|display_name"` | 0 | Verified migration 20261129_user_profiles.sql and column consistency |
| `git grep -n "carouselLoop" -- src` | 0 | Proved forward-looping carousel and tests present |
| `git grep -n "lazy(" -- src/App.jsx` | 0 | Confirmed 100% of sub-views and routes are lazy-loaded |
| `Get-ChildItem public -Recurse` | 0 | Enumerated all static asset sizes and identified oversized brand files |
| `git grep -n "<img" -- src` | 0 | Inspected all image tags for loading/decoding and width/height attributes |
| `Get-Content index.html` | 0 | Verified title, description, OpenGraph, Twitter tags; noted missing manifest |
| `Get-Content public/sitemap.xml` | 0 | Verified XML sitemap structure; identified missing /sales entry |
| `Get-Content src/components/Footer.jsx` | 0 | Verified attribution for RAWG, GamerPower, ITAD, FreeToGame, news, icon licenses |
| `git grep -i "privacy\|terms"` | 1 | Proved absence of Privacy Policy and Terms of Service pages/links |
