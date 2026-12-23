-- =============================================================================
-- Build-X: Verified Guild Submissions Move Directly to Active Teams Only
-- =============================================================================
-- Updates handle_guild_post_verification() so verified Guild guidance
-- submissions create the team + lead row + collaborator invites in Teams, and
-- notify the student directly toward /teams (never displaying them as verified
-- Guild projects).
-- =============================================================================

CREATE OR REPLACE FUNCTION public.handle_guild_post_verification()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_now timestamptz := now();
  v_guild_href text := '/guilds/' || NEW.domain_slug;
  v_body text;
  v_team_id uuid;
  v_team_slug text;
  v_author_name text;
  v_author_roll text;
  v_author_dept text;
  v_member jsonb;
  v_member_id uuid;
  v_member_email text;
  v_member_name text;
BEGIN
  IF NEW.status = 'verified' AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM 'verified') THEN
    NEW.verified_at := COALESCE(NEW.verified_at, v_now);

    -- Ensure the project's team exists ONLY upon admin verification
    SELECT t.id INTO v_team_id
    FROM public.teams t
    WHERE t.created_by = NEW.author_id
      AND lower(trim(t.name)) = lower(trim(NEW.team_name))
    LIMIT 1;

    SELECT
      COALESCE(NULLIF(trim(concat_ws(' ', p.first_name, p.last_name)), ''), p.full_name),
      COALESCE(p.roll_number, ''),
      p.department_code
    INTO v_author_name, v_author_roll, v_author_dept
    FROM public.profiles p
    WHERE p.id = NEW.author_id;

    IF v_team_id IS NULL THEN
      v_team_id := gen_random_uuid();
      v_team_slug := regexp_replace(lower(trim(NEW.team_name)), '[^a-z0-9]+', '-', 'g');
      v_team_slug := trim(BOTH '-' FROM left(v_team_slug, 60));
      IF v_team_slug = '' THEN
        v_team_slug := 'team';
      END IF;
      v_team_slug := v_team_slug || '-' || left(replace(v_team_id::text, '-', ''), 6);

      INSERT INTO public.teams (id, name, slug, description, department_code, created_by, created_at)
      VALUES (
        v_team_id,
        NEW.team_name,
        v_team_slug,
        NEW.domain_name || ' Guild · ' || NEW.project_title,
        COALESCE(NEW.department_code, v_author_dept),
        NEW.author_id,
        v_now
      );
    END IF;

    INSERT INTO public.team_members (team_id, user_id, name, roll_number, role, role_label)
    VALUES (
      v_team_id,
      NEW.author_id,
      COALESCE(v_author_name, 'Team Lead'),
      COALESCE(v_author_roll, ''),
      'lead',
      'Team Lead'
    )
    ON CONFLICT (team_id, user_id) DO NOTHING;

    NEW.team_id := v_team_id;

    -- Dispatch team invitations for pre-selected Guild collaborators (up to 4)
    IF NEW.invited_members IS NOT NULL AND jsonb_typeof(NEW.invited_members) = 'array' THEN
      FOR v_member IN SELECT value FROM jsonb_array_elements(NEW.invited_members)
      LOOP
        v_member_email := lower(trim(COALESCE(v_member->>'email', '')));
        v_member_name := NULLIF(trim(COALESCE(v_member->>'name', '')), '');
        BEGIN
          v_member_id := NULLIF(trim(COALESCE(v_member->>'id', '')), '')::uuid;
        EXCEPTION WHEN invalid_text_representation THEN
          v_member_id := NULL;
        END;

        IF v_member_email <> '' AND (v_member_id IS NULL OR v_member_id <> NEW.author_id) THEN
          IF NOT EXISTS (
            SELECT 1 FROM public.team_invites ti
            WHERE ti.team_id = v_team_id
              AND lower(ti.email) = v_member_email
          ) THEN
            INSERT INTO public.team_invites (
              team_id,
              team_name,
              project_id,
              project_title,
              email,
              invitee_name,
              role_label,
              invited_by,
              invited_by_name
            )
            VALUES (
              v_team_id,
              NEW.team_name,
              NEW.project_id,
              NEW.project_title,
              v_member_email,
              v_member_name,
              'Collaborator',
              NEW.author_id,
              COALESCE(v_author_name, 'Team Lead')
            );
          END IF;

          IF v_member_id IS NOT NULL THEN
            INSERT INTO public.notifications (user_id, type, title, body, href, created_at)
            VALUES (
              v_member_id,
              'team.invite_sent',
              COALESCE(v_author_name, 'Team Lead') || ' invited you to collaborate on ' || NEW.team_name,
              public.format_notification_with_date(
                NEW.domain_name || ' · Project: ' || NEW.project_title,
                v_now
              ),
              '/teams',
              v_now
            );
          END IF;
        END IF;
      END LOOP;
    END IF;

    IF TG_OP = 'UPDATE' THEN
      v_body := public.format_notification_with_date(
        'Your team "' || NEW.team_name || '" for "' || NEW.project_title || '" has been verified and added to Your Active Teams.',
        v_now
      );

      INSERT INTO public.notifications (user_id, type, title, body, href, created_at)
      VALUES (
        NEW.author_id,
        'guild.post_verified',
        'Team verified: "' || NEW.team_name || '"',
        v_body,
        '/teams',
        v_now
      );
    END IF;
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
      v_guild_href,
      v_now
    );
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guild_posts_verification ON public.guild_posts;
CREATE TRIGGER trg_guild_posts_verification
  BEFORE INSERT OR UPDATE ON public.guild_posts
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_guild_post_verification();

NOTIFY pgrst, 'reload schema';
