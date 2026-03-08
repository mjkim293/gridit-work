-- Allow authenticated users to view time_slots for projects they access via share link
DROP POLICY IF EXISTS "Group members can view time slots" ON public.time_slots;
CREATE POLICY "Authenticated can view time slots"
ON public.time_slots FOR SELECT
TO authenticated
USING (true);

-- Allow authenticated users to view availability 
DROP POLICY IF EXISTS "Group members can view availability" ON public.availability;
CREATE POLICY "Authenticated can view availability"
ON public.availability FOR SELECT
TO authenticated
USING (true);

-- Allow any authenticated user to set availability (not just group members)
DROP POLICY IF EXISTS "Users can set own availability" ON public.availability;
CREATE POLICY "Users can set own availability"
ON public.availability FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = user_id);

-- Allow viewing assignments for shared links
DROP POLICY IF EXISTS "Group members can view assignments" ON public.assignments;
CREATE POLICY "Authenticated can view assignments"
ON public.assignments FOR SELECT
TO authenticated
USING (true);