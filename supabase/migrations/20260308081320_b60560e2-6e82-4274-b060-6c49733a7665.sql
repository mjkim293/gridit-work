
-- Add tag column to time_slots
ALTER TABLE public.time_slots ADD COLUMN IF NOT EXISTS tag text DEFAULT null;

-- Create project_tags table for pre-registered tags
CREATE TABLE public.project_tags (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(project_id, name)
);

ALTER TABLE public.project_tags ENABLE ROW LEVEL SECURITY;

-- Anyone authenticated can view project tags
CREATE POLICY "Authenticated can view project tags" ON public.project_tags
FOR SELECT TO authenticated USING (true);

-- Project admin can manage tags
CREATE POLICY "Project admin can insert tags" ON public.project_tags
FOR INSERT TO authenticated
WITH CHECK (is_project_admin(auth.uid(), project_id));

CREATE POLICY "Project admin can delete tags" ON public.project_tags
FOR DELETE TO authenticated
USING (is_project_admin(auth.uid(), project_id));
