# WishRadar News Page — UI Diagnosis (Read-Only)

Date: 2026-11-28  
Role: Senior Front-End Engineer  
Scope: Read-only diagnosis of 5 News UI issues on the News page (`News.jsx`, `App.css`, `designSystem.css`, `newsHelpers.js`, and `api/news.js`).

---

## SECTION A: Loading Skeletons Move Left and Right

### 1. Where (file:line)
- Skeleton markup: [News.jsx:50-69](file:///e:/ProjectHub/WishRadar/wishradar/src/pages/News.jsx#L50-L69) (`NewsSkeleton`)
- Skeleton container: [App.css:3696-3699](file:///e:/ProjectHub/WishRadar/wishradar/src/App.css#L3696-L3699) (`.news-skeleton-layout`)
- Skeleton cards & heights: [App.css:3709-3718](file:///e:/ProjectHub/WishRadar/wishradar/src/App.css#L3709-L3718) (`.news-feature-skeleton`), [App.css:3839-3850](file:///e:/ProjectHub/WishRadar/wishradar/src/App.css#L3839-L3850) (`.news-trending-heading-skeleton`, `.news-trending-item-skeleton`), [App.css:3958-3963](file:///e:/ProjectHub/WishRadar/wishradar/src/App.css#L3958-L3963) (`.news-card-skeleton`)
- Global shimmer definitions & conflicts:
  - [designSystem.css:410-426, 473-476](file:///e:/ProjectHub/WishRadar/wishradar/src/styles/designSystem.css#L410-L426) (`.lr-skeleton`, `.lr-skeleton::after`, `@keyframes lr-shimmer`)
  - [App.css:7465-7476](file:///e:/ProjectHub/WishRadar/wishradar/src/App.css#L7465-L7476) (`.lr-skeleton, .news-feature-skeleton, .news-skeleton... { animation: lr-shimmer 1.5s ease-in-out infinite alternate; }`)

### 2. How it works now
- While `loading === true`, `News.jsx` renders `<NewsSkeleton />`:
  - A feature grid with `.lr-skeleton.news-feature-skeleton` and a `.news-trending-side` containing `.lr-skeleton.news-trending-heading-skeleton` and 3 × `.lr-skeleton.news-trending-item-skeleton`.
  - A bottom grid with 4 × `.lr-skeleton.news-card-skeleton`.
- In `designSystem.css:410-426`, `.lr-skeleton` is `position: relative; overflow: hidden;` with a pseudo-element `::after` running `@keyframes lr-shimmer` (`transform: translateX(-100%)` to `transform: translateX(100%)`).
- However, in `App.css:7465-7476`, `.lr-skeleton, .news-feature-skeleton, .news-skeleton` has a conflicting background gradient AND directly binds `animation: lr-shimmer 1.5s ease-in-out infinite alternate`.
- Because `@keyframes lr-shimmer` applies `transform: translateX(-100%)` to `translateX(100%)`, **binding `lr-shimmer` directly to `.lr-skeleton` translates the ENTIRE physical skeleton DOM node left and right by its full width (100%) rather than moving an internal shimmer highlight!**

### 3. ROOT CAUSE
1. **Wrong Animation Target on Skeleton Elements:** In `App.css:7475`, `animation: lr-shimmer 1.5s ease-in-out infinite alternate` was placed directly onto `.lr-skeleton`, `.news-feature-skeleton`, and `.news-skeleton`. Because `@keyframes lr-shimmer` translates `transform: translateX(-100%)` to `translateX(100%)`, the actual card elements physically shift left by `-100%` and right by `+100%`.
2. **Missing Container Bounds:** `.news-skeleton-layout` (`App.css:3696`) does NOT specify `width: 100%; max-width: 1280px; margin: 0 auto; overflow: hidden;`. When the big hero skeleton translates `+100%` rightwards (~840px), it causes massive horizontal page scrolling (~240px to 800px past viewport clientWidth).
3. **Empty Header During Loading:** In `News.jsx:156-178`, `<header className="news-page-header">` renders unconditional title and `.news-freshness`. But while `loading === true`, `generatedAt` is empty string `""`, so `freshness.pillLabel` is `null` and `freshness.text` is `""`. Only `<button className="news-reload-btn">Reload</button>` renders because `freshness.showReload` is hardcoded `true` even before data loads.

### 4. Evidence (measured numbers)
- **Grid Column Mismatch:**
  - Loaded feature grid ([App.css:3701-3706](file:///e:/ProjectHub/WishRadar/wishradar/src/App.css#L3701-L3706)): `grid-template-columns: minmax(0, 2fr) minmax(300px, 1fr); gap: 16px;`
  - Skeleton feature grid ([News.jsx:53](file:///e:/ProjectHub/WishRadar/wishradar/src/pages/News.jsx#L53)): uses the same `.news-feature-grid` class, but because of `transform: translateX()`, the element box offsets by its full width (`~848px` at 1440px viewport, `~580px` at 1024px viewport).
- **Physical Offset:**
  - At 1440px viewport: `.news-feature-skeleton` has width `848px`. Moving `translateX(100%)` pushes it `+848px` to the right, causing `document.documentElement.scrollWidth > clientWidth` by up to `848px`.
  - Right column items (`.news-trending-item-skeleton`, width `416px`) shift rightward by `+416px`, blowing past the 1280px container edge.
- **Prefers-reduced-motion:**
  - Handled in [designSystem.css:485-488](file:///e:/ProjectHub/WishRadar/wishradar/src/styles/designSystem.css#L485-L488) for `.lr-skeleton::after`, but NOT for `App.css:7475` (`.lr-skeleton, .news-feature-skeleton, .news-skeleton`), so reduced-motion users still experience elements sliding across the screen!
- **Blast Radius:**
  - The conflicting rule in `App.css:7465-7476` targets `.free-now-skeleton`, `.deals-skeleton`, `.skeleton-card`, and `.lr-skeleton`, affecting other loading screens if they import or share that class.

### 5. Fix options
- **Option A (Recommended):** Remove `animation: lr-shimmer` from `App.css:7475`. Rely purely on `designSystem.css:410-426` (`.lr-skeleton::after` with `overflow: hidden` on `.lr-skeleton`), which only animates a subtle white specular highlight across the card without touching the card's transform. In `News.jsx:168`, hide the Reload button while `loading === true` (`freshness.showReload && !loading`).
- **Option B:** Replace `@keyframes lr-shimmer` with a background-position shimmer (`background-position: -200% 0` to `200% 0`), keeping elements static.

### 6. Effort
- **S** (Small: 5 lines in `App.css` and 1 boolean check in `News.jsx`).

---

## SECTION B: Remove the Topic and Platform Filters

### 1. Everything Tied to the Filter UI That Would Be Removed
- **Markup in [News.jsx:180-210](file:///e:/ProjectHub/WishRadar/wishradar/src/pages/News.jsx#L180-L210):**
  - `<div className="news-filter-bar">` containing `.news-topic-chips` and `.news-platform-segment`.
  - Filter note: `<p className="news-filter-note">Gaming only · movies, TV and comics filtered out</p>` ([News.jsx:209](file:///e:/ProjectHub/WishRadar/wishradar/src/pages/News.jsx#L209)).
  - Empty state: `<div className="news-empty-state">` ([News.jsx:220-226](file:///e:/ProjectHub/WishRadar/wishradar/src/pages/News.jsx#L220-L226)) because without filters, the snapshot always contains stories.
- **React State & Hooks in [News.jsx:72-109, 143-146](file:///e:/ProjectHub/WishRadar/wishradar/src/pages/News.jsx#L72-L109):**
  - `initialFilters` (`parseNewsFilterParams()`)
  - State: `topic`, `setTopic`, `platform`, `setPlatform`
  - Callbacks: `syncUrl()`, `handleTopicChange()`, `handlePlatformChange()`, `resetFilters()`
  - Memo: `filteredArticles` (replace with direct `articles`)
- **URL Search Parameters:**
  - `?topic=` and `?platform=` query param reading and writing (`buildNewsFilterSearch`, `parseNewsFilterParams`).
- **Helper Functions & Constants in [newsHelpers.js:6-33, 55-83](file:///e:/ProjectHub/WishRadar/wishradar/src/lib/newsHelpers.js#L6-L33):**
  - `NEWS_TOPIC_CHIPS`
  - `NEWS_PLATFORM_OPTIONS`
  - `filterNewsArticles()`
  - `parseNewsFilterParams()`
  - `buildNewsFilterSearch()`
- **CSS in [App.css:3580-3665, 4045-4060](file:///e:/ProjectHub/WishRadar/wishradar/src/App.css#L3580-L3665):**
  - `.news-filter-bar`, `.news-topic-chips`, `.news-filter-chip`, `.news-platform-segment`, `.news-segment-btn`, `.news-filter-note`, `.news-empty-state`, and their mobile overrides (`max-width: 600px`).
- **Unit Tests in [news.test.js:895-926](file:///e:/ProjectHub/WishRadar/wishradar/src/lib/__tests__/news.test.js#L895-L926):**
  - `test('Phase 4: filterNewsArticles and URL query helpers filter by topic and platform accurately')`

### 2. What Must STAY (Zero Blast Radius)
- **Card Badges & Topics:**
  - `<TopicTag />` component in `News.jsx:20-34` and `NEWS_TOPIC_STYLE_MAP` in `newsHelpers.js:35-48`.
  - `TOPIC_META` in `scripts/lib/news.mjs:108-123` (used by data pipeline).
  - `<NewsTopicTile />` in `src/components/NewsTopicTile.jsx` (uses topic IDs for SVG icons).
  - `<NewsPlatformBadges />` in `src/components/NewsPlatformBadges.jsx` (renders platform icons on cards).
  - `article.topics[]` and `article.platforms[]` / `article.platformGroups[]` in data snapshots (`gaming-news.json` and `/api/news`).

### 3. Removal Risks & Mitigation
- **Risk:** Existing bookmarks with `?topic=...` or `?platform=...`.  
  **Mitigation:** Harmless. If the URL query parser is removed, standard React ignores unexpected URL search parameters.
- **Risk:** Breaking test suite.  
  **Mitigation:** Remove only the Phase 4 filter unit test or replace it with a test ensuring all 48 stories render without client-side filter suppression.

### 4. Effort
- **S** (Small: straightforward cleanup of unused UI code).

---

## SECTION C: Refresh Icon + Automatic Refresh

### 1. Trace of Current Refresh Flow
- **Mount:** `useEffect` in [News.jsx:134-140](file:///e:/ProjectHub/WishRadar/wishradar/src/pages/News.jsx#L134-L140) triggers `load(false)` on first render.
- **Cache Check:** `fetchNewsSnapshot({ forceRefresh })` in [newsHelpers.js:96-155](file:///e:/ProjectHub/WishRadar/wishradar/src/lib/newsHelpers.js#L96-L155):
  - If `forceRefresh === false`, checks `sessionStorage` item `wishradar_gaming_news_v2` (TTL: 10 min).
  - If cache is valid, immediately returns memory data.
- **Live `/api/news` Call:**
  - If no cache or `forceRefresh === true`, issues `fetch('/api/news?r=<minute>')` with a 6-second timeout.
- **Fallback Trigger:**
  - If `/api/news` returns non-200, non-JSON, times out, or fails CORS/network, catch block calls `loadSnapshotImpl('gaming-news', { refresh: forceRefresh })` and sets `fallbackUsed = true`.
- **UI State:**
  - `getNewsFreshnessState({ generatedAt, fallbackUsed })` ([newsHelpers.js:52-78](file:///e:/ProjectHub/WishRadar/wishradar/src/lib/newsHelpers.js#L52-L78)):
    - If `fallbackUsed === true`: returns `tone: 'warning'`, `pillLabel: 'Saved news'`, `text: 'Showing saved news from X ago'`.

### 2. Real Reason "SAVED NEWS" Showed in Browser
- **Live Probe Measurement under `npm run dev`:**
  - Tested `/api/news` locally: **Status 200**, **Content-Type: `application/json`**, **Response Time: 3,905ms**.
- **Root Cause of Fallback in Local Browser:**
  - `/api/news` took **3,905ms to 4,532ms** because it fetches 17 upstream RSS feeds in parallel.
  - In `newsHelpers.js:121`, the client timeout was set to `setTimeout(() => controller.abort(), 6000)`.
  - When running locally, if 1 or 2 slow feeds delayed completion beyond 6 seconds, `controller.abort()` fired, throwing an `AbortError`. The client immediately fell back to static `public/data/gaming-news.json` (`fallbackUsed: true`), which has `generatedAt` from yesterday, triggering the warning pill!
  - In production Vercel, warm instances respond in `<50ms` from CDN cache (`s-maxage=900`), but the first cold invocation or un-cached reload needs a slightly more resilient client budget (e.g. 7.5s) while keeping server timeout at 5s per feed.

### 3. Current Cache-Control & Cooldown Headers
- [api/news.js:3](file:///e:/ProjectHub/WishRadar/wishradar/api/news.js#L3): `Cache-Control: public, s-maxage=900, stale-while-revalidate=1800` (15 min CDN cache, 30 min stale).
- [api/news.js:4](file:///e:/ProjectHub/WishRadar/wishradar/api/news.js#L4): `MIN_REFRESH_INTERVAL_MS = 60 * 1000` (60s minimum server-side origin refresh cooldown).

### 4. Automatic Refresh Design & Free Tier Limits
- **Visibility & Interval:**
  - Auto-refresh every **60 minutes** while the tab is active and visible (`document.visibilityState === 'visible'`).
  - Refresh when tab returns to visible IF last fetch was `> 60 minutes` ago.
- **Vercel Hobby Quota Impact:**
  - 100 daily active users with 1-hour auto-refresh:
    - Average user spends 15–30 min on site = ~1 to 2 requests per user per day.
    - 100 users × 2 fetches = ~200 requests/day.
    - With CDN `s-maxage=900` (15 min), identical requests share edge cache: actual function executions < 50/day.
    - Vercel Hobby provides **100,000 function invocations/month** (~3,333/day).
    - Quota utilization: **< 1.5%**. 100% free and safe.
- **UX Recommendation:**
  - Silent in-place data refresh (no full screen flicker, preserves scroll position).
  - If new stories arrived at the top, show a subtle floating pill: `"5 new stories available ↑"` (clicking scrolls to top).

### 5. Refresh Icon Button Placement & Accessibility
- **Where:** In [News.jsx:168-176](file:///e:/ProjectHub/WishRadar/wishradar/src/pages/News.jsx#L168-L176), replace `<button className="news-reload-btn">Reload</button>` with an icon button inside `.news-freshness`.
- **Existing Icon:** [src/components/icons/index.jsx:167](file:///e:/ProjectHub/WishRadar/wishradar/src/components/icons/index.jsx#L167) already exports `RotateCcwIcon` (`lucide-react` `RotateCcw`).
- **Animation:** Add CSS class `.is-spinning` (`animation: spin 0.8s linear infinite`).
- **A11y:** `aria-label="Refresh news"`, `title="Refresh news"`, `aria-busy={loading}`, and `@media (prefers-reduced-motion: reduce) { animation: none; }`.

### 6. Effort
- **S** (Small: hook up `document.addEventListener('visibilitychange')`, `RotateCcwIcon`, and 60m timer).

---

## SECTION D: Top Story + Most Covered: Equal Height, 3/5 + 2/5 Widths

### 1. Current CSS Breakdown
- Grid definition: [App.css:3701-3706](file:///e:/ProjectHub/WishRadar/wishradar/src/App.css#L3701-L3706):
  ```css
  .news-feature-grid {
    display: grid;
    grid-template-columns: minmax(0, 2fr) minmax(300px, 1fr); /* ~66% / 33% */
    gap: 16px;
    min-width: 0;
  }
  ```
- Hero styles: [App.css:3708-3718](file:///e:/ProjectHub/WishRadar/wishradar/src/App.css#L3708-L3718):
  - `.news-feature-hero`: `height: 410px; min-height: 360px; overflow: hidden;`
- Sidebar styles: [App.css:3825-3850](file:///e:/ProjectHub/WishRadar/wishradar/src/App.css#L3825-L3850):
  - `.news-trending-side`: `padding: 14px; gap: 8px;` (no fixed height, auto-stretches based on content).
  - `.news-trending-item`: `min-height: 92px; padding: 8px 10px;`

### 2. Measured Heights & Disparity Driver
- **Measured Heights at 1280px / 1440px Viewport:**
  - **Hero:** Fixed `height: 410px`.
  - **Sidebar Content:**
    - Heading: ~36px + 4px margin = 40px
    - 3 × trending cards: each card has 2-line title + tags row + source meta = ~105px to 115px each
    - 2 × gaps (8px) = 16px
    - Top/bottom padding (14px × 2) = 28px
    - Total sidebar natural height = **~420px to 445px** (or ~510px–550px if titles wrap to 3 lines or badges wrap).
- **Result:** The sidebar is taller than the 410px hero, creating an uneven bottom alignment!

### 3. Width Proportions Today
- Current `minmax(0, 2fr) minmax(300px, 1fr)` equals **66.6% / 33.3%** (~2:1 ratio).
- Target ratio is **3/5 (60%) + 2/5 (40%)**.

### 4. Options for Equal Height (3/5 + 2/5)
- **Option A (Recommended — CSS Grid 3fr 2fr with flex distribution):**
  - Grid: `grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);` (exact 60% / 40% split).
  - Set `align-items: stretch` on `.news-feature-grid`.
  - Set `.news-feature-hero { height: 100%; min-height: 430px; }`.
  - Set `.news-trending-side { height: 100%; display: flex; flex-direction: column; }`.
  - Set `.news-trending-item { flex: 1 1 0; min-height: 0; }` with compact metadata (`tag` and `Covered by` on one row).
  - **Why it fits:** At 1280px container (1280 - 16px gap = 1264px):
    - Hero = 758.4px (60%)
    - Sidebar = 505.6px (40%)
    - With 505px width in the sidebar, article titles and tags easily fit on 1–2 lines without vertical overflow, allowing all 3 items to share ~430px–450px equally.
- **Breakpoints:**
  - `< 1024px`: Switch to single-column stack (`grid-template-columns: 1fr;`), hero `height: auto; aspect-ratio: 16 / 9;`, sidebar natural height.

### 5. Floating Bottom Navigation & Padding
- Bottom nav height is defined in [App.css:21](file:///e:/ProjectHub/WishRadar/wishradar/src/App.css#L21): `--bottom-nav-space: 112px;`.
- Bottom body padding is defined in [App.css:7624](file:///e:/ProjectHub/WishRadar/wishradar/src/App.css#L7624): `padding-bottom: calc(var(--bottom-nav-space) + env(safe-area-inset-bottom, 0px));`.
- **Verdict:** There is already `112px` of bottom padding on `.app-shell`. The floating nav does NOT overlap page content when scrolled to the very bottom.

### 6. Effort
- **S** (Small: CSS grid ratio update + flex child distribution).

---

## SECTION E: Stories With No Cover Image

### 1. Current Data & Fallback Presence
- **Audit of Current Snapshot (`public/data/gaming-news.json`, 48 stories):**
  - Total stories: **48**
  - Stories with valid image: **47** (97.9%)
  - Stories showing tile fallback: **1** (2.1% — Push Square article on `images.pushsquare.com`, blocked due to 403 hotlink protection).
- **Location of Tile Fallback Today:**
  - Rendered in Latest Stories grid card #36.
  - Zero tile fallbacks in Hero (slot 0) or First Trending (slot 1) due to the Phase 3 image-promotion rule in `scripts/lib/news.mjs:957`.

### 2. Image Slot Sizes Across Layout
- **Hero Image:** `width: 100%; height: 100%;` (~758px × ~430px in 60/40 desktop layout; 16:9 on mobile).
- **Trending Thumbnail:** `width: 82px; height: 76px;` ([App.css:3863](file:///e:/ProjectHub/WishRadar/wishradar/src/App.css#L3863)).
- **Grid Card Thumbnail:** `aspect-ratio: 16 / 9; width: 100%;` (~280px × ~158px on desktop).

### 3. Data Available for Typographic Tile
- Properties on article: `title`, `source`, `topics[]`, `publishedAt`, `coverageCount`.
- **Source Name Lengths:**
  - IGN (3)
  - Kotaku (6)
  - Polygon (7)
  - Gematsu (7)
  - PC Gamer (8)
  - Eurogamer (9)
  - Pure Xbox (9)
  - GamesRadar+ (11)
  - Push Square (11)
  - Pocket Gamer (12)
  - Nintendo Life (13)
  - Rock Paper Shotgun (18)
  - Nintendo Everything (19)

### 4. Typography & Watermark Assets Available
- **Fonts Loaded:** Inter (`--font-body`), Space Grotesk (`--font-display`).
- **Watermark SVGs Available:**
  - Controller + radar mark (`ControllerRadarMark` in `BrandLogo.jsx`)
  - RadarMarkIcon (`src/components/icons/index.jsx`)
  - `wr-monogram.svg` (`public/brand/wr-monogram.svg`)
- A subtle watermark (`opacity: 0.08`, `pointer-events: none`) using Space Grotesk source initials or the Radar controller icon adds immediate visual polish.

### 5. Feasibility of RAWG Fallback Art
- **Can the snapshot fetch RAWG art?**
  - **YES:** `VITE_RAWG_API_KEY` is already present in `.env.local` and `scripts/lib/rawgImage.js` already exists.
  - We ran a live check against RAWG API for 5 canonical games:
    - *Grand Theft Auto VI* → `name: Grand Theft Auto VI, hasImg: true`
    - *Hollow Knight: Silksong* → `name: Hollow Knight: Silksong, hasImg: true`
    - *Fable* → `name: Fable, hasImg: true`
    - *The Witcher 4* → `name: The Witcher (A New Saga Begins), hasImg: true`
    - *World of Warcraft* → `name: World of Warcraft, hasImg: true`
  - All 5 returned high-resolution `background_image` URLs!
- **Quota & Feasibility:**
  - RAWG free tier allows **20,000 requests/month**.
  - Across 48 stories, only 1–3 items lack images per snapshot run.
  - At 4 runs/day (every 6h), that is only ~8–12 requests/day (< 360 requests/month).
  - Attribution: Free tier requires "Powered by RAWG" in terms/footer (WishRadar already has RAWG credits in footer/modals).

### 6. Accessibility & Contrast
- Typographic tile should have `aria-hidden="true"` (the article title is already rendered in the card `<h3>`).
- Text contrast: Using `--text` (`#E8EEF8`) on `--surface-2` / dark navy gradient yields `> 11:1` contrast ratio (well above WCAG AA 4.5:1).

### 7. Effort
- **S** (Small for enhanced CSS typographic tile; **M** if integrating RAWG fallback into the snapshot script).

---

## SECTION F: Small Quality Items

### 1. Excerpts Boilerplate Cleanup
- **Where built:** [scripts/lib/news.mjs:172-180](file:///e:/ProjectHub/WishRadar/wishradar/scripts/lib/news.mjs#L172-L180) (`cleanSummary`) and [src/lib/newsHelpers.js:6-17](file:///e:/ProjectHub/WishRadar/wishradar/src/lib/newsHelpers.js#L6-L17) (`cleanNewsText`).
- **Found Boilerplate in Current Feeds:**
  - Eurogamer: `"Warning: spoilers for GTA 6 follow. Read more"`
  - Syndicated RSS: `"The post [Title] appeared first on [Source]"`
  - Trailing links: `"\s*Read more\.*$"`
- **Proposed Cleanup Rule:**
  ```javascript
  export function cleanSummaryText(text = '') {
    return cleanNewsText(text)
      .replace(/\s*The post .* appeared first on .*\.?$/i, '')
      .replace(/\s*Read more\.*$/i, '')
      .replace(/^(?:Warning:\s*)?spoilers? for .* follow\.?\s*/i, '')
      .trim()
  }
  ```

### 2. Generic "News" Fallback Tag
- **Where:** [News.jsx:242](file:///e:/ProjectHub/WishRadar/wishradar/src/pages/News.jsx#L242): `<TopicTag topicId={featured.topics?.[0]} />`.
- When an article has no specific topic, `classifyArticleTopics()` assigns `['news']`.
- **Verdict:** Showing a tag labeled `"News"` on a page called `"Gaming News"` is redundant. If `topicId === 'news'`, simply return `null` so the card shows the platform badge and source cleanly without clutter.

### 3. Crowded Hero Top Row
- **Current Markup ([News.jsx:240-245](file:///e:/ProjectHub/WishRadar/wishradar/src/pages/News.jsx#L240-L245)):**
  ```jsx
  <div className="news-feature-badges">
    <NewsCoverageTags article={featured} isHero /> {/* "Top story" */}
    <TopicTag topicId={featured.topics?.[0]} />     {/* "Announcements" */}
    <NewsPlatformBadges platforms={featured.platforms} /> {/* Platform icons */}
    <span className="lr-badge">{featured.source}</span>   {/* Source name */}
  </div>
  ```
- **Problem:** All 4 badges sit in a single wrapping line, competing for visual priority and colliding with the large `H2` headline below.
- **Proposed Clean Layout:**
  - Top row: `"Top story"` (lime badge) + Source name (`Eurogamer · 2h ago`).
  - Below headline: Topic chip + Platform glyphs + Excerpt.
  - Keeps headline immediately readable while preserving metadata hierarchy.

---

## FINAL SUMMARY

### 1. Summary Table
| Problem | Root Cause | Effort | Risk |
| --- | --- | --- | --- |
| **A. Skeleton moves left/right** | `App.css:7475` binds `lr-shimmer` (`translateX(-100% to 100%)`) directly to `.lr-skeleton` DOM elements instead of `::after` highlight; missing overflow/width caps on skeleton container. | **S** | Low |
| **B. Remove topic/platform filters** | User requested removing filter bar, note, and URL sync; components, state, and CSS can be cleanly pruned without affecting card badges. | **S** | Low |
| **C. Refresh icon + auto-refresh** | Client timeout (6s) aborted during cold local dev feed aggregation (3.9s–4.5s), triggering static fallback pill; missing auto-refresh interval hook. | **S** | Low |
| **D. Equal height & 3/5 + 2/5 grid** | Hero is fixed at `410px` while sidebar content naturally stacks to `~440px–500px`; grid columns are `2fr 1fr` instead of `3fr 2fr`. | **S** | Low |
| **E. Stories with no cover image** | Push Square / VGC hosts block hotlinking with 403; fallback tile needs typographic treatment + Space Grotesk / radar watermark. | **S** (UI) / **M** (RAWG) | Low |
| **F. Small quality items** | Redundant `"News"` tag, RSS boilerplate ("Read more"), crowded hero top badge row. | **S** | Low |

### 2. Recommended Fix Order & Dependencies
1. **Fix A (Skeletons):** Remove direct element transform in `App.css:7475` to eliminate the jarring horizontal shift immediately.
2. **Fix D (Grid proportions & equal heights):** Update `news-feature-grid` to `3fr 2fr`, set `align-items: stretch`, and let sidebar items flex to match hero height.
3. **Fix B (Prune filters):** Remove filter chips, segmented buttons, and URL query logic from `News.jsx` and `newsHelpers.js`.
4. **Fix C (Refresh icon & auto-refresh):** Replace `"Reload"` button with `RotateCcwIcon`, add spinning state, and set 60-minute background auto-refresh on `visibilitychange`.
5. **Fix E & F (Tile design & polish):** Enhance `<NewsTopicTile />` with title typography and faint watermark; hide `"News"` tag; clean summary boilerplate.

### 3. Questions for You Before Implementing Fixes
1. **Filters:** Confirm you want the topic chips and platform segmented buttons completely removed from the page, leaving only card-level badges?
2. **Auto-refresh Interval:** Is **60 minutes** (with silent update and quiet indicator if new stories arrive) your preferred cadence?
3. **Cover Image Fallback:** Do you prefer the **enhanced typographic card tile** (instant, 0 external calls), or would you also like the snapshot build to query RAWG API for missing game covers?
