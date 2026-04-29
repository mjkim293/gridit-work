-- 1) Add swap mode setting to projects
ALTER TABLE public.projects
  ADD COLUMN IF NOT EXISTS swap_mode text NOT NULL DEFAULT 'admin_approval';
-- swap_mode values: 'admin_approval' (관리자 승인 필수, 기본) | 'auto' (지원자 수락 시 즉시 교체)

-- 2) Swap requests table
CREATE TABLE IF NOT EXISTS public.assignment_swap_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL,
  requester_id uuid NOT NULL,
  -- Original assignment being offered for swap
  original_assignment_id uuid NOT NULL,
  original_time_slot_id uuid NOT NULL,
  reason text,
  -- 'open' | 'accepted' | 'pending_admin' | 'completed' | 'cancelled' | 'rejected'
  status text NOT NULL DEFAULT 'open',
  accepted_by uuid,
  accepted_at timestamptz,
  approved_by uuid,
  approved_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_swap_requests_project ON public.assignment_swap_requests(project_id);
CREATE INDEX IF NOT EXISTS idx_swap_requests_status ON public.assignment_swap_requests(status);

ALTER TABLE public.assignment_swap_requests ENABLE ROW LEVEL SECURITY;

-- View: anyone in the project can see swap requests
CREATE POLICY "Project members can view swap requests"
ON public.assignment_swap_requests FOR SELECT
TO authenticated
USING (can_access_project(auth.uid(), project_id));

-- Insert: requester must own the original assignment, and be in project
CREATE POLICY "Members can create own swap requests"
ON public.assignment_swap_requests FOR INSERT
TO authenticated
WITH CHECK (
  auth.uid() = requester_id
  AND can_access_project(auth.uid(), project_id)
  AND EXISTS (
    SELECT 1 FROM public.assignments a
    WHERE a.id = original_assignment_id
      AND a.user_id = auth.uid()
      AND a.time_slot_id = original_time_slot_id
  )
);

-- Update: requester can cancel/update their own; any project member can accept (set accepted_by); admin can approve
CREATE POLICY "Requester can update own swap"
ON public.assignment_swap_requests FOR UPDATE
TO authenticated
USING (auth.uid() = requester_id)
WITH CHECK (auth.uid() = requester_id);

CREATE POLICY "Project members can accept swap"
ON public.assignment_swap_requests FOR UPDATE
TO authenticated
USING (can_access_project(auth.uid(), project_id))
WITH CHECK (can_access_project(auth.uid(), project_id));

CREATE POLICY "Project admin can manage swap"
ON public.assignment_swap_requests FOR UPDATE
TO authenticated
USING (is_project_admin(auth.uid(), project_id))
WITH CHECK (is_project_admin(auth.uid(), project_id));

-- Delete: requester or admin
CREATE POLICY "Requester can delete own swap"
ON public.assignment_swap_requests FOR DELETE
TO authenticated
USING (auth.uid() = requester_id);

CREATE POLICY "Project admin can delete swap"
ON public.assignment_swap_requests FOR DELETE
TO authenticated
USING (is_project_admin(auth.uid(), project_id));

-- updated_at trigger
CREATE TRIGGER trg_swap_requests_updated_at
BEFORE UPDATE ON public.assignment_swap_requests
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- RPC: complete swap (atomic assignment swap)
-- Requires the caller to be admin (admin_approval mode) OR the swap to be in 'accepted' state with auto mode caller=accepted_by
CREATE OR REPLACE FUNCTION public.execute_swap(_swap_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _swap public.assignment_swap_requests;
  _project public.projects;
  _is_admin boolean;
BEGIN
  SELECT * INTO _swap FROM public.assignment_swap_requests WHERE id = _swap_id FOR UPDATE;
  IF _swap IS NULL THEN
    RAISE EXCEPTION 'Swap request not found';
  END IF;
  IF _swap.status = 'completed' THEN
    RAISE EXCEPTION 'Already completed';
  END IF;
  IF _swap.accepted_by IS NULL THEN
    RAISE EXCEPTION 'No acceptor yet';
  END IF;

  SELECT * INTO _project FROM public.projects WHERE id = _swap.project_id;
  _is_admin := is_project_admin(auth.uid(), _swap.project_id);

  -- Permission: admin always OK; auto mode allows the acceptor or requester
  IF NOT _is_admin THEN
    IF _project.swap_mode <> 'auto' THEN
      RAISE EXCEPTION 'Admin approval required';
    END IF;
    IF auth.uid() <> _swap.accepted_by AND auth.uid() <> _swap.requester_id THEN
      RAISE EXCEPTION 'Not allowed';
    END IF;
  END IF;

  -- Reassign the original time slot to the acceptor
  UPDATE public.assignments
  SET user_id = _swap.accepted_by,
      assigned_by = 'swap',
      reason = COALESCE(reason, '') || ' [교환완료]'
  WHERE id = _swap.original_assignment_id;

  UPDATE public.assignment_swap_requests
  SET status = 'completed',
      completed_at = now(),
      approved_by = CASE WHEN _is_admin THEN auth.uid() ELSE approved_by END,
      approved_at = CASE WHEN _is_admin THEN now() ELSE approved_at END
  WHERE id = _swap_id;
END;
$$;