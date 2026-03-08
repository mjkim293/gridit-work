
-- Fix availability INSERT: add membership check
DROP POLICY IF EXISTS "Users can set own availability" ON availability;
CREATE POLICY "Users can set own availability" ON availability FOR INSERT TO authenticated
WITH CHECK (
  auth.uid() = user_id
  AND EXISTS (
    SELECT 1 FROM time_slots ts
    WHERE ts.id = availability.time_slot_id
    AND can_access_project(auth.uid(), ts.project_id)
  )
);

-- Fix availability UPDATE: add membership check
DROP POLICY IF EXISTS "Users can update own availability" ON availability;
CREATE POLICY "Users can update own availability" ON availability FOR UPDATE TO authenticated
USING (
  auth.uid() = user_id
  AND EXISTS (
    SELECT 1 FROM time_slots ts
    WHERE ts.id = availability.time_slot_id
    AND can_access_project(auth.uid(), ts.project_id)
  )
);

-- Fix availability DELETE: add membership check
DROP POLICY IF EXISTS "Users can delete own availability" ON availability;
CREATE POLICY "Users can delete own availability" ON availability FOR DELETE TO authenticated
USING (
  auth.uid() = user_id
  AND EXISTS (
    SELECT 1 FROM time_slots ts
    WHERE ts.id = availability.time_slot_id
    AND can_access_project(auth.uid(), ts.project_id)
  )
);

-- Fix weekly_availability INSERT
DROP POLICY IF EXISTS "Users can insert own availability" ON weekly_availability;
CREATE POLICY "Users can insert own availability" ON weekly_availability FOR INSERT TO authenticated
WITH CHECK (
  auth.uid() = user_id
  AND can_access_project(auth.uid(), project_id)
);

-- Fix weekly_availability UPDATE
DROP POLICY IF EXISTS "Users can update own availability" ON weekly_availability;
CREATE POLICY "Users can update own availability" ON weekly_availability FOR UPDATE TO authenticated
USING (
  auth.uid() = user_id
  AND can_access_project(auth.uid(), project_id)
);

-- Fix weekly_availability DELETE
DROP POLICY IF EXISTS "Users can delete own availability" ON weekly_availability;
CREATE POLICY "Users can delete own availability" ON weekly_availability FOR DELETE TO authenticated
USING (
  auth.uid() = user_id
  AND can_access_project(auth.uid(), project_id)
);

-- Fix meeting_availability INSERT
DROP POLICY IF EXISTS "Users can insert own availability" ON meeting_availability;
CREATE POLICY "Users can insert own availability" ON meeting_availability FOR INSERT TO authenticated
WITH CHECK (
  auth.uid() = user_id
  AND can_access_project(auth.uid(), project_id)
);

-- Fix meeting_availability UPDATE
DROP POLICY IF EXISTS "Users can update own availability" ON meeting_availability;
CREATE POLICY "Users can update own availability" ON meeting_availability FOR UPDATE TO authenticated
USING (
  auth.uid() = user_id
  AND can_access_project(auth.uid(), project_id)
);

-- Fix meeting_availability DELETE
DROP POLICY IF EXISTS "Users can delete own availability" ON meeting_availability;
CREATE POLICY "Users can delete own availability" ON meeting_availability FOR DELETE TO authenticated
USING (
  auth.uid() = user_id
  AND can_access_project(auth.uid(), project_id)
);

-- Fix blocked_dates INSERT
DROP POLICY IF EXISTS "Users can insert own blocked dates" ON blocked_dates;
CREATE POLICY "Users can insert own blocked dates" ON blocked_dates FOR INSERT TO authenticated
WITH CHECK (
  auth.uid() = user_id
  AND can_access_project(auth.uid(), project_id)
);

-- Fix blocked_dates UPDATE
DROP POLICY IF EXISTS "Users can update own blocked dates" ON blocked_dates;
CREATE POLICY "Users can update own blocked dates" ON blocked_dates FOR UPDATE TO authenticated
USING (
  auth.uid() = user_id
  AND can_access_project(auth.uid(), project_id)
);

-- Fix blocked_dates DELETE
DROP POLICY IF EXISTS "Users can delete own blocked dates" ON blocked_dates;
CREATE POLICY "Users can delete own blocked dates" ON blocked_dates FOR DELETE TO authenticated
USING (
  auth.uid() = user_id
  AND can_access_project(auth.uid(), project_id)
);
