
CREATE POLICY "Admin can add group members"
ON public.group_members
FOR INSERT
TO authenticated
WITH CHECK (is_group_admin(auth.uid(), group_id));
