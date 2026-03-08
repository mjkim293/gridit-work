
-- Function to check if user is a project admin (creator or group admin)
CREATE OR REPLACE FUNCTION public.is_project_admin(_user_id uuid, _project_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.projects p
    WHERE p.id = _project_id
      AND (
        p.created_by = _user_id
        OR EXISTS (
          SELECT 1 FROM public.group_members gm
          WHERE gm.group_id = p.group_id
            AND gm.user_id = _user_id
            AND gm.role = 'admin'
        )
      )
  )
$$;

-- Allow any group member to create projects (not just admins)
DROP POLICY IF EXISTS "Group admin can create projects" ON public.projects;
CREATE POLICY "Group member can create projects" ON public.projects
FOR INSERT TO authenticated
WITH CHECK (
  auth.uid() = created_by
  AND is_group_member(auth.uid(), group_id)
);

-- Update projects UPDATE policy to include project creator
DROP POLICY IF EXISTS "Group admin can update projects" ON public.projects;
CREATE POLICY "Project admin can update projects" ON public.projects
FOR UPDATE TO authenticated
USING (is_project_admin(auth.uid(), id));

-- Update time_slots policies to use is_project_admin
DROP POLICY IF EXISTS "Group admin can manage time slots" ON public.time_slots;
CREATE POLICY "Project admin can manage time slots" ON public.time_slots
FOR INSERT TO authenticated
WITH CHECK (is_project_admin(auth.uid(), project_id));

DROP POLICY IF EXISTS "Group admin can update time slots" ON public.time_slots;
CREATE POLICY "Project admin can update time slots" ON public.time_slots
FOR UPDATE TO authenticated
USING (is_project_admin(auth.uid(), project_id));

DROP POLICY IF EXISTS "Group admin can delete time slots" ON public.time_slots;
CREATE POLICY "Project admin can delete time slots" ON public.time_slots
FOR DELETE TO authenticated
USING (is_project_admin(auth.uid(), project_id));

-- Update assignments policies to use is_project_admin
DROP POLICY IF EXISTS "Group admin can manage assignments" ON public.assignments;
CREATE POLICY "Project admin can manage assignments" ON public.assignments
FOR INSERT TO authenticated
WITH CHECK (
  EXISTS (
    SELECT 1 FROM time_slots ts
    WHERE ts.id = assignments.time_slot_id
      AND is_project_admin(auth.uid(), ts.project_id)
  )
);

DROP POLICY IF EXISTS "Group admin can update assignments" ON public.assignments;
CREATE POLICY "Project admin can update assignments" ON public.assignments
FOR UPDATE TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM time_slots ts
    WHERE ts.id = assignments.time_slot_id
      AND is_project_admin(auth.uid(), ts.project_id)
  )
);

DROP POLICY IF EXISTS "Group admin can delete assignments" ON public.assignments;
CREATE POLICY "Project admin can delete assignments" ON public.assignments
FOR DELETE TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM time_slots ts
    WHERE ts.id = assignments.time_slot_id
      AND is_project_admin(auth.uid(), ts.project_id)
  )
);
