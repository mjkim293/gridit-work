
-- Add created_by to time_slots for tracking who created the slot
ALTER TABLE public.time_slots ADD COLUMN IF NOT EXISTS created_by uuid;

-- Add self_registered flag to assignments
ALTER TABLE public.assignments ADD COLUMN IF NOT EXISTS self_registered boolean NOT NULL DEFAULT false;

-- Allow project members to insert time_slots (for self-registration)
CREATE POLICY "Project member can self-register time slots"
ON public.time_slots
FOR INSERT
TO authenticated
WITH CHECK (
  created_by = auth.uid()
  AND EXISTS (
    SELECT 1 FROM public.project_members pm
    WHERE pm.project_id = time_slots.project_id AND pm.user_id = auth.uid()
  )
);

-- Allow project members to self-assign
CREATE POLICY "Members can self-assign"
ON public.assignments
FOR INSERT
TO authenticated
WITH CHECK (
  user_id = auth.uid()
  AND self_registered = true
);

-- Allow users to delete their own self-registered assignments
CREATE POLICY "Users can delete own self-registered assignments"
ON public.assignments
FOR DELETE
TO authenticated
USING (
  user_id = auth.uid() AND self_registered = true
);

-- Allow users to update their own self-registered assignments
CREATE POLICY "Users can update own self-registered assignments"
ON public.assignments
FOR UPDATE
TO authenticated
USING (
  user_id = auth.uid() AND self_registered = true
);

-- Allow project members to delete their own self-registered time slots
CREATE POLICY "Members can delete own self-registered time slots"
ON public.time_slots
FOR DELETE
TO authenticated
USING (
  created_by = auth.uid()
);

-- Allow project members to update their own self-registered time slots
CREATE POLICY "Members can update own self-registered time slots"
ON public.time_slots
FOR UPDATE
TO authenticated
USING (
  created_by = auth.uid()
);
