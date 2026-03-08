
-- Drop recursive policies
DROP POLICY IF EXISTS "Members can view group members" ON public.group_members;
DROP POLICY IF EXISTS "Members can view group" ON public.groups;
DROP POLICY IF EXISTS "Anyone authenticated can view groups by invite code" ON public.groups;
DROP POLICY IF EXISTS "Group admin can update" ON public.groups;
DROP POLICY IF EXISTS "Admin can manage members" ON public.group_members;

-- Security definer function to check group membership without triggering RLS
CREATE OR REPLACE FUNCTION public.is_group_member(_user_id uuid, _group_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (SELECT 1 FROM public.group_members WHERE user_id = _user_id AND group_id = _group_id)
$$;

CREATE OR REPLACE FUNCTION public.is_group_admin(_user_id uuid, _group_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (SELECT 1 FROM public.group_members WHERE user_id = _user_id AND group_id = _group_id AND role = 'admin')
$$;

-- Recreate group_members policies using security definer functions
CREATE POLICY "Members can view group members" ON public.group_members
  FOR SELECT TO authenticated
  USING (public.is_group_member(auth.uid(), group_id));

CREATE POLICY "Admin can manage members" ON public.group_members
  FOR DELETE TO authenticated
  USING (public.is_group_admin(auth.uid(), group_id));

-- Recreate groups policies
CREATE POLICY "Authenticated can view groups" ON public.groups
  FOR SELECT TO authenticated USING (true);

CREATE POLICY "Group admin can update" ON public.groups
  FOR UPDATE TO authenticated
  USING (public.is_group_admin(auth.uid(), id));
