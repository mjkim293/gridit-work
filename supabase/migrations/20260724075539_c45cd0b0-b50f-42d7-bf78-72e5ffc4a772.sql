
DROP POLICY IF EXISTS "Members can view project no-availability" ON public.project_no_availability;
DROP POLICY IF EXISTS "Users insert own no-availability" ON public.project_no_availability;
DROP POLICY IF EXISTS "Users delete own no-availability" ON public.project_no_availability;

CREATE POLICY "Members can view project no-availability"
  ON public.project_no_availability FOR SELECT
  TO authenticated
  USING (public.can_access_project(auth.uid(), project_id));

CREATE POLICY "Users insert own no-availability"
  ON public.project_no_availability FOR INSERT
  TO authenticated
  WITH CHECK (user_id = auth.uid() AND public.can_access_project(auth.uid(), project_id));

CREATE POLICY "Users delete own no-availability"
  ON public.project_no_availability FOR DELETE
  TO authenticated
  USING (user_id = auth.uid());
