
-- Allow group admins to delete projects
CREATE POLICY "Group admin can delete projects" ON public.projects
  FOR DELETE TO authenticated
  USING (is_group_admin(auth.uid(), group_id));

-- Cascade-delete related data when a project is deleted
-- time_slots already has FK with project_id, but we need CASCADE
-- First, drop existing FK constraints and re-add with CASCADE

-- time_slots -> projects
ALTER TABLE public.time_slots DROP CONSTRAINT IF EXISTS time_slots_project_id_fkey;
ALTER TABLE public.time_slots ADD CONSTRAINT time_slots_project_id_fkey
  FOREIGN KEY (project_id) REFERENCES public.projects(id) ON DELETE CASCADE;

-- project_members -> projects
ALTER TABLE public.project_members DROP CONSTRAINT IF EXISTS project_members_project_id_fkey;
ALTER TABLE public.project_members ADD CONSTRAINT project_members_project_id_fkey
  FOREIGN KEY (project_id) REFERENCES public.projects(id) ON DELETE CASCADE;

-- project_tags -> projects
ALTER TABLE public.project_tags DROP CONSTRAINT IF EXISTS project_tags_project_id_fkey;
ALTER TABLE public.project_tags ADD CONSTRAINT project_tags_project_id_fkey
  FOREIGN KEY (project_id) REFERENCES public.projects(id) ON DELETE CASCADE;

-- meeting_availability -> projects
ALTER TABLE public.meeting_availability DROP CONSTRAINT IF EXISTS meeting_availability_project_id_fkey;
ALTER TABLE public.meeting_availability ADD CONSTRAINT meeting_availability_project_id_fkey
  FOREIGN KEY (project_id) REFERENCES public.projects(id) ON DELETE CASCADE;

-- weekly_availability -> projects
ALTER TABLE public.weekly_availability DROP CONSTRAINT IF EXISTS weekly_availability_project_id_fkey;
ALTER TABLE public.weekly_availability ADD CONSTRAINT weekly_availability_project_id_fkey
  FOREIGN KEY (project_id) REFERENCES public.projects(id) ON DELETE CASCADE;

-- blocked_dates -> projects
ALTER TABLE public.blocked_dates DROP CONSTRAINT IF EXISTS blocked_dates_project_id_fkey;
ALTER TABLE public.blocked_dates ADD CONSTRAINT blocked_dates_project_id_fkey
  FOREIGN KEY (project_id) REFERENCES public.projects(id) ON DELETE CASCADE;

-- availability -> time_slots (cascade so deleting time_slots cascades to availability)
ALTER TABLE public.availability DROP CONSTRAINT IF EXISTS availability_time_slot_id_fkey;
ALTER TABLE public.availability ADD CONSTRAINT availability_time_slot_id_fkey
  FOREIGN KEY (time_slot_id) REFERENCES public.time_slots(id) ON DELETE CASCADE;

-- assignments -> time_slots
ALTER TABLE public.assignments DROP CONSTRAINT IF EXISTS assignments_time_slot_id_fkey;
ALTER TABLE public.assignments ADD CONSTRAINT assignments_time_slot_id_fkey
  FOREIGN KEY (time_slot_id) REFERENCES public.time_slots(id) ON DELETE CASCADE;
