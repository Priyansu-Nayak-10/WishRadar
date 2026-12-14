-- Persist first-alert suppression for already-live giveaways without start_at
-- so subsequent alert runs never send a retroactive FREE NOW alert.

alter table public.free_game_windows
  add column if not exists skip_first_alert boolean not null default false;

-- Backfill existing rows that lack start_at (e.g. GamerPower giveaways live before deployment)
update public.free_game_windows
set skip_first_alert = true
where start_at is null;
