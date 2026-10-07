CREATE TABLE public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  account_id uuid,
  account_name text,
  category text NOT NULL,
  action text NOT NULL,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  source text NOT NULL DEFAULT 'panel',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX audit_logs_user_created_idx ON public.audit_logs (user_id, created_at DESC);
GRANT SELECT ON public.audit_logs TO authenticated;
GRANT ALL ON public.audit_logs TO service_role;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own read" ON public.audit_logs FOR SELECT TO authenticated USING (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION public.log_trading_account_change()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  src text := CASE WHEN auth.uid() IS NULL THEN 'robot' ELSE 'panel' END;
  k text;
  diff jsonb := '{}'::jsonb;
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO audit_logs(user_id, account_id, account_name, category, action, source)
    VALUES (NEW.user_id, NEW.id, NEW.name, 'connection', 'Account added', src);
    RETURN NEW;
  ELSIF TG_OP = 'DELETE' THEN
    INSERT INTO audit_logs(user_id, account_id, account_name, category, action, source)
    VALUES (OLD.user_id, OLD.id, OLD.name, 'connection', 'Account removed', src);
    RETURN OLD;
  END IF;

  IF NEW.account_number IS DISTINCT FROM OLD.account_number
     OR NEW.server IS DISTINCT FROM OLD.server
     OR NEW.broker IS DISTINCT FROM OLD.broker THEN
    INSERT INTO audit_logs(user_id, account_id, account_name, category, action, details, source)
    VALUES (NEW.user_id, NEW.id, NEW.name, 'connection',
      CASE WHEN OLD.account_number IS NULL THEN 'MT5 account linked' ELSE 'MT5 connection details changed' END,
      jsonb_build_object('account_number', NEW.account_number, 'server', NEW.server, 'broker', NEW.broker,
        'previous_account_number', OLD.account_number, 'previous_server', OLD.server), src);
  END IF;
  IF OLD.last_seen IS NOT NULL AND NEW.last_seen IS NOT NULL AND NEW.last_seen - OLD.last_seen > interval '2 minutes' THEN
    INSERT INTO audit_logs(user_id, account_id, account_name, category, action, details, source)
    VALUES (NEW.user_id, NEW.id, NEW.name, 'connection', 'Robot reconnected',
      jsonb_build_object('offline_since', OLD.last_seen), src);
  END IF;
  IF NEW.ea_status IS DISTINCT FROM OLD.ea_status THEN
    INSERT INTO audit_logs(user_id, account_id, account_name, category, action, details, source)
    VALUES (NEW.user_id, NEW.id, NEW.name, 'status', 'Robot status changed',
      jsonb_build_object('from', OLD.ea_status, 'to', NEW.ea_status, 'message', NEW.last_message), src);
  END IF;
  IF NEW.enabled IS DISTINCT FROM OLD.enabled THEN
    INSERT INTO audit_logs(user_id, account_id, account_name, category, action, source)
    VALUES (NEW.user_id, NEW.id, NEW.name, 'settings', CASE WHEN NEW.enabled THEN 'Robot turned on' ELSE 'Robot turned off' END, src);
  END IF;
  IF NEW.settings IS DISTINCT FROM OLD.settings THEN
    FOR k IN SELECT jsonb_object_keys(NEW.settings || OLD.settings) LOOP
      IF (NEW.settings -> k) IS DISTINCT FROM (OLD.settings -> k) THEN
        diff := diff || jsonb_build_object(k, jsonb_build_object('from', OLD.settings -> k, 'to', NEW.settings -> k));
      END IF;
    END LOOP;
    INSERT INTO audit_logs(user_id, account_id, account_name, category, action, details, source)
    VALUES (NEW.user_id, NEW.id, NEW.name, 'settings', 'Settings changed', diff, src);
  END IF;
  IF NEW.name IS DISTINCT FROM OLD.name THEN
    INSERT INTO audit_logs(user_id, account_id, account_name, category, action, details, source)
    VALUES (NEW.user_id, NEW.id, NEW.name, 'settings', 'Account renamed', jsonb_build_object('from', OLD.name, 'to', NEW.name), src);
  END IF;
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.log_trading_account_change() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trading_accounts_audit
AFTER INSERT OR UPDATE OR DELETE ON public.trading_accounts
FOR EACH ROW EXECUTE FUNCTION public.log_trading_account_change();

ALTER PUBLICATION supabase_realtime ADD TABLE public.audit_logs;