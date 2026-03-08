
-- 1. Drop the overly broad SELECT policy
DROP POLICY IF EXISTS "Authenticated can view groups" ON public.groups;

-- 2. Allow members to view their own groups
CREATE POLICY "Members can view own groups" ON public.groups
  FOR SELECT TO authenticated
  USING (is_group_member(auth.uid(), id));

-- 3. Allow creators to see groups they just created (before group_members row exists)
CREATE POLICY "Creators can view own groups" ON public.groups
  FOR SELECT TO authenticated
  USING (auth.uid() = created_by);

-- 4. Create a SECURITY DEFINER RPC for invite code lookup (bypasses RLS)
CREATE OR REPLACE FUNCTION public.get_group_by_invite_code(_code text)
RETURNS TABLE(id uuid, name text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT g.id, g.name FROM public.groups g WHERE g.invite_code = _code LIMIT 1;
$$;
