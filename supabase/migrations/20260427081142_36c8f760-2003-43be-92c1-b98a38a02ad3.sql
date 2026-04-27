-- ============================================================
-- 1. ASSIGNMENT AUDIT LOG
-- ============================================================
CREATE TABLE public.assignment_audit (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  assignment_id uuid,
  time_slot_id uuid NOT NULL,
  project_id uuid NOT NULL,
  target_user_id uuid NOT NULL,
  action text NOT NULL CHECK (action IN ('insert', 'update', 'delete')),
  actor_user_id uuid,
  old_data jsonb,
  new_data jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_assignment_audit_project ON public.assignment_audit(project_id, created_at DESC);
CREATE INDEX idx_assignment_audit_target ON public.assignment_audit(target_user_id, created_at DESC);

ALTER TABLE public.assignment_audit ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Project admin can view audit"
ON public.assignment_audit
FOR SELECT
TO authenticated
USING (is_project_admin(auth.uid(), project_id));

-- Trigger function: log assignment changes
CREATE OR REPLACE FUNCTION public.log_assignment_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _project_id uuid;
  _slot_id uuid;
BEGIN
  IF (TG_OP = 'DELETE') THEN
    SELECT project_id INTO _project_id FROM time_slots WHERE id = OLD.time_slot_id;
    INSERT INTO assignment_audit(
      assignment_id, time_slot_id, project_id, target_user_id, action,
      actor_user_id, old_data, new_data
    ) VALUES (
      OLD.id, OLD.time_slot_id, _project_id, OLD.user_id, 'delete',
      auth.uid(), to_jsonb(OLD), NULL
    );
    RETURN OLD;
  ELSIF (TG_OP = 'INSERT') THEN
    SELECT project_id INTO _project_id FROM time_slots WHERE id = NEW.time_slot_id;
    INSERT INTO assignment_audit(
      assignment_id, time_slot_id, project_id, target_user_id, action,
      actor_user_id, old_data, new_data
    ) VALUES (
      NEW.id, NEW.time_slot_id, _project_id, NEW.user_id, 'insert',
      auth.uid(), NULL, to_jsonb(NEW)
    );
    RETURN NEW;
  ELSIF (TG_OP = 'UPDATE') THEN
    SELECT project_id INTO _project_id FROM time_slots WHERE id = NEW.time_slot_id;
    INSERT INTO assignment_audit(
      assignment_id, time_slot_id, project_id, target_user_id, action,
      actor_user_id, old_data, new_data
    ) VALUES (
      NEW.id, NEW.time_slot_id, _project_id, NEW.user_id, 'update',
      auth.uid(), to_jsonb(OLD), to_jsonb(NEW)
    );
    RETURN NEW;
  END IF;
  RETURN NULL;
END;
$$;

CREATE TRIGGER trg_assignment_audit
AFTER INSERT OR UPDATE OR DELETE ON public.assignments
FOR EACH ROW EXECUTE FUNCTION public.log_assignment_change();

-- ============================================================
-- 2. LAST ADMIN PROTECTION ON group_members
-- ============================================================
CREATE OR REPLACE FUNCTION public.protect_last_group_admin()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _admin_count int;
  _gid uuid;
  _was_admin boolean;
BEGIN
  IF (TG_OP = 'DELETE') THEN
    _gid := OLD.group_id;
    _was_admin := (OLD.role = 'admin');
  ELSIF (TG_OP = 'UPDATE') THEN
    _gid := OLD.group_id;
    -- only care when an admin is being demoted
    _was_admin := (OLD.role = 'admin' AND NEW.role <> 'admin');
  ELSE
    RETURN NEW;
  END IF;

  IF _was_admin THEN
    SELECT count(*) INTO _admin_count
    FROM group_members
    WHERE group_id = _gid AND role = 'admin';

    IF _admin_count <= 1 THEN
      RAISE EXCEPTION '그룹의 마지막 관리자는 탈퇴하거나 강등할 수 없습니다. 먼저 다른 멤버를 관리자로 임명해주세요.'
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;

  IF (TG_OP = 'DELETE') THEN
    RETURN OLD;
  ELSE
    RETURN NEW;
  END IF;
END;
$$;

CREATE TRIGGER trg_protect_last_group_admin
BEFORE UPDATE OR DELETE ON public.group_members
FOR EACH ROW EXECUTE FUNCTION public.protect_last_group_admin();

-- ============================================================
-- 3. ROTATE INVITE / SHARE CODES
-- ============================================================
CREATE OR REPLACE FUNCTION public.rotate_group_invite_code(_group_id uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _new_code text;
BEGIN
  IF NOT is_group_admin(auth.uid(), _group_id) THEN
    RAISE EXCEPTION '권한이 없습니다.' USING ERRCODE = 'insufficient_privilege';
  END IF;
  _new_code := substr(md5(random()::text || clock_timestamp()::text), 1, 8);
  UPDATE groups SET invite_code = _new_code, updated_at = now() WHERE id = _group_id;
  RETURN _new_code;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.rotate_group_invite_code(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.rotate_group_invite_code(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.rotate_project_share_code(_project_id uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _new_code text;
BEGIN
  IF NOT is_project_admin(auth.uid(), _project_id) THEN
    RAISE EXCEPTION '권한이 없습니다.' USING ERRCODE = 'insufficient_privilege';
  END IF;
  _new_code := substr(md5(random()::text || clock_timestamp()::text), 1, 10);
  UPDATE projects SET share_code = _new_code, updated_at = now() WHERE id = _project_id;
  RETURN _new_code;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.rotate_project_share_code(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.rotate_project_share_code(uuid) TO authenticated;