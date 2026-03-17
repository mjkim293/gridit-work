
-- Create pending join requests table
CREATE TABLE public.group_join_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id uuid NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  display_name text,
  status text NOT NULL DEFAULT 'pending',
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  reviewed_by uuid,
  reviewed_at timestamp with time zone,
  UNIQUE(group_id, user_id)
);

ALTER TABLE public.group_join_requests ENABLE ROW LEVEL SECURITY;

-- Authenticated users can create their own requests
CREATE POLICY "Users can request to join"
ON public.group_join_requests FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = user_id AND status = 'pending');

-- Users can view their own requests
CREATE POLICY "Users can view own requests"
ON public.group_join_requests FOR SELECT
TO authenticated
USING (auth.uid() = user_id);

-- Group admins can view requests for their groups
CREATE POLICY "Admins can view group requests"
ON public.group_join_requests FOR SELECT
TO authenticated
USING (is_group_admin(auth.uid(), group_id));

-- Group admins can update (approve/reject) requests
CREATE POLICY "Admins can update requests"
ON public.group_join_requests FOR UPDATE
TO authenticated
USING (is_group_admin(auth.uid(), group_id));

-- Group admins can delete requests
CREATE POLICY "Admins can delete requests"
ON public.group_join_requests FOR DELETE
TO authenticated
USING (is_group_admin(auth.uid(), group_id));

-- Users can cancel their own pending requests
CREATE POLICY "Users can cancel own pending requests"
ON public.group_join_requests FOR DELETE
TO authenticated
USING (auth.uid() = user_id AND status = 'pending');
