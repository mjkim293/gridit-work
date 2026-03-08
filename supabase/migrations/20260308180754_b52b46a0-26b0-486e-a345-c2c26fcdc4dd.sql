
CREATE TABLE public.assignment_presets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  name text NOT NULL DEFAULT '기본 프리셋',
  priorities jsonb NOT NULL DEFAULT '["fairness","scarcity","preference"]'::jsonb,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  UNIQUE(user_id, name)
);

ALTER TABLE public.assignment_presets ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own presets" ON public.assignment_presets
  FOR SELECT TO authenticated USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own presets" ON public.assignment_presets
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own presets" ON public.assignment_presets
  FOR UPDATE TO authenticated USING (auth.uid() = user_id);

CREATE POLICY "Users can delete own presets" ON public.assignment_presets
  FOR DELETE TO authenticated USING (auth.uid() = user_id);
