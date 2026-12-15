-- Short single-use tokens for Telegram free-game alert action buttons
-- ("I claimed it" and "Not interested"), plus per-window dismissal tracking.
-- RLS is enabled with no client policies; only service_role (Edge Function / sender) has access.

create table if not exists public.telegram_alert_actions (
  token text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  game_key text not null,
  window_start timestamptz not null,
  action text not null check (action in ('claim', 'dismiss')),
  title text not null,
  platform text not null default '',
  image text,
  source text,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists telegram_alert_actions_expires_idx
  on public.telegram_alert_actions (expires_at);

create index if not exists telegram_alert_actions_user_window_idx
  on public.telegram_alert_actions (user_id, game_key, window_start);

alter table public.telegram_alert_actions enable row level security;

create table if not exists public.dismissed_free_alerts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  game_key text not null,
  window_start timestamptz not null,
  action text not null check (action in ('claim', 'dismiss')),
  created_at timestamptz not null default timezone('utc', now()),
  unique (user_id, game_key, window_start)
);

alter table public.dismissed_free_alerts enable row level security;

-- Atomically validates token, active chat ownership, expiry, and single-use,
-- and applies claim (Library upsert + Wishlist delete + dismissed record) or dismiss
-- in a single transaction so concurrent or repeated presses never leave partial state.
create or replace function public.consume_telegram_alert_action(
  p_token text,
  p_chat_id text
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

  -- Mark both tokens for this (user_id, game_key, window_start) as used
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

revoke all on function public.consume_telegram_alert_action(text, text)
  from public, anon, authenticated;
grant execute on function public.consume_telegram_alert_action(text, text)
  to service_role;
