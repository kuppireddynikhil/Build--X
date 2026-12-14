-- =============================================================================
-- Build-X: Allow authenticated users to view valid student certificates on profiles
-- =============================================================================
BEGIN;

DROP POLICY IF EXISTS "certificates_select_authenticated_valid" ON public.certificates;
CREATE POLICY "certificates_select_authenticated_valid"
  ON public.certificates
  FOR SELECT
  TO authenticated
  USING (
    user_id = auth.uid()
    OR status = 'valid'
  );

COMMIT;
