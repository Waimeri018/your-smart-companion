ALTER TABLE public.activity_log DROP CONSTRAINT IF EXISTS activity_log_user_id_fkey;

GRANT SELECT, INSERT, DELETE ON public.activity_log TO authenticated;
GRANT ALL ON public.activity_log TO service_role;

ALTER POLICY "Users read own activity" ON public.activity_log
  TO authenticated
  USING ((select auth.uid()) = user_id);

ALTER POLICY "Users add own activity" ON public.activity_log
  TO authenticated
  WITH CHECK ((select auth.uid()) = user_id);

ALTER POLICY "Users clear own activity" ON public.activity_log
  TO authenticated
  USING ((select auth.uid()) = user_id);