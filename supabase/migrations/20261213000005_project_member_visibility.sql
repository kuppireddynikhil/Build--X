-- =============================================================================
-- Build-X: Allow project team members to view full project team rosters
-- =============================================================================
BEGIN;

DROP POLICY IF EXISTS "project_members_select_visible" ON public.project_members;
CREATE POLICY "project_members_select_visible"
  ON public.project_members
  FOR SELECT
  TO authenticated
  USING (
    user_id = auth.uid()
    OR public.is_project_member(project_members.project_id)
    OR public.is_support_staff()
    OR EXISTS (
      SELECT 1 FROM public.projects p
      WHERE p.id = project_members.project_id
        AND (
          p.status IN ('published', 'featured', 'approved')
          OR p.owner_id = auth.uid()
        )
    )
  );

COMMIT;
