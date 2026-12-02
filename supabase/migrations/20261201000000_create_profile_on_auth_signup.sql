create or replace function public.handle_new_user_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  requested_name text := btrim(coalesce(new.raw_user_meta_data ->> 'full_name', ''));
  safe_name text;
begin
  if requested_name ~ '^[A-Za-z0-9_ ]{3,20}$' then
    safe_name := requested_name;
  else
    safe_name := 'Hunter';
  end if;

  insert into public.profiles (id, display_name, avatar_id)
  values (new.id, safe_name, 'dealhunter')
  on conflict (id) do nothing;

  return new;
end;
$$;

revoke all on function public.handle_new_user_profile() from public, anon, authenticated;

drop trigger if exists on_auth_user_created_profile on auth.users;
create trigger on_auth_user_created_profile
  after insert on auth.users
  for each row execute function public.handle_new_user_profile();
