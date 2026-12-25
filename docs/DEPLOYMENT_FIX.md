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

## Phase 2 (Applied)

### What Changed
- **`.github/workflows/telegram-alerts.yml`**: Removed the `workflow_run` trigger and the job's `if:` condition checking `workflow_run`; kept `workflow_dispatch` and the Phase 1 in-job snapshot fetches.
- **`.github/workflows/epic-free-games.yml`**: Removed the `schedule` (`*/30 * * * *`) trigger; kept `workflow_dispatch`.
- **`.github/workflows/digests.yml`**: Removed the `schedule` (`0 * * * *`) trigger; kept `workflow_dispatch`.
- **`.github/workflows/news-snapshot.yml`**: Left untouched (`0 */6 * * *` + `workflow_dispatch`).

---

## Rollback Steps

### Rollback Phase 1 (if needed)
1. If Phase 1 was merged to `main`, revert the commit:
   ```bash
   git revert <phase-1-commit-sha>
   git push origin main
   ```

### Rollback Phase 2
1. Before merging `fix/phase2-triggers` to `main`:
   ```bash
   git checkout main
   git branch -D fix/phase2-triggers
   ```
2. After merging `fix/phase2-triggers` to `main`:
   - Disable or pause the Supabase Cron jobs triggering `workflow_dispatch` (`wr-alerts`, `wr-data`, `wr-digests`) if reverting to GitHub-native schedules.
   - Revert the Phase 2 merge/commit to restore `workflow_run` in `.github/workflows/telegram-alerts.yml` and `schedule` in `.github/workflows/epic-free-games.yml` and `.github/workflows/digests.yml`:
     ```bash
     git revert <phase-2-commit-sha>
     git push origin main
     ```
