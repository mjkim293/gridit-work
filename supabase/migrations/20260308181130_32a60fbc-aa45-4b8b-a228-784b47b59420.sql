
ALTER TABLE public.projects
  ADD COLUMN anonymous_results boolean NOT NULL DEFAULT false,
  ADD COLUMN allow_visibility_change boolean NOT NULL DEFAULT true;
