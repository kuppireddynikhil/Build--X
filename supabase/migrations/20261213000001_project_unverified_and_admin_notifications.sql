-- =============================================================================
-- Build-X: Unverified Project Status & Staff Notification Helper RPC
-- =============================================================================
BEGIN;

-- Allow explicit 'unverified' status on projects alongside existing statuses
ALTER TABLE public.projects
  DROP CONSTRAINT IF EXISTS projects_status_check;

ALTER TABLE public.projects
  ADD CONSTRAINT projects_status_check
  CHECK (status IN (
    'draft',
    'submitted',
    'under_review',
    'revision_required',
    'approved',
    'published',
    'featured',
    'rejected',
    'unverified'
  ));

-- SECURITY DEFINER helper so authenticated student actions (upload, edit, submit,
-- ticket creation) can safely fan out notifications to admin & support_staff accounts
-- without loosening direct INSERT RLS on public.notifications.
CREATE OR REPLACE FUNCTION public.notify_staff_users(
  p_type text,
  p_title text,
  p_body text,
  p_href text DEFAULT NULL
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller uuid := auth.uid();
  v_inserted integer := 0;
BEGIN
  IF v_caller IS NULL THEN
    RETURN 0;
  END IF;

  INSERT INTO public.notifications (user_id, type, title, body, href)
  SELECT
    p.id,
    p_type,
    p_title,
    coalesce(p_body, ''),
    p_href
  FROM public.profiles p
  WHERE p.role IN ('admin', 'support_staff')
    AND p.id <> v_caller;

  GET DIAGNOSTICS v_inserted = ROW_COUNT;
  RETURN v_inserted;
END;
$$;

REVOKE ALL ON FUNCTION public.notify_staff_users(text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.notify_staff_users(text, text, text, text) TO authenticated;

COMMIT;
