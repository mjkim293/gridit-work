ALTER TABLE public.projects ADD COLUMN IF NOT EXISTS color_label text;

CREATE TABLE IF NOT EXISTS public.user_favorite_projects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  project_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, project_id)
);

ALTER TABLE public.user_favorite_projects ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users view own favorites"
  ON public.user_favorite_projects FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users insert own favorites"
  ON public.user_favorite_projects FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id AND can_access_project(auth.uid(), project_id));

CREATE POLICY "Users delete own favorites"
  ON public.user_favorite_projects FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_user_favorite_projects_user ON public.user_favorite_projects(user_id);