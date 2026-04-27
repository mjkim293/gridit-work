-- Revoke from PUBLIC and re-grant only to authenticated for internal helpers
REVOKE EXECUTE ON FUNCTION public.has_role(uuid, app_role) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, app_role) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.is_group_member(uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_group_member(uuid, uuid) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.is_group_admin(uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_group_admin(uuid, uuid) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.is_project_admin(uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_project_admin(uuid, uuid) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.can_access_project(uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.can_access_project(uuid, uuid) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.join_project_by_share_code(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.join_project_by_share_code(text) TO authenticated;