-- Quiet hours & digest preferences on public.notification_settings
-- Reuses existing timezone column (default 'Asia/Kolkata').
-- Reversible:
--   alter table public.notification_settings
--     drop column if exists quiet_enabled,
--     drop column if exists quiet_start,
--     drop column if exists quiet_end,
--     drop column if exists digest_mode,
--     drop column if exists digest_hour,
--     drop column if exists digest_weekday,
--     drop column if exists digest_last_sent_at;

alter table public.notification_settings
  add column if not exists quiet_enabled boolean not null default false,
  add column if not exists quiet_start time,
  add column if not exists quiet_end time,
  add column if not exists digest_mode text not null default 'off',
  add column if not exists digest_hour smallint not null default 9,
  add column if not exists digest_weekday smallint not null default 1,
  add column if not exists digest_last_sent_at timestamptz;

alter table public.notification_settings
  drop constraint if exists notification_settings_digest_mode_check;
alter table public.notification_settings
  add constraint notification_settings_digest_mode_check
  check (digest_mode in ('off', 'daily', 'weekly'));

alter table public.notification_settings
  drop constraint if exists notification_settings_digest_hour_check;
alter table public.notification_settings
  add constraint notification_settings_digest_hour_check
  check (digest_hour between 0 and 23);

alter table public.notification_settings
  drop constraint if exists notification_settings_digest_weekday_check;
alter table public.notification_settings
  add constraint notification_settings_digest_weekday_check
  check (digest_weekday between 0 and 6);
