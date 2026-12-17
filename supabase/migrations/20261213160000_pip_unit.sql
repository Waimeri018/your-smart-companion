alter table public.bot_settings
  add column if not exists pip_size numeric not null default 0
  check (pip_size >= 0 and pip_size <= 100000);
