
ALTER TABLE public.projects ADD COLUMN IF NOT EXISTS allow_late_response boolean NOT NULL DEFAULT true;
ALTER TABLE public.projects ALTER COLUMN use_preference SET DEFAULT false;
