-- =============================================================================
-- Build-X: Project Reviews, Status History, 'in_progress' Status & Organization Link
-- =============================================================================
BEGIN;

-- 1. Support 'in_progress' + 'unverified' project lifecycle states
ALTER TABLE public.projects
  DROP CONSTRAINT IF EXISTS projects_status_check;

ALTER TABLE public.projects
  ADD CONSTRAINT projects_status_check
  CHECK (status IN (
    'draft',
    'submitted',
    'under_review',
    'in_progress',
    'revision_required',
    'approved',
    'published',
    'featured',
    'rejected',
    'unverified'
  ));

-- 2. Direct organization attribution for organization showcase projects
ALTER TABLE public.projects
  ADD COLUMN IF NOT EXISTS organization_id text REFERENCES public.organizations(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_projects_organization_id
  ON public.projects (organization_id);

-- Allow authorized admins / support staff to inspect and update project review statuses
DROP POLICY IF EXISTS "projects_select_staff" ON public.projects;
CREATE POLICY "projects_select_staff"
  ON public.projects
  FOR SELECT
  TO authenticated
  USING (public.is_support_staff());

DROP POLICY IF EXISTS "projects_update_staff" ON public.projects;
CREATE POLICY "projects_update_staff"
  ON public.projects
  FOR UPDATE
  TO authenticated
  USING (public.is_support_staff())
  WITH CHECK (public.is_support_staff());

-- 3. Admin review feedback & requested improvements for projects
CREATE TABLE IF NOT EXISTS public.project_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  reviewer_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  decision text NOT NULL CHECK (decision IN ('approve', 'request_revision', 'reject')),
  feedback text NOT NULL,
  required_changes text[] NOT NULL DEFAULT '{}',
  total_score integer,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_project_reviews_project_id
  ON public.project_reviews (project_id, created_at DESC);

ALTER TABLE public.project_reviews ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "project_reviews_select_visible" ON public.project_reviews;
CREATE POLICY "project_reviews_select_visible"
  ON public.project_reviews
  FOR SELECT
  TO authenticated
  USING (
    public.is_support_staff()
    OR EXISTS (
      SELECT 1 FROM public.projects p
      WHERE p.id = project_reviews.project_id
        AND (
          p.owner_id = auth.uid()
          OR public.is_project_member(p.id)
          OR p.status IN ('published', 'featured', 'approved')
        )
    )
  );

DROP POLICY IF EXISTS "project_reviews_manage_staff" ON public.project_reviews;
CREATE POLICY "project_reviews_manage_staff"
  ON public.project_reviews
  FOR ALL
  TO authenticated
  USING (public.is_support_staff())
  WITH CHECK (public.is_support_staff());

-- 4. Project status history timeline
CREATE TABLE IF NOT EXISTS public.project_status_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  changed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  to_status text NOT NULL,
  note text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_project_status_history_project_id
  ON public.project_status_history (project_id, created_at ASC);

ALTER TABLE public.project_status_history ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "project_history_select_visible" ON public.project_status_history;
CREATE POLICY "project_history_select_visible"
  ON public.project_status_history
  FOR SELECT
  TO authenticated
  USING (
    public.is_support_staff()
    OR EXISTS (
      SELECT 1 FROM public.projects p
      WHERE p.id = project_status_history.project_id
        AND (p.owner_id = auth.uid() OR public.is_project_member(p.id))
    )
  );

DROP POLICY IF EXISTS "project_history_insert_own_or_staff" ON public.project_status_history;
CREATE POLICY "project_history_insert_own_or_staff"
  ON public.project_status_history
  FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_support_staff()
    OR EXISTS (
      SELECT 1 FROM public.projects p
      WHERE p.id = project_status_history.project_id
        AND p.owner_id = auth.uid()
    )
  );

GRANT SELECT, INSERT, UPDATE, DELETE ON public.project_reviews TO authenticated;
GRANT SELECT, INSERT ON public.project_status_history TO authenticated;

COMMIT;
