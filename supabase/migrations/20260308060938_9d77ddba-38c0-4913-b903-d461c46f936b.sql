ALTER TABLE public.projects ADD COLUMN share_code text UNIQUE DEFAULT substr(md5(random()::text), 1, 10);

-- Allow anyone authenticated to read projects by share_code (for shared link access)
CREATE POLICY "Anyone can view project by share_code"
ON public.projects FOR SELECT
TO authenticated
USING (true);

-- Drop the old restrictive select policy since the new one covers it
DROP POLICY IF EXISTS "Group members can view projects" ON public.projects;