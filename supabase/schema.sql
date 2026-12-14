-- הדרך למיליון — Supabase schema
-- הרצה חד-פעמית: Supabase Dashboard → SQL Editor → New query → להדביק → Run

create table if not exists public.app_state (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  data       jsonb       not null,
  rev        bigint      not null default 1,
  updated_at timestamptz not null default now()
);

-- Row Level Security: each user can only see and change their own row
alter table public.app_state enable row level security;

drop policy if exists "app_state select own" on public.app_state;
drop policy if exists "app_state insert own" on public.app_state;
drop policy if exists "app_state update own" on public.app_state;
drop policy if exists "app_state delete own" on public.app_state;

create policy "app_state select own" on public.app_state
  for select to authenticated using (auth.uid() = user_id);
create policy "app_state insert own" on public.app_state
  for insert to authenticated with check (auth.uid() = user_id);
create policy "app_state update own" on public.app_state
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "app_state delete own" on public.app_state
  for delete to authenticated using (auth.uid() = user_id);

-- Live updates between devices (Realtime)
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'app_state'
  ) then
    alter publication supabase_realtime add table public.app_state;
  end if;
end $$;
