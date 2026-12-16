create table if not exists public.bot_settings (
  account_id uuid primary key references public.trading_accounts(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  mode text not null default 'off' check (mode in ('off', 'signals_only', 'trade')),
  symbol text not null default 'EURUSD' check (symbol ~ '^[A-Za-z0-9._#-]{1,20}$'),
  lot_size numeric not null default 0.01 check (lot_size >= 0.01 and lot_size <= 100),
  entry_move_pips numeric not null default 3 check (entry_move_pips > 0),
  entry_window_seconds int not null default 10 check (entry_window_seconds between 1 and 600),
  max_spread_pips numeric not null default 1.5 check (max_spread_pips > 0),
  cooldown_seconds int not null default 30 check (cooldown_seconds between 0 and 86400),
  max_open_trades int not null default 1 check (max_open_trades between 1 and 20),
  sl_pips numeric not null default 10 check (sl_pips > 0),
  trail_start_pips numeric not null default 5 check (trail_start_pips >= 0),
  trail_distance_pips numeric not null default 5 check (trail_distance_pips > 0),
  trail_step_pips numeric not null default 1 check (trail_step_pips > 0),
  opposite_stop_enabled boolean not null default false,
  opposite_stop_pips numeric not null default 3 check (opposite_stop_pips > 0),
  daily_loss_limit numeric not null default 0 check (daily_loss_limit >= 0),
  updated_at timestamptz not null default now()
);

alter table public.bot_settings enable row level security;

drop policy if exists "Users read own bot settings" on public.bot_settings;
create policy "Users read own bot settings" on public.bot_settings
  for select using (auth.uid() = user_id);

drop policy if exists "Users add own bot settings" on public.bot_settings;
create policy "Users add own bot settings" on public.bot_settings
  for insert with check (
    auth.uid() = user_id
    and exists (
      select 1 from public.trading_accounts a
      where a.id = account_id and a.user_id = auth.uid()
    )
  );

drop policy if exists "Users edit own bot settings" on public.bot_settings;
create policy "Users edit own bot settings" on public.bot_settings
  for update using (auth.uid() = user_id);
