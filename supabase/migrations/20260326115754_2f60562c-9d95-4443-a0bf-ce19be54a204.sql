
CREATE POLICY "Members can update own display name"
ON public.group_members
FOR UPDATE
TO authenticated
USING (user_id = auth.uid())
WITH CHECK (user_id = auth.uid());
