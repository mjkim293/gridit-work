
-- Table to track which members participate in each project
CREATE TABLE public.project_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  added_at timestamp with time zone NOT NULL DEFAULT now(),
  UNIQUE(project_id, user_id)
);

ALTER TABLE public.project_members ENABLE ROW LEVEL SECURITY;

-- Anyone authenticated can view project members
CREATE POLICY "Authenticated can view project members"
  ON public.project_members FOR SELECT
  TO authenticated
  USING (true);

-- Project admin can manage project members
CREATE POLICY "Project admin can insert project members"
  ON public.project_members FOR INSERT
  TO authenticated
  WITH CHECK (is_project_admin(auth.uid(), project_id));

CREATE POLICY "Project admin can delete project members"
  ON public.project_members FOR DELETE
  TO authenticated
  USING (is_project_admin(auth.uid(), project_id));
