-- Allow the "close_all" emergency mode
do $$
declare c record;
begin
  for c in
    select conname from pg_constraint
    where conrelid = 'public.bot_settings'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%mode%'
  loop
    execute format('alter table public.bot_settings drop constraint %I', c.conname);
  end loop;
end $$;

alter table public.bot_settings
  add constraint bot_settings_mode_check
  check (mode in ('off', 'signals_only', 'trade', 'close_all'));

-- Closed trades reported by the EA
create table if not exists public.bot_trades (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  account_id uuid not null references public.trading_accounts(id) on delete cascade,
  deal_ticket text not null,
  position_id text,
  symbol text not null,
  side text not null check (side in ('buy', 'sell')),
  volume numeric,
  open_price numeric,
  close_price numeric,
  open_time timestamptz,
  close_time timestamptz not null,
  profit numeric not null,
  kind text not null default 'other',
  close_reason text not null default 'other',
  created_at timestamptz not null default now(),
  unique (account_id, deal_ticket)
);

create index if not exists bot_trades_account_time_idx
  on public.bot_trades (account_id, close_time desc);

alter table public.bot_trades enable row level security;

drop policy if exists "Users read own trades" on public.bot_trades;
create policy "Users read own trades" on public.bot_trades
  for select using (auth.uid() = user_id);
