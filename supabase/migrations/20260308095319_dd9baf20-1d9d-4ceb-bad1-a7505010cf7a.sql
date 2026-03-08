
ALTER TABLE public.blocked_dates
  ADD COLUMN start_time time without time zone DEFAULT NULL,
  ADD COLUMN end_time time without time zone DEFAULT NULL;
