
CREATE TABLE public.project_no_availability (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(project_id, user_id)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.project_no_availability TO authenticated;
GRANT ALL ON public.project_no_availability TO service_role;

ALTER TABLE public.project_no_availability ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Members can view project no-availability"
  ON public.project_no_availability FOR SELECT
  TO authenticated
  USING (public.can_access_project(project_id, auth.uid()));

CREATE POLICY "Users insert own no-availability"
  ON public.project_no_availability FOR INSERT
  TO authenticated
  WITH CHECK (user_id = auth.uid() AND public.can_access_project(project_id, auth.uid()));

CREATE POLICY "Users delete own no-availability"
  ON public.project_no_availability FOR DELETE
  TO authenticated
  USING (user_id = auth.uid());
