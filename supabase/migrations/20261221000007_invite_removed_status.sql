-- Allow 'removed' status on team_invites and guild_collab_invites so Teams shows removed members cleanly

DO $$
DECLARE
  v_con text;
BEGIN
  FOR v_con IN
    SELECT c.conname
    FROM pg_constraint c
    JOIN pg_class t ON t.oid = c.conrelid
    JOIN pg_namespace n ON n.oid = t.relnamespace
    WHERE n.nspname = 'public'
      AND t.relname = 'team_invites'
      AND c.contype = 'c'
      AND pg_get_constraintdef(c.oid) ILIKE '%status%'
  LOOP
    EXECUTE format('ALTER TABLE public.team_invites DROP CONSTRAINT IF EXISTS %I', v_con);
  END LOOP;

  ALTER TABLE public.team_invites
    ADD CONSTRAINT team_invites_status_check
    CHECK (status IN ('pending', 'accepted', 'declined', 'expired', 'removed'));

  FOR v_con IN
    SELECT c.conname
    FROM pg_constraint c
    JOIN pg_class t ON t.oid = c.conrelid
    JOIN pg_namespace n ON n.oid = t.relnamespace
    WHERE n.nspname = 'public'
      AND t.relname = 'guild_collab_invites'
      AND c.contype = 'c'
      AND pg_get_constraintdef(c.oid) ILIKE '%status%'
  LOOP
    EXECUTE format('ALTER TABLE public.guild_collab_invites DROP CONSTRAINT IF EXISTS %I', v_con);
  END LOOP;

  ALTER TABLE public.guild_collab_invites
    ADD CONSTRAINT guild_collab_invites_status_check
    CHECK (status IN ('pending', 'accepted', 'declined', 'expired', 'removed'));
END $$;

NOTIFY pgrst, 'reload schema';
