-- Revoke EXECUTE from anon for internal authorization helpers
REVOKE EXECUTE ON FUNCTION public.has_role(uuid, app_role) FROM anon;
REVOKE EXECUTE ON FUNCTION public.is_group_member(uuid, uuid) FROM anon;
REVOKE EXECUTE ON FUNCTION public.is_group_admin(uuid, uuid) FROM anon;
REVOKE EXECUTE ON FUNCTION public.is_project_admin(uuid, uuid) FROM anon;
REVOKE EXECUTE ON FUNCTION public.can_access_project(uuid, uuid) FROM anon;
REVOKE EXECUTE ON FUNCTION public.join_project_by_share_code(text) FROM anon;

-- Keep get_group_by_invite_code and get_project_by_share_code accessible to anon
-- (used in invite landing pages before login)