-- =============================================================================
-- Build-X: Allow Students to Delete Only Editable Projects (Draft, Revision Required, Unverified)
-- =============================================================================
BEGIN;

DROP POLICY IF EXISTS "projects_delete_own_editable" ON public.projects;
CREATE POLICY "projects_delete_own_editable"
  ON public.projects
  FOR DELETE
  TO authenticated
  USING (
    owner_id = auth.uid()
    AND status IN ('draft', 'revision_required', 'unverified', 'rejected')
  );

GRANT DELETE ON public.projects TO authenticated;

COMMIT;
