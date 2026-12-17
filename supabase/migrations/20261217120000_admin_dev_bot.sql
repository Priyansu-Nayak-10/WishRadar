-- Admin users table for dev-bot routing
create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade
);

alter table public.admin_users enable row level security;

drop policy if exists "Users can view their own admin row" on public.admin_users;
create policy "Users can view their own admin row"
  on public.admin_users
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

-- Track which bot ('main' or 'dev') each Telegram connection is linked through
alter table public.telegram_connections
  add column if not exists telegram_bot text not null default 'main';

alter table public.telegram_connections
  drop constraint if exists telegram_connections_telegram_bot_check;
alter table public.telegram_connections
  add constraint telegram_connections_telegram_bot_check
  check (telegram_bot in ('main', 'dev'));

-- Allow the same chat_id to be linked once per bot instead of globally unique
alter table public.telegram_connections
  drop constraint if exists telegram_connections_chat_id_key;

alter table public.telegram_connections
  drop constraint if exists telegram_connections_chat_id_telegram_bot_key;
alter table public.telegram_connections
  add constraint telegram_connections_chat_id_telegram_bot_key
  unique (chat_id, telegram_bot);

-- Update link-code redemption RPC to record telegram_bot
drop function if exists public.consume_telegram_link_code(text, text, text);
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
  values (matched_user_id, p_chat_id, p_username, consumed_at, true, null, v_bot)
  on conflict (user_id) do update
    set chat_id = excluded.chat_id,
        username = excluded.username,
        connected_at = excluded.connected_at,
        active = true,
        inactive_reason = null,
        telegram_bot = excluded.telegram_bot;

  return matched_user_id;
end;
$$;

revoke all on function public.consume_telegram_link_code(text, text, text, text)
  from public, anon, authenticated;
grant execute on function public.consume_telegram_link_code(text, text, text, text)
  to service_role;

-- Update alert action RPC to filter active connection by receiving bot
drop function if exists public.consume_telegram_alert_action(text, text);
create or replace function public.consume_telegram_alert_action(
  p_token text,
  p_chat_id text,
  p_telegram_bot text default 'main'
)
returns table (
  status text,
  action text,
  title text
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  rec public.telegram_alert_actions%rowtype;
  now_utc timestamptz := timezone('utc', now());
  has_active_conn boolean := false;
  v_title_key text;
  v_norm_title text;
  v_bot text := case when p_telegram_bot = 'dev' then 'dev' else 'main' end;
begin
  if p_token is null or p_token !~ '^[A-Za-z0-9_-]{16,48}$' then
    return query select 'unknown'::text, null::text, null::text;
    return;
  end if;

  if p_chat_id is null or p_chat_id !~ '^-?[0-9]{1,20}$' then
    return query select 'wrong_chat'::text, null::text, null::text;
    return;
  end if;

  select *
  into rec
  from public.telegram_alert_actions
  where token = p_token
  for update;

  if not found then
    return query select 'unknown'::text, null::text, null::text;
    return;
  end if;

  select exists(
    select 1
    from public.telegram_connections tc
    where tc.user_id = rec.user_id
      and tc.chat_id = p_chat_id
      and tc.telegram_bot = v_bot
      and tc.active = true
  ) into has_active_conn;

  if not has_active_conn then
    return query select 'wrong_chat'::text, rec.action, rec.title;
    return;
  end if;

  if rec.expires_at <= now_utc then
    return query select 'expired'::text, rec.action, rec.title;
    return;
  end if;

  if rec.used_at is not null then
    return query select 'already_used'::text, rec.action, rec.title;
    return;
  end if;

  update public.telegram_alert_actions
  set used_at = now_utc
  where user_id = rec.user_id
    and game_key = rec.game_key
    and window_start = rec.window_start
    and used_at is null;

  if rec.action = 'claim' then
    v_title_key := lower(btrim(rec.title));
    v_norm_title := regexp_replace(lower(coalesce(rec.title, '')), '[^a-z0-9]+', '', 'g');

    insert into public.saved_games (
      user_id,
      list_type,
      title,
      platform,
      image,
      source
    )
    values (
      rec.user_id,
      'library',
      rec.title,
      nullif(rec.platform, ''),
      nullif(rec.image, ''),
      nullif(rec.source, '')
    )
    on conflict (user_id, list_type, title_key) do nothing;

    delete from public.saved_games
    where user_id = rec.user_id
      and list_type = 'wishlist'
      and (title_key = v_title_key or normalized_title = v_norm_title);

    insert into public.dismissed_free_alerts (
      user_id,
      game_key,
      window_start,
      action
    )
    values (
      rec.user_id,
      rec.game_key,
      rec.window_start,
      'claim'
    )
    on conflict (user_id, game_key, window_start) do update
      set action = 'claim';
  else
    insert into public.dismissed_free_alerts (
      user_id,
      game_key,
      window_start,
      action
    )
    values (
      rec.user_id,
      rec.game_key,
      rec.window_start,
      'dismiss'
    )
    on conflict (user_id, game_key, window_start) do nothing;
  end if;

  return query select 'ok'::text, rec.action, rec.title;
end;
$$;

revoke all on function public.consume_telegram_alert_action(text, text, text)
  from public, anon, authenticated;
grant execute on function public.consume_telegram_alert_action(text, text, text)
  to service_role;
