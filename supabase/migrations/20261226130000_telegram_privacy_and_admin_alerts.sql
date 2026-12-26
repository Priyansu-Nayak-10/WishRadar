-- Privacy & admin alert defaults:
-- 1. Stop storing personal Telegram handles in telegram_connections (and wipe existing handles).
-- 2. Default admin user-facing alerts to OFF once for existing admins, while preserving future manual choices.

update public.telegram_connections
set username = null
where username is not null;

-- One-time disable of user-facing alerts for existing admins (later manual changes survive reconnects/deploys)
insert into public.notification_settings (user_id, enabled, digest_mode)
select a.user_id, false, 'off'
from public.admin_users a
on conflict (user_id) do update
  set enabled = false,
      digest_mode = 'off';

drop function if exists public.consume_telegram_link_code(text, text, text, text);
create or replace function public.consume_telegram_link_code(
  p_code text,
  p_chat_id text,
  p_username text,
  p_telegram_bot text default 'main'
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  matched_user_id uuid;
  consumed_at timestamptz := timezone('utc', now());
  v_bot text := case when p_telegram_bot = 'dev' then 'dev' else 'main' end;
  is_admin_account boolean := false;
begin
  if p_code !~ '^[A-F0-9]{32}$' or p_chat_id !~ '^-?[0-9]{1,20}$' then
    return null;
  end if;

  update public.telegram_link_codes
  set used_at = consumed_at
  where code = p_code
    and used_at is null
    and expires_at > consumed_at
  returning user_id into matched_user_id;

  if matched_user_id is null then
    return null;
  end if;

  insert into public.telegram_connections (user_id, chat_id, username, connected_at, active, inactive_reason, telegram_bot)
  values (matched_user_id, p_chat_id, null, consumed_at, true, null, v_bot)
  on conflict (user_id) do update
    set chat_id = excluded.chat_id,
        username = null,
        connected_at = excluded.connected_at,
        active = true,
        inactive_reason = null,
        telegram_bot = excluded.telegram_bot;

  select exists(
    select 1 from public.admin_users a where a.user_id = matched_user_id
  ) into is_admin_account;

  -- Seed notification_settings only if absent so manual choices always survive reconnects
  insert into public.notification_settings (user_id, enabled)
  values (matched_user_id, not is_admin_account)
  on conflict (user_id) do nothing;

  return matched_user_id;
end;
$$;

revoke all on function public.consume_telegram_link_code(text, text, text, text)
  from public, anon, authenticated;
grant execute on function public.consume_telegram_link_code(text, text, text, text)
  to service_role;
