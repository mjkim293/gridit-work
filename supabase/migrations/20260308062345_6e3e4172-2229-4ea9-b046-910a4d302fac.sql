-- Allow group admins to update time slots (for required_members changes)
CREATE POLICY "Group admin can update time slots"
ON public.time_slots FOR UPDATE
TO authenticated
USING (EXISTS (
  SELECT 1 FROM projects p
  JOIN group_members gm ON gm.group_id = p.group_id
  WHERE p.id = time_slots.project_id
  AND gm.user_id = auth.uid()
  AND gm.role = 'admin'
));