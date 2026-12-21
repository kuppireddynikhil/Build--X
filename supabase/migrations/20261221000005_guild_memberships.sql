-- Guild domain memberships so users can join Guilds and get notified when projects are uploaded

CREATE TABLE IF NOT EXISTS public.guild_memberships (
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  domain_slug text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, domain_slug)
);

CREATE INDEX IF NOT EXISTS idx_guild_memberships_domain
  ON public.guild_memberships (domain_slug, created_at DESC);

ALTER TABLE public.guild_memberships ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "guild_memberships_select_auth" ON public.guild_memberships;
CREATE POLICY "guild_memberships_select_auth"
  ON public.guild_memberships
  FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "guild_memberships_manage_own" ON public.guild_memberships;
CREATE POLICY "guild_memberships_manage_own"
  ON public.guild_memberships
  FOR ALL
  TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- Ensure Guild followers also get notified when a Guild project is verified in their joined domain
CREATE OR REPLACE FUNCTION public.notify_guild_members_on_verified_post()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_now timestamptz := now();
  v_href text := '/guilds/' || NEW.domain_slug;
  v_body text;
BEGIN
  IF NEW.status = 'verified' AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM 'verified') THEN
    v_body := public.format_notification_with_date(
      'New verified project "' || NEW.project_title || '" (Team: ' || NEW.team_name || ') in the ' || NEW.domain_name || ' Guild.',
      v_now
    );

    INSERT INTO public.notifications (user_id, type, title, body, href, created_at)
    SELECT
      gm.user_id,
      'guild.domain_project_uploaded',
      NEW.domain_name || ' Guild: "' || NEW.project_title || '"',
      v_body,
      v_href,
      v_now
    FROM public.guild_memberships gm
    WHERE gm.domain_slug = NEW.domain_slug
      AND gm.user_id <> NEW.author_id
      AND NOT EXISTS (
        SELECT 1 FROM public.notifications n
        WHERE n.user_id = gm.user_id
          AND n.type = 'guild.domain_project_uploaded'
          AND n.title = (NEW.domain_name || ' Guild: "' || NEW.project_title || '"')
          AND n.created_at > v_now - interval '2 minutes'
      );
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guild_members_notify_verified ON public.guild_posts;
CREATE TRIGGER trg_guild_members_notify_verified
  AFTER INSERT OR UPDATE ON public.guild_posts
  FOR EACH ROW
  EXECUTE FUNCTION public.notify_guild_members_on_verified_post();

GRANT ALL ON public.guild_memberships TO service_role;
GRANT SELECT, INSERT, DELETE ON public.guild_memberships TO authenticated;

NOTIFY pgrst, 'reload schema';
