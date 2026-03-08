CREATE POLICY "Project admin can delete availability"
ON public.availability
FOR DELETE
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.time_slots ts
    WHERE ts.id = availability.time_slot_id
      AND is_project_admin(auth.uid(), ts.project_id)
  )
);