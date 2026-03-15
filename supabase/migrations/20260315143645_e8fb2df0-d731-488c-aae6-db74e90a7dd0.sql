CREATE POLICY "Users can update own project member display name"
ON public.project_members
FOR UPDATE
TO authenticated
USING (user_id = auth.uid())
WITH CHECK (user_id = auth.uid());