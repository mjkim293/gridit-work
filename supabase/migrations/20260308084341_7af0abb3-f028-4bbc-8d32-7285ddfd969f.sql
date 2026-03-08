
CREATE TABLE public.group_events (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  group_id UUID NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
  created_by UUID NOT NULL,
  title TEXT NOT NULL,
  date DATE NOT NULL,
  start_time TIME WITHOUT TIME ZONE NOT NULL,
  end_time TIME WITHOUT TIME ZONE NOT NULL,
  location TEXT,
  memo TEXT,
  recurrence TEXT DEFAULT 'none',
  recurrence_end_date DATE,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.group_events ENABLE ROW LEVEL SECURITY;

-- All group members can view events
CREATE POLICY "Group members can view events"
  ON public.group_events FOR SELECT
  TO authenticated
  USING (is_group_member(auth.uid(), group_id));

-- All group members can insert events
CREATE POLICY "Group members can insert events"
  ON public.group_events FOR INSERT
  TO authenticated
  WITH CHECK (is_group_member(auth.uid(), group_id) AND auth.uid() = created_by);

-- Creator can update their own events
CREATE POLICY "Creator can update own events"
  ON public.group_events FOR UPDATE
  TO authenticated
  USING (auth.uid() = created_by);

-- Creator or group admin can delete events
CREATE POLICY "Creator or admin can delete events"
  ON public.group_events FOR DELETE
  TO authenticated
  USING (auth.uid() = created_by OR is_group_admin(auth.uid(), group_id));
