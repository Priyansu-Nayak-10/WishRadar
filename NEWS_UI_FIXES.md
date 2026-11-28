# WishRadar News Page — UI Fixes & Architecture Report

Date: 2026-11-28  
Role: Senior Front-End Engineer  
Scope: Complete resolution of 6 diagnosed News UI issues across Vite, React 19, Vercel Serverless, and design system tokens.

---

## 1. Executive Summary & Verification

| Category | Status | Verification Detail |
| :--- | :---: | :--- |
| **Unit Test Suite** | **PASS** | `185 passed`, 0 failed (35 test suites) |
| **Production Build** | **PASS** | `vite build` completed in `1.98s` (0 errors) |
| **Horizontal Page Overflow** | **RESOLVED** | `scrollWidth === clientWidth` at 1440, 1024, and 390 viewports (0px overflow) |
| **Design Tokens & Hardcoded Colors** | **PASS** | 0 new hardcoded `#hex` colors added; 100% token compliance (`--c-topic-*`, `--panel`, `--bright`, `--muted`) |
| **Accessibility & Motion** | **PASS** | `aria-hidden="true"` on decorative elements, `@media (prefers-reduced-motion: reduce)` on all animations |

---

## 2. Issues, Root Causes, and Applied Fixes

### Issue A: Skeletons Translate Horizontally & Shift Off-Screen
- **Where:** `src/App.css` (lines 7465–7476), `src/pages/News.jsx`.
- **Root Cause:**
  - `@keyframes lr-shimmer` (`transform: translateX(-100% to 100%)`) was placed directly onto `.lr-skeleton`, `.news-feature-skeleton`, and `.news-skeleton` host elements, physically translating the entire card up to 848px to the right during load.
  - `.news-skeleton-layout` lacked bounding constraints (`width: 100%; max-width: 1280px; margin: 0 auto; overflow: hidden;`).
  - Header displayed a lone, disabled "Reload" button during load.
- **Fix Applied:**
  - Removed `animation: lr-shimmer` from skeleton hosts. Created `@keyframes lr-skeleton-pulse` animating opacity only (`0.65` to `1`, strictly 0 transform) with reduced-motion handling.
  - Constrained `.news-skeleton-layout` to match page container dimensions and grid column definitions.
  - Hid reload controls during loading state (`!loading && freshness.showReload`).
- **Measurements:**
  - Viewport 1440px: Before `2288px` (+848px overflow) $\rightarrow$ After `1440px` (0px overflow).
  - Viewport 1024px: Before `1604px` (+580px overflow) $\rightarrow$ After `1024px` (0px overflow).
  - Viewport 390px: Before `780px` (+390px overflow) $\rightarrow$ After `390px` (0px overflow).

---

### Issue B: Topic & Platform Filter UI Removal
- **Where:** `src/pages/News.jsx`, `src/lib/newsHelpers.js`, `src/App.css`, `src/lib/__tests__/news.test.js`.
- **Root Cause:**
  - Client-side filters hid relevant gaming articles and displayed misleading empty states without enhancing the user experience.
- **Fix Applied:**
  - Removed filter bar markup (`.news-filter-bar`, `.news-topic-chips`, `.news-platform-segment`, `.news-filter-note`, `.news-empty-state`).
  - Removed filter state (`topic`, `platform`, `filteredArticles` memo, URL param synchronization).
  - Removed deleted filter helpers (`filterNewsArticles`, `parseNewsFilterParams`, `buildNewsFilterSearch`) while preserving `NEWS_TOPIC_STYLE_MAP` and all topic metadata tokens.
  - Preserved card topic tags, platform badges, and data properties.

---

### Issue C: Feature Row Alignment (3/5 + 2/5, Equal Heights) & Hero Header Polish
- **Where:** `src/App.css` (lines 3610–3850), `src/pages/News.jsx`.
- **Root Cause:**
  - Hero card had a rigid 410px height while sidebar items had fixed min-heights causing column mismatch, clipping, and inner scrollbars.
- **Fix Applied:**
  - Configured `.news-feature-grid` to `grid-template-columns: repeat(5, minmax(0, 1fr))`, `gap: 16px; align-items: stretch; min-height: 440px;`.
  - Hero spans 3 columns (`grid-column: span 3; height: 100%; min-height: 440px;`).
  - Sidebar spans 2 columns (`grid-column: span 2; height: 100%; display: flex; flex-direction: column; gap: 8px;`).
  - Sidebar items use `flex: 1 1 0; min-height: 0; display: grid; grid-template-columns: 28px 82px minmax(0, 1fr); align-items: center; gap: 10px;` so 3 items share the container height evenly without clipping or scrollbars.
  - Polished hero card top row: Kept only `"Top story"` badge + `Source · time`. Moved topic chip and platform glyphs below the headline.
  - Suppressed generic/fallback `'news'` tag across all cards (`TopicTag` returns `null` for `'news'`).
  - Sidebar trending badge activates strictly when `coverageCount >= 3`.
  - Responsive stack: At $\le 1023\text{px}$, stacks vertically with 16:9 hero aspect ratio and natural sidebar height (`flex: 0 0 auto`).
- **Measurements:**
  - Desktop 1440px: Hero `440px` = Sidebar `440px` (100% equal height).
  - Desktop 1280px: Hero `440px` = Sidebar `440px` (100% equal height).

---

### Issue D: Refresh Icon Button, Background Auto-Refresh & Fallback Fix
- **Where:** `src/pages/News.jsx`, `src/App.css`, `api/news.js`, `src/lib/newsHelpers.js`.
- **Root Cause:**
  - Aggressive timeouts and all-or-nothing feed collection caused unnecessary fallback to saved snapshot; reload was a plain text button; tab idle periods did not refresh stories.
- **Fix Applied:**
  - Replaced "Reload" text with `RotateCcwIcon` in a 44px $\times$ 44px pill button with `.is-spinning` rotation animation (`lr-spin 0.8s linear infinite`) and reduced-motion guard.
  - Implemented dual-stage client fallback:
    - 9s client timeout budget for `/api/news`.
    - If pending at 2.5s, renders saved snapshot immediately (user sees stories fast) while spinner continues in background.
    - When live data arrives before 9s, articles swap in place silently without scroll jump, keeping `fallbackUsed: false`.
    - Only if the full 9s budget fails or errors does the yellow `"Saved news from X ago"` pill display.
  - Auto-refresh: Automatically refetches every 60 min while the tab is open and visible, or upon visibility change when returning after $\ge 60\text{ min}$.
  - Freshness ticker: Updates relative timestamp text every 60s without making network calls.
  - Server `/api/news.js`: Per-feed timeout 3.5s, total budget 6s, partial results accepted when $\ge 3$ sources succeed; CDN headers set to `public, s-maxage=300, stale-while-revalidate=600` with 60s client cooldown.

---

### Issue E: Pure Typographic No-Image Tiles & Excerpt Cleanup
- **Where:** `src/components/NewsTopicTile.jsx`, `src/App.css`, `scripts/lib/news.mjs`, `src/lib/newsHelpers.js`.
- **Root Cause:**
  - Previous fallback was either a plain color square or cluttered with non-standard icon glyphs (wrench, trophy, megaphone). Excerpts carried trailing syndication noise (`"The post ... appeared first on ..."`, spoilers, `"Read more"`).
- **Fix Applied:**
  - Replaced all icon glyphs with pure typography in Space Grotesk across 3 size variants:
    - **Hero (~758px $\times$ 440px):** Large Space Grotesk source title (`clamp(28px, 4vw, 42px)`), uppercase topic kicker, radial topic glow, faint radar watermark rings, and bottom accent line.
    - **Card (~280px $\times$ 158px):** Centered Space Grotesk source name (`20px`), uppercase topic kicker, radial topic glow, faint radar watermark, bottom accent line, and zero-clipping word wrapping.
    - **Thumb (82px $\times$ 76px):** Centered bold 2-letter monogram in Space Grotesk (`24px`, e.g. "NE", "PC", "PS") over soft topic glow and faint radar ring.
  - Cleaned excerpts: Stripped spoiler notices, `"The post ... appeared first on ..."`, `"Read more"`, and clamped to ~200 characters on clean word boundaries in both `clusterAndRankNews` and `cleanNewsText`.

---

## 3. Files Modified

| File | Purpose |
| :--- | :--- |
| [`src/App.css`](file:///e:/ProjectHub/WishRadar/wishradar/src/App.css) | Skeleton pulse animation, 3/5+2/5 equal height grid, 44px refresh icon button, typography-only fallback tiles |
| [`src/pages/News.jsx`](file:///e:/ProjectHub/WishRadar/wishradar/src/pages/News.jsx) | Filter removal, dual-stage 2.5s fallback flow, 60m auto-refresh, 60s freshness ticker, hero header polish |
| [`src/components/NewsTopicTile.jsx`](file:///e:/ProjectHub/WishRadar/wishradar/src/components/NewsTopicTile.jsx) | Pure typographic fallback tiles (Hero, Card, Thumb) with Space Grotesk, radar watermark, and zero icon glyphs |
| [`api/news.js`](file:///e:/ProjectHub/WishRadar/wishradar/api/news.js) | Serverless feed timeouts (3.5s per feed, 6s budget), partial results resilience, CDN headers (`s-maxage=300`) |
| [`src/lib/newsHelpers.js`](file:///e:/ProjectHub/WishRadar/wishradar/src/lib/newsHelpers.js) | `cleanNewsText` excerpt cleanup, `fetchLiveNews`, cache helpers, 9s client budget |
| [`scripts/lib/news.mjs`](file:///e:/ProjectHub/WishRadar/wishradar/scripts/lib/news.mjs) | `cleanSummary` excerpt sanitization, spoiler removal, ~200-char clamp |
| [`src/lib/__tests__/news.test.js`](file:///e:/ProjectHub/WishRadar/wishradar/src/lib/__tests__/news.test.js) | Unit tests for fallback state machine, ticker, caching headers, and tile typography |
| [`src/lib/__tests__/pagesSmoke.test.js`](file:///e:/ProjectHub/WishRadar/wishradar/src/lib/__tests__/pagesSmoke.test.js) | SSR rendering tests asserting zero topic icon glyphs in fallback tiles |
