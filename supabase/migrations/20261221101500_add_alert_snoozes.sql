-- Per-user, per-game alert snoozes (service_role only).
-- Reversible:
--   drop table if exists public.alert_snoozes;

create table if not exists public.alert_snoozes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  game_key text not null,
  snoozed_until timestamptz not null,
  created_at timestamptz not null default timezone('utc', now()),
  unique (user_id, game_key)
);

create index if not exists alert_snoozes_user_until_idx
  on public.alert_snoozes (user_id, snoozed_until);

alter table public.alert_snoozes enable row level security;
