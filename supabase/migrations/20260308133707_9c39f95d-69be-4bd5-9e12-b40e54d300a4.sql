
-- Add meeting mode columns to projects
ALTER TABLE public.projects ADD COLUMN meeting_mode text NOT NULL DEFAULT 'vote';
ALTER TABLE public.projects ADD COLUMN meeting_date_start date;
ALTER TABLE public.projects ADD COLUMN meeting_date_end date;

-- Create meeting_availability table for free-input mode
CREATE TABLE public.meeting_availability (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  date date NOT NULL,
  start_time time NOT NULL,
  end_time time NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(project_id, user_id, date, start_time)
);

ALTER TABLE public.meeting_availability ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Members can view meeting availability"
  ON public.meeting_availability FOR SELECT
  USING (true);

CREATE POLICY "Users can insert own availability"
  ON public.meeting_availability FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own availability"
  ON public.meeting_availability FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Users can delete own availability"
  ON public.meeting_availability FOR DELETE
  USING (auth.uid() = user_id);
