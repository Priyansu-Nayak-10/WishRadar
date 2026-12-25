# WishRadar Vercel Deployment Reduction Plan

## Overview

Previously, `.github/workflows/epic-free-games.yml` ran every 30 minutes and pushed updated `public/data/*.json` snapshots directly to `main`, triggering up to 48 Vercel deployments per day just to keep Telegram alerts timely.

To reduce Vercel deployments without delaying Telegram alerts, we are decoupling **in-job alert freshness** from **git-committed website snapshots** in two phases.

---

## Phase 1 (Applied)

### What Changed
- **`.github/workflows/telegram-alerts.yml`**:
  - Added `Fetch Epic free games` (`npm run fetch:epic`, `continue-on-error: true`).
  - Added `Fetch ITAD deals & giveaway snapshots` (`npm run fetch:snapshots -- --skip-news`, `continue-on-error: true`) using `ITAD_API_KEY` and `RAWG_API_KEY` (with `VITE_RAWG_API_KEY` fallback).
  - Added `Warn on snapshot fetch failure` to emit GitHub Actions `::warning::` annotations if `fetch_epic` fails, `fetch_snapshots` fails, or `steps.fetch_snapshots.outputs.gamerpower_ok != 'true'`, while still allowing `Send due Telegram alerts` to run using the checked-out snapshots.
  - Preserved `permissions: contents: read` (never commits or pushes), existing `workflow_run` + `workflow_dispatch` triggers, secret/table checks, and `telegram-alert-delivery` concurrency settings.

---

## Pending Steps

### 1. Supabase Cron Setup & Verification (Manual)
Set up Supabase Cron to trigger `workflow_dispatch` for:
- **Telegram alerts** (`telegram-alerts.yml`): every 15 minutes
- **Data snapshots** (`epic-free-games.yml`): hourly
- **Telegram digests** (`digests.yml`): hourly

Confirm that `workflow_dispatch` runs appear and succeed in GitHub Actions for all three workflows.

### 2. Phase 2 (After Confirmation)
Once Supabase Cron timers are confirmed:
- Remove `workflow_run` from `.github/workflows/telegram-alerts.yml` (keep `workflow_dispatch`).
- Remove `schedule` from `.github/workflows/epic-free-games.yml` and `.github/workflows/digests.yml` (keep `workflow_dispatch`).
- Leave `.github/workflows/news-snapshot.yml` untouched.

---

## Rollback Steps

### Rollback Phase 1 (before merging to `main`)
1. Switch back to `main` or delete the feature branch:
   ```bash
   git checkout main
   git branch -D chore/reduce-vercel-deployments
   ```
2. If Phase 1 was already merged to `main`, revert the commit:
   ```bash
   git revert <phase-1-commit-sha>
   git push origin main
   ```

### Rollback Phase 2 (if already applied)
1. Disable or pause the Supabase Cron jobs triggering `workflow_dispatch`.
2. Restore the `workflow_run` trigger in `.github/workflows/telegram-alerts.yml` and the `schedule` triggers in `.github/workflows/epic-free-games.yml` and `.github/workflows/digests.yml` (via `git revert <phase-2-commit-sha>`).
