-- Allow group admins to update member roles
CREATE POLICY "Admin can update member roles"
ON public.group_members FOR UPDATE
TO authenticated
USING (is_group_admin(auth.uid(), group_id))
WITH CHECK (is_group_admin(auth.uid(), group_id));