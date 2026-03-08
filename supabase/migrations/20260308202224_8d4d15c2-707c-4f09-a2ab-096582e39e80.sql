
-- 1. Helper: can user access a project (group member or project member)?
CREATE OR REPLACE FUNCTION public.can_access_project(_user_id uuid, _project_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM projects p
    WHERE p.id = _project_id
    AND (
      is_group_member(_user_id, p.group_id)
      OR EXISTS (SELECT 1 FROM project_members pm WHERE pm.project_id = _project_id AND pm.user_id = _user_id)
    )
  )
$$;

-- 2. RPC: get project by share code (bypasses RLS)
CREATE OR REPLACE FUNCTION public.get_project_by_share_code(_code text)
RETURNS TABLE(
  id uuid, name text, description text, status text, response_deadline timestamptz,
  group_id uuid, use_preference boolean, use_unavailable boolean,
  show_all_assignments boolean, share_code text, allow_late_response boolean,
  survey_type text, created_by uuid
)
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p.id, p.name, p.description, p.status, p.response_deadline,
    p.group_id, p.use_preference, p.use_unavailable,
    p.show_all_assignments, p.share_code, p.allow_late_response,
    p.survey_type, p.created_by
  FROM projects p WHERE p.share_code = _code LIMIT 1;
$$;

-- 3. RPC: join project via share code (auto-add as project member)
CREATE OR REPLACE FUNCTION public.join_project_by_share_code(_code text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _project_id uuid;
BEGIN
  SELECT p.id INTO _project_id FROM projects p WHERE p.share_code = _code;
  IF _project_id IS NULL THEN
    RETURN NULL;
  END IF;
  INSERT INTO project_members (project_id, user_id)
  VALUES (_project_id, auth.uid())
  ON CONFLICT (project_id, user_id) DO NOTHING;
  RETURN _project_id;
END;
$$;

-- 4. Unique constraint on project_members for ON CONFLICT
ALTER TABLE project_members ADD CONSTRAINT project_members_project_user_unique UNIQUE (project_id, user_id);

-- 5. Replace overly broad SELECT policies

-- projects
DROP POLICY IF EXISTS "Anyone can view project by share_code" ON projects;
CREATE POLICY "Scoped project select" ON projects FOR SELECT TO authenticated
USING (
  is_group_member(auth.uid(), group_id)
  OR EXISTS (SELECT 1 FROM project_members pm WHERE pm.project_id = id AND pm.user_id = auth.uid())
);

-- time_slots
DROP POLICY IF EXISTS "Authenticated can view time slots" ON time_slots;
CREATE POLICY "Scoped time slot select" ON time_slots FOR SELECT TO authenticated
USING (can_access_project(auth.uid(), project_id));

-- availability
DROP POLICY IF EXISTS "Authenticated can view availability" ON availability;
CREATE POLICY "Scoped availability select" ON availability FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM time_slots ts
    WHERE ts.id = availability.time_slot_id
    AND can_access_project(auth.uid(), ts.project_id)
  )
);

-- assignments
DROP POLICY IF EXISTS "Authenticated can view assignments" ON assignments;
CREATE POLICY "Scoped assignment select" ON assignments FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM time_slots ts
    WHERE ts.id = assignments.time_slot_id
    AND can_access_project(auth.uid(), ts.project_id)
  )
);

-- project_members
DROP POLICY IF EXISTS "Authenticated can view project members" ON project_members;
CREATE POLICY "Scoped project members select" ON project_members FOR SELECT TO authenticated
USING (can_access_project(auth.uid(), project_id));

-- project_tags
DROP POLICY IF EXISTS "Authenticated can view project tags" ON project_tags;
CREATE POLICY "Scoped project tags select" ON project_tags FOR SELECT TO authenticated
USING (can_access_project(auth.uid(), project_id));

-- weekly_availability
DROP POLICY IF EXISTS "Members can view project availability" ON weekly_availability;
CREATE POLICY "Scoped weekly availability select" ON weekly_availability FOR SELECT TO authenticated
USING (can_access_project(auth.uid(), project_id));

-- blocked_dates
DROP POLICY IF EXISTS "Members can view blocked dates" ON blocked_dates;
CREATE POLICY "Scoped blocked dates select" ON blocked_dates FOR SELECT TO authenticated
USING (can_access_project(auth.uid(), project_id));

-- meeting_availability
DROP POLICY IF EXISTS "Members can view meeting availability" ON meeting_availability;
CREATE POLICY "Scoped meeting availability select" ON meeting_availability FOR SELECT TO authenticated
USING (can_access_project(auth.uid(), project_id));
