-- 1. Fix projects SELECT policy self-referencing bug
DROP POLICY IF EXISTS "Scoped project select" ON public.projects;

CREATE POLICY "Scoped project select"
ON public.projects
FOR SELECT
TO authenticated
USING (
  is_group_member(auth.uid(), group_id)
  OR EXISTS (
    SELECT 1 FROM public.project_members pm
    WHERE pm.project_id = projects.id
      AND pm.user_id = auth.uid()
  )
);

-- 2. Strengthen group_members INSERT policy to prevent unauthorized self-joining
DROP POLICY IF EXISTS "Users can join groups" ON public.group_members;

CREATE POLICY "Users can join via approved request"
ON public.group_members
FOR INSERT
TO authenticated
WITH CHECK (
  auth.uid() = user_id
  AND EXISTS (
    SELECT 1 FROM public.group_join_requests r
    WHERE r.group_id = group_members.group_id
      AND r.user_id = auth.uid()
      AND r.status = 'approved'
  )
);

-- Group creators can self-add when first creating a group
CREATE POLICY "Group creator can self-add"
ON public.group_members
FOR INSERT
TO authenticated
WITH CHECK (
  auth.uid() = user_id
  AND EXISTS (
    SELECT 1 FROM public.groups g
    WHERE g.id = group_members.group_id
      AND g.created_by = auth.uid()
  )
);