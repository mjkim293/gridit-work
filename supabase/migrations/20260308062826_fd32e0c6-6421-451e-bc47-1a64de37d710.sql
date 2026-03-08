-- Allow members to leave a group (delete their own membership)
CREATE POLICY "Members can leave group"
ON public.group_members FOR DELETE
TO authenticated
USING (user_id = auth.uid());