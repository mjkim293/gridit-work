
-- Allow group admins to delete the group itself
CREATE POLICY "Group admin can delete groups"
ON public.groups
FOR DELETE
TO authenticated
USING (is_group_admin(auth.uid(), id));

-- RPC: cascade delete a group and all its related data.
-- Bypasses RLS / last-admin trigger via SECURITY DEFINER.
CREATE OR REPLACE FUNCTION public.delete_group_cascade(_group_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _project_ids uuid[];
  _slot_ids uuid[];
BEGIN
  IF NOT is_group_admin(auth.uid(), _group_id) THEN
    RAISE EXCEPTION '권한이 없습니다.' USING ERRCODE = 'insufficient_privilege';
  END IF;

  SELECT array_agg(id) INTO _project_ids FROM projects WHERE group_id = _group_id;

  IF _project_ids IS NOT NULL THEN
    SELECT array_agg(id) INTO _slot_ids FROM time_slots WHERE project_id = ANY(_project_ids);

    IF _slot_ids IS NOT NULL THEN
      DELETE FROM assignments WHERE time_slot_id = ANY(_slot_ids);
      DELETE FROM availability WHERE time_slot_id = ANY(_slot_ids);
    END IF;

    DELETE FROM time_slots WHERE project_id = ANY(_project_ids);
    DELETE FROM project_members WHERE project_id = ANY(_project_ids);
    DELETE FROM project_tags WHERE project_id = ANY(_project_ids);
    DELETE FROM meeting_availability WHERE project_id = ANY(_project_ids);
    DELETE FROM weekly_availability WHERE project_id = ANY(_project_ids);
    DELETE FROM blocked_dates WHERE project_id = ANY(_project_ids);
    DELETE FROM assignment_swap_requests WHERE project_id = ANY(_project_ids);
    DELETE FROM assignment_audit WHERE project_id = ANY(_project_ids);
    DELETE FROM user_favorite_projects WHERE project_id = ANY(_project_ids);
    DELETE FROM projects WHERE id = ANY(_project_ids);
  END IF;

  DELETE FROM group_events WHERE group_id = _group_id;
  DELETE FROM group_join_requests WHERE group_id = _group_id;
  -- Remove members directly to avoid the last-admin protect trigger
  DELETE FROM group_members WHERE group_id = _group_id;
  DELETE FROM groups WHERE id = _group_id;
END;
$$;
