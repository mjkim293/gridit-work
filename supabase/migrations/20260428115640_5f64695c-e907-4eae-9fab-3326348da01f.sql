CREATE POLICY "Group admin can update member display name"
ON public.group_members
FOR UPDATE
TO authenticated
USING (is_group_admin(auth.uid(), group_id))
WITH CHECK (is_group_admin(auth.uid(), group_id));