BEGIN;

ALTER TABLE public.organization_events
  DROP CONSTRAINT IF EXISTS organization_events_status_check;

ALTER TABLE public.organization_events
  ADD CONSTRAINT organization_events_status_check
  CHECK (status IN ('upcoming', 'ongoing', 'completed'));

COMMIT;
