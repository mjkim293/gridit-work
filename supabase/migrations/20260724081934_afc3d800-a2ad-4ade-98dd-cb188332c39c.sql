
-- 1) Profiles: scope visibility to self + shared group/project
DROP POLICY IF EXISTS "Profiles viewable by authenticated" ON public.profiles;

CREATE POLICY "Profiles viewable to self or shared members"
ON public.profiles
FOR SELECT
TO authenticated
USING (
  user_id = auth.uid()
  OR EXISTS (
    SELECT 1 FROM public.group_members gm1
    JOIN public.group_members gm2 ON gm1.group_id = gm2.group_id
    WHERE gm1.user_id = auth.uid() AND gm2.user_id = profiles.user_id
  )
  OR EXISTS (
    SELECT 1 FROM public.project_members pm1
    JOIN public.project_members pm2 ON pm1.project_id = pm2.project_id
    WHERE pm1.user_id = auth.uid() AND pm2.user_id = profiles.user_id
  )
);

-- 2) group_members: block self role escalation via trigger
CREATE OR REPLACE FUNCTION public.prevent_group_member_role_self_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.role IS DISTINCT FROM OLD.role
     AND NOT public.is_group_admin(auth.uid(), OLD.group_id) THEN
    RAISE EXCEPTION '역할은 그룹 관리자만 변경할 수 있습니다.'
      USING ERRCODE = 'insufficient_privilege';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_group_member_role_self_change ON public.group_members;
CREATE TRIGGER trg_prevent_group_member_role_self_change
BEFORE UPDATE ON public.group_members
FOR EACH ROW EXECUTE FUNCTION public.prevent_group_member_role_self_change();

-- 3) assignment_swap_requests: restrict "accept" policy
DROP POLICY IF EXISTS "Project members can accept swap" ON public.assignment_swap_requests;

CREATE POLICY "Project members can accept swap"
ON public.assignment_swap_requests
FOR UPDATE
TO authenticated
USING (
  can_access_project(auth.uid(), project_id)
  AND status = 'open'
  AND accepted_by IS NULL
  AND requester_id <> auth.uid()
)
WITH CHECK (
  can_access_project(auth.uid(), project_id)
  AND accepted_by = auth.uid()
  AND status IN ('accepted', 'pending_admin')
);

-- 4) Lock down SECURITY DEFINER function EXECUTE grants
-- Trigger-only functions: revoke from all callers
REVOKE ALL ON FUNCTION public.update_updated_at_column() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.validate_day_of_week() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.protect_last_group_admin() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.log_assignment_change() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.prevent_group_member_role_self_change() FROM PUBLIC, anon, authenticated;

-- RLS helper functions: revoke from anon, keep authenticated
REVOKE ALL ON FUNCTION public.has_role(uuid, app_role) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, app_role) TO authenticated;

REVOKE ALL ON FUNCTION public.is_group_member(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_group_member(uuid, uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.is_group_admin(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_group_admin(uuid, uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.is_project_admin(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_project_admin(uuid, uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.can_access_project(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_access_project(uuid, uuid) TO authenticated;

-- RPCs used only by signed-in users
REVOKE ALL ON FUNCTION public.join_project_by_share_code(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.join_project_by_share_code(text) TO authenticated;

REVOKE ALL ON FUNCTION public.rotate_group_invite_code(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rotate_group_invite_code(uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.rotate_project_share_code(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rotate_project_share_code(uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.delete_group_cascade(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_group_cascade(uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.execute_swap(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.execute_swap(uuid) TO authenticated;

-- Share-code lookups need anon (shared/invite pages viewable without login)
REVOKE ALL ON FUNCTION public.get_group_by_invite_code(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_group_by_invite_code(text) TO anon, authenticated;

REVOKE ALL ON FUNCTION public.get_project_by_share_code(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_project_by_share_code(text) TO anon, authenticated;
