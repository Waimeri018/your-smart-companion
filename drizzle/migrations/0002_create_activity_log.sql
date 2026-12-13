create table if not exists public.activity_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  level text not null default 'info' check (level in ('info', 'success', 'warning', 'error')),
  message text not null,
  created_at timestamptz not null default now()
);

create index if not exists activity_log_user_created_idx
  on public.activity_log (user_id, created_at desc);

alter table public.activity_log enable row level security;

drop policy if exists "Users read own activity" on public.activity_log;
create policy "Users read own activity" on public.activity_log
  for select using (auth.uid() = user_id);

drop policy if exists "Users add own activity" on public.activity_log;
create policy "Users add own activity" on public.activity_log
  for insert with check (auth.uid() = user_id);

drop policy if exists "Users clear own activity" on public.activity_log;
create policy "Users clear own activity" on public.activity_log
  for delete using (auth.uid() = user_id);

do $$
begin
  alter publication supabase_realtime add table public.activity_log;
exception when duplicate_object then
  null;
end $$;
