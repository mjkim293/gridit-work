ALTER TABLE public.projects ADD COLUMN show_non_respondents boolean NOT NULL DEFAULT true;
ALTER TABLE public.projects ADD COLUMN non_respondent_admin_only boolean NOT NULL DEFAULT false;