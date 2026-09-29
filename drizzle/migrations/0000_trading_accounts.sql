CREATE TABLE public.trading_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  name text NOT NULL,
  connection_code text NOT NULL UNIQUE DEFAULT upper(substr(replace(gen_random_uuid()::text,'-',''),1,16)),
  enabled boolean NOT NULL DEFAULT false,
  settings jsonb NOT NULL DEFAULT '{"lot_mode":"fixed","fixed_lot":0.01,"risk_percent":1,"max_lot":10,"max_daily_loss":100,"max_drawdown_pct":10,"max_spread":25,"enable_buy":true,"enable_sell":true,"use_session_filter":false,"session_start":"08:00","session_end":"20:00","close_all_on_stop":false}'::jsonb,
  account_number text,
  broker text,
  server text,
  currency text,
  symbol text,
  balance numeric,
  equity numeric,
  margin_level numeric,
  floating_pl numeric,
  daily_pl numeric,
  open_positions integer,
  drawdown_pct numeric,
  ea_status text,
  last_message text,
  last_seen timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.trading_accounts TO authenticated;
GRANT ALL ON public.trading_accounts TO service_role;
ALTER TABLE public.trading_accounts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own select" ON public.trading_accounts FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "own insert" ON public.trading_accounts FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "own update" ON public.trading_accounts FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "own delete" ON public.trading_accounts FOR DELETE TO authenticated USING (auth.uid() = user_id);
ALTER PUBLICATION supabase_realtime ADD TABLE public.trading_accounts;