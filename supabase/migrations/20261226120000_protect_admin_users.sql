-- Protect public.admin_users from accidental deletion or client writes:
-- 1. Match live DB FK using ON DELETE RESTRICT so auth.users deletion cannot cascade-delete an admin.
-- 2. Revoke write permissions from public/anon/authenticated; allow authenticated users to SELECT their own row only.

alter table public.admin_users
  drop constraint if exists admin_users_user_id_fkey;

alter table public.admin_users
  add constraint admin_users_user_id_fkey
  foreign key (user_id) references auth.users(id) on delete restrict;

alter table public.admin_users enable row level security;

revoke insert, update, delete on public.admin_users from public, anon, authenticated;
revoke select on public.admin_users from public, anon;
grant select on public.admin_users to authenticated;

drop policy if exists "Users can view their own admin row" on public.admin_users;
create policy "Users can view their own admin row"
  on public.admin_users
  for select
  to authenticated
  using ((select auth.uid()) = user_id);
