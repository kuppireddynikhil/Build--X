CREATE TABLE IF NOT EXISTS public.organization_event_registrations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id text NOT NULL REFERENCES public.organization_events(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  ticket_code text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (event_id, user_id)
);

ALTER TABLE public.organization_event_registrations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "organization_event_registrations_manage_own"
  ON public.organization_event_registrations;
CREATE POLICY "organization_event_registrations_manage_own"
  ON public.organization_event_registrations
  FOR ALL
  TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

GRANT SELECT, INSERT, UPDATE, DELETE
  ON public.organization_event_registrations
  TO authenticated;
