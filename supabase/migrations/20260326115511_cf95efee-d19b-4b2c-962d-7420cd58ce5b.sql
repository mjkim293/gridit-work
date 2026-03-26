
CREATE POLICY "Users can delete own non-pending requests"
ON public.group_join_requests
FOR DELETE
TO authenticated
USING (auth.uid() = user_id AND status != 'pending');
