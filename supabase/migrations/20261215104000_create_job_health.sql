-- Track workflow/job health for owner-only Telegram failure warnings.
-- RLS is enabled with no policies so anon and authenticated users have zero access;
-- only service-role callers (GitHub Actions / Edge Functions) can read or write.

create table if not exists public.job_health (
  job_name text primary key,
  last_success_at timestamptz not null default timezone('utc', now()),
  failing_since timestamptz,
  last_warned_at timestamptz,
  updated_at timestamptz not null default timezone('utc', now())
);

alter table public.job_health enable row level security;

-- Seed initial rows with last_success_at = now() so deployment triggers no false warning.
insert into public.job_health (job_name, last_success_at, updated_at)
values
  ('snapshot-update', timezone('utc', now()), timezone('utc', now())),
  ('telegram-alerts', timezone('utc', now()), timezone('utc', now()))
on conflict (job_name) do nothing;
