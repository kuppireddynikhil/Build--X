-- =============================================================================
-- Build-X: Organization Display Priority & Member Branch/Study-Year Metadata
-- =============================================================================
BEGIN;

ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS display_priority integer NOT NULL DEFAULT 100;

ALTER TABLE public.organization_members
  ADD COLUMN IF NOT EXISTS branch_code text REFERENCES public.departments(code),
  ADD COLUMN IF NOT EXISTS study_year integer CHECK (study_year BETWEEN 1 AND 4);

COMMIT;
