-- Guilds collaboration board, predefined admin email templates, and team lead management policies
-- Safe, additive, idempotent migration.

-- 1. Allow team leads / creators to update member roles and remove members
CREATE OR REPLACE FUNCTION public.is_team_lead(p_team_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.teams t
    WHERE t.id = p_team_id
      AND t.created_by = auth.uid()
  )
  OR EXISTS (
    SELECT 1
    FROM public.team_members tm
    WHERE tm.team_id = p_team_id
      AND tm.user_id = auth.uid()
      AND tm.role = 'lead'
  );
$$;

REVOKE ALL ON FUNCTION public.is_team_lead(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_team_lead(uuid) TO authenticated;

DROP POLICY IF EXISTS "team_members_update_lead" ON public.team_members;
CREATE POLICY "team_members_update_lead"
  ON public.team_members
  FOR UPDATE
  TO authenticated
  USING (public.is_team_lead(team_id))
  WITH CHECK (public.is_team_lead(team_id));

DROP POLICY IF EXISTS "team_members_delete_lead" ON public.team_members;
CREATE POLICY "team_members_delete_lead"
  ON public.team_members
  FOR DELETE
  TO authenticated
  USING (public.is_team_lead(team_id) OR user_id = auth.uid());

-- 2. Guild collaboration project posts
CREATE TABLE IF NOT EXISTS public.guild_posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  domain_slug text NOT NULL,
  domain_name text NOT NULL,
  author_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  department_code text NOT NULL REFERENCES public.departments(code),
  team_id uuid REFERENCES public.teams(id) ON DELETE SET NULL,
  team_name text NOT NULL,
  contact_phone text NOT NULL,
  project_id uuid REFERENCES public.projects(id) ON DELETE SET NULL,
  project_title text NOT NULL,
  subject text NOT NULL,
  abstract text NOT NULL,
  repo_url text,
  status text NOT NULL DEFAULT 'pending_verification'
    CHECK (status IN ('pending_verification', 'verified', 'rejected', 'closed')),
  admin_note text,
  verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_guild_posts_domain_status
  ON public.guild_posts (domain_slug, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_guild_posts_author
  ON public.guild_posts (author_id, created_at DESC);

-- 3. Predefined collaboration invitation email template managed from Admin Dashboard
CREATE TABLE IF NOT EXISTS public.guild_email_templates (
  key text PRIMARY KEY,
  subject_template text NOT NULL,
  body_template text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.guild_email_templates (key, subject_template, body_template)
VALUES (
  'guild_collab_invite',
  '[Build-X Guild Collaboration] Interest in {{project_title}} — {{applicant_name}} ({{applicant_roll_number}})',
  E'Hello {{owner_name}},\n\nI am {{applicant_name}} (Roll Number: {{applicant_roll_number}}, Department: {{applicant_department}}) from Build-X.\n\nI reviewed your verified project "{{project_title}}" (Team: {{team_name}}) in the {{domain_name}} Guild and I am very interested in collaborating with your team to help build and integrate the required features.\n\nApplicant Details:\n- Name: {{applicant_name}}\n- Roll Number: {{applicant_roll_number}}\n- Email: {{applicant_email}}\n- Contact Number: {{applicant_phone}}\n\nPlease let me know when we can connect and coordinate next steps on Build-X Teams.\n\nRegards,\n{{applicant_name}} ({{applicant_roll_number}})'
)
ON CONFLICT (key) DO NOTHING;

-- 4. Guild collaboration invites sent by interested domain members
CREATE TABLE IF NOT EXISTS public.guild_collab_invites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  guild_post_id uuid NOT NULL REFERENCES public.guild_posts(id) ON DELETE CASCADE,
  applicant_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  applicant_name text NOT NULL,
  applicant_roll_number text NOT NULL DEFAULT '',
  applicant_email text NOT NULL,
  email_subject text NOT NULL,
  email_body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (guild_post_id, applicant_id)
);

CREATE INDEX IF NOT EXISTS idx_guild_collab_invites_post
  ON public.guild_collab_invites (guild_post_id, created_at DESC);

-- RLS Policies
ALTER TABLE public.guild_posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.guild_email_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.guild_collab_invites ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "guild_posts_select_verified_or_own" ON public.guild_posts;
CREATE POLICY "guild_posts_select_verified_or_own"
  ON public.guild_posts
  FOR SELECT
  TO authenticated
  USING (
    status = 'verified'
    OR author_id = auth.uid()
    OR public.is_support_staff()
  );

DROP POLICY IF EXISTS "guild_posts_insert_own" ON public.guild_posts;
CREATE POLICY "guild_posts_insert_own"
  ON public.guild_posts
  FOR INSERT
  TO authenticated
  WITH CHECK (author_id = auth.uid());

DROP POLICY IF EXISTS "guild_posts_update_own_or_staff" ON public.guild_posts;
CREATE POLICY "guild_posts_update_own_or_staff"
  ON public.guild_posts
  FOR UPDATE
  TO authenticated
  USING (author_id = auth.uid() OR public.is_support_staff())
  WITH CHECK (author_id = auth.uid() OR public.is_support_staff());

DROP POLICY IF EXISTS "guild_email_templates_read_auth" ON public.guild_email_templates;
CREATE POLICY "guild_email_templates_read_auth"
  ON public.guild_email_templates
  FOR SELECT
  TO authenticated
  USING (true);

DROP POLICY IF EXISTS "guild_email_templates_manage_staff" ON public.guild_email_templates;
CREATE POLICY "guild_email_templates_manage_staff"
  ON public.guild_email_templates
  FOR ALL
  TO authenticated
  USING (public.is_support_staff())
  WITH CHECK (public.is_support_staff());

DROP POLICY IF EXISTS "guild_collab_invites_select_involved" ON public.guild_collab_invites;
CREATE POLICY "guild_collab_invites_select_involved"
  ON public.guild_collab_invites
  FOR SELECT
  TO authenticated
  USING (
    applicant_id = auth.uid()
    OR public.is_support_staff()
    OR EXISTS (
      SELECT 1 FROM public.guild_posts gp
      WHERE gp.id = guild_collab_invites.guild_post_id
        AND gp.author_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "guild_collab_invites_insert_own" ON public.guild_collab_invites;
CREATE POLICY "guild_collab_invites_insert_own"
  ON public.guild_collab_invites
  FOR INSERT
  TO authenticated
  WITH CHECK (applicant_id = auth.uid());

-- Trigger: notify author & ensure team when admin verifies/updates a guild project
CREATE OR REPLACE FUNCTION public.handle_guild_post_verification()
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
  IF TG_OP = 'UPDATE' AND NEW.status = 'verified' AND OLD.status IS DISTINCT FROM 'verified' THEN
    NEW.verified_at := COALESCE(NEW.verified_at, v_now);
    v_body := public.format_notification_with_date(
      'Your project "' || NEW.project_title || '" (Team: ' || NEW.team_name || ') is now live in the ' || NEW.domain_name || ' Guild.',
      v_now
    );

    INSERT INTO public.notifications (user_id, type, title, body, href, created_at)
    VALUES (
      NEW.author_id,
      'guild.post_verified',
      'Guild project verified: "' || NEW.project_title || '"',
      v_body,
      v_href,
      v_now
    );
  ELSIF TG_OP = 'UPDATE' AND NEW.status = 'rejected' AND OLD.status IS DISTINCT FROM 'rejected' THEN
    v_body := public.format_notification_with_date(
      COALESCE(NULLIF(trim(NEW.admin_note), ''), 'Review feedback was added by the Build-X admin team.'),
      v_now
    );

    INSERT INTO public.notifications (user_id, type, title, body, href, created_at)
    VALUES (
      NEW.author_id,
      'guild.post_rejected',
      'Guild submission needs updates: "' || NEW.project_title || '"',
      v_body,
      v_href,
      v_now
    );
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guild_posts_verification ON public.guild_posts;
CREATE TRIGGER trg_guild_posts_verification
  BEFORE UPDATE ON public.guild_posts
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_guild_post_verification();

GRANT ALL ON public.guild_posts TO service_role;
GRANT ALL ON public.guild_email_templates TO service_role;
GRANT ALL ON public.guild_collab_invites TO service_role;
GRANT SELECT, INSERT, UPDATE ON public.guild_posts TO authenticated;
GRANT SELECT ON public.guild_email_templates TO authenticated;
GRANT SELECT, INSERT ON public.guild_collab_invites TO authenticated;

NOTIFY pgrst, 'reload schema';
