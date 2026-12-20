-- Centralized error_log table with 14-day retention prune (service_role only).
-- Reversible:
--   select cron.unschedule('prune-wishradar-error-log') where exists (select 1 from cron.job where jobname = 'prune-wishradar-error-log');
--   drop function if exists public.prune_error_log();
--   drop table if exists public.error_log;

create table if not exists public.error_log (
  id uuid primary key default gen_random_uuid(),
  job text not null,
  message text not null,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists error_log_created_at_idx
  on public.error_log (created_at desc);

alter table public.error_log enable row level security;

create or replace function public.prune_error_log()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  deleted_count integer := 0;
begin
  delete from public.error_log
  where created_at < timezone('utc', now()) - interval '14 days';
  get diagnostics deleted_count = row_count;
  return deleted_count;
end;
$$;

revoke all on function public.prune_error_log()
  from public, anon, authenticated;
grant execute on function public.prune_error_log()
  to service_role;

do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'cron') then
    perform cron.schedule(
      'prune-wishradar-error-log',
      '0 3 * * *',
      $cron$select public.prune_error_log();$cron$
    );
  end if;
exception
  when others then
    null;
end
$$;
