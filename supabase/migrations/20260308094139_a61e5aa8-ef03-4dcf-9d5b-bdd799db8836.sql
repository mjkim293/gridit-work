
-- Weekly availability: each row = one time chunk for one day of week
CREATE TABLE public.weekly_availability (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID REFERENCES public.projects(id) ON DELETE CASCADE NOT NULL,
  user_id UUID NOT NULL,
  day_of_week INTEGER NOT NULL, -- 0=Mon, 1=Tue, ..., 6=Sun
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  memo TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Blocked dates: specific date ranges a member cannot work
CREATE TABLE public.blocked_dates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID REFERENCES public.projects(id) ON DELETE CASCADE NOT NULL,
  user_id UUID NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  memo TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Validation trigger for day_of_week
CREATE OR REPLACE FUNCTION public.validate_day_of_week()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $$
BEGIN
  IF NEW.day_of_week < 0 OR NEW.day_of_week > 6 THEN
    RAISE EXCEPTION 'day_of_week must be between 0 and 6';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER check_day_of_week
  BEFORE INSERT OR UPDATE ON public.weekly_availability
  FOR EACH ROW EXECUTE FUNCTION public.validate_day_of_week();

-- RLS for weekly_availability
ALTER TABLE public.weekly_availability ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Members can view project availability"
  ON public.weekly_availability FOR SELECT TO authenticated
  USING (true);

CREATE POLICY "Users can insert own availability"
  ON public.weekly_availability FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own availability"
  ON public.weekly_availability FOR UPDATE TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users can delete own availability"
  ON public.weekly_availability FOR DELETE TO authenticated
  USING (auth.uid() = user_id);

-- RLS for blocked_dates
ALTER TABLE public.blocked_dates ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Members can view blocked dates"
  ON public.blocked_dates FOR SELECT TO authenticated
  USING (true);

CREATE POLICY "Users can insert own blocked dates"
  ON public.blocked_dates FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own blocked dates"
  ON public.blocked_dates FOR UPDATE TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Users can delete own blocked dates"
  ON public.blocked_dates FOR DELETE TO authenticated
  USING (auth.uid() = user_id);
