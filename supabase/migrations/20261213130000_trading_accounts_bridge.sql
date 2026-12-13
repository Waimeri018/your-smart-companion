create table if not exists public.trading_accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  label text,
  broker text not null check (broker in ('valetax_global', 'fxpesa', 'other')),
  broker_name text not null,
  platform text not null default 'mt5' check (platform in ('mt5')),
  account_login text not null,
  server text not null,
  account_type text not null check (account_type in ('live', 'demo')),
  trading_enabled boolean not null default false,
  bridge_token_hash text not null,
  status text not null default 'pending' check (status in ('pending', 'connected', 'mismatch')),
  status_message text,
  last_seen_at timestamptz,
  balance numeric,
  equity numeric,
  currency text,
  created_at timestamptz not null default now(),
  unique (user_id, account_login, server)
);

alter table public.trading_accounts enable row level security;

drop policy if exists "Users read own accounts" on public.trading_accounts;
create policy "Users read own accounts" on public.trading_accounts
  for select using (auth.uid() = user_id);

drop policy if exists "Users add own accounts" on public.trading_accounts;
create policy "Users add own accounts" on public.trading_accounts
  for insert with check (auth.uid() = user_id);

drop policy if exists "Users edit own accounts" on public.trading_accounts;
create policy "Users edit own accounts" on public.trading_accounts
  for update using (auth.uid() = user_id);

drop policy if exists "Users remove own accounts" on public.trading_accounts;
create policy "Users remove own accounts" on public.trading_accounts
  for delete using (auth.uid() = user_id);

-- From the browser, only these columns can be edited. Status, balance and
-- last_seen_at can only be written by the bridge function.
revoke update on public.trading_accounts from authenticated;
grant update (label, trading_enabled, bridge_token_hash) on public.trading_accounts to authenticated;

create table if not exists public.bridge_commands (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  account_id uuid not null references public.trading_accounts(id) on delete cascade,
  symbol text not null check (symbol ~ '^[A-Za-z0-9._#-]{1,20}$'),
  side text not null check (side in ('buy', 'sell')),
  volume numeric not null check (volume > 0),
  sl_pips numeric not null default 0 check (sl_pips >= 0),
  tp_pips numeric not null default 0 check (tp_pips >= 0),
  status text not null default 'pending' check (status in ('pending', 'sent', 'filled', 'rejected')),
  ticket text,
  message text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists bridge_commands_queue_idx
  on public.bridge_commands (account_id, status, created_at);

alter table public.bridge_commands enable row level security;

drop policy if exists "Users read own commands" on public.bridge_commands;
create policy "Users read own commands" on public.bridge_commands
  for select using (auth.uid() = user_id);

drop policy if exists "Users queue own commands" on public.bridge_commands;
create policy "Users queue own commands" on public.bridge_commands
  for insert with check (
    auth.uid() = user_id
    and exists (
      select 1 from public.trading_accounts a
      where a.id = account_id and a.user_id = auth.uid()
    )
  );
