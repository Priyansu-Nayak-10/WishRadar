create or replace function public.consume_telegram_link_code(
  p_code text,
  p_chat_id text,
  p_username text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  matched_user_id uuid;
  consumed_at timestamptz := timezone('utc', now());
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

  insert into public.telegram_connections (user_id, chat_id, username, connected_at, active, inactive_reason)
  values (matched_user_id, p_chat_id, p_username, consumed_at, true, null)
  on conflict (user_id) do update
    set chat_id = excluded.chat_id,
        username = excluded.username,
        connected_at = excluded.connected_at,
        active = true,
        inactive_reason = null;

  return matched_user_id;
end;
$$;

revoke all on function public.consume_telegram_link_code(text, text, text)
  from public, anon, authenticated;
grant execute on function public.consume_telegram_link_code(text, text, text)
  to service_role;
