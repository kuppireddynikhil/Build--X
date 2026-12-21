-- Teams metadata alignment + comprehensive dated notifications & 10-day retention
-- Safe to run repeatedly across fresh or existing Supabase databases.

ALTER TABLE public.projects
  ADD COLUMN IF NOT EXISTS assigned_to text;

ALTER TABLE public.organization_events
  ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now();

-- Delete any historical notifications older than 10 days immediately
DELETE FROM public.notifications
WHERE created_at < now() - interval '10 days';

-- Helper: append formatted date to notification message body
CREATE OR REPLACE FUNCTION public.format_notification_with_date(
  p_body text,
  p_ts timestamptz DEFAULT now()
)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  v_date text := to_char(COALESCE(p_ts, now()) AT TIME ZONE 'UTC', 'FMMon DD, YYYY');
  v_clean text := trim(COALESCE(p_body, ''));
BEGIN
  IF v_clean = '' THEN
    RETURN 'Date: ' || v_date;
  END IF;
  IF position(v_date IN v_clean) > 0 THEN
    RETURN v_clean;
  END IF;
  RETURN v_clean || ' · Date: ' || v_date;
END;
$$;

-- Enforce 10-day notification retention whenever new notifications arrive
CREATE OR REPLACE FUNCTION public.prune_expired_notifications_on_insert()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  DELETE FROM public.notifications
  WHERE user_id = NEW.user_id
    AND created_at < now() - interval '10 days';
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notifications_prune_10d ON public.notifications;
CREATE TRIGGER trg_notifications_prune_10d
  AFTER INSERT ON public.notifications
  FOR EACH ROW
  EXECUTE FUNCTION public.prune_expired_notifications_on_insert();

-- Helper: notify followers when a followed student uploads a project
CREATE OR REPLACE FUNCTION public.notify_followers_on_project_upload(
  p_project_id uuid,
  p_owner_id uuid,
  p_project_title text,
  p_created_at timestamptz DEFAULT now()
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_author_name text;
  v_href text := '/projects/' || p_project_id::text;
  v_body text;
BEGIN
  SELECT full_name INTO v_author_name
  FROM public.profiles
  WHERE id = p_owner_id;

  v_body := public.format_notification_with_date(
    COALESCE(v_author_name, 'A peer you follow') || ' uploaded a new project "' || p_project_title || '".',
    p_created_at
  );

  INSERT INTO public.notifications (user_id, type, title, body, href, created_at)
  SELECT
    pf.follower_id,
    'peer.project_uploaded',
    COALESCE(v_author_name, 'Followed creator') || ' uploaded "' || p_project_title || '"',
    v_body,
    v_href,
    COALESCE(p_created_at, now())
  FROM public.peer_follows pf
  WHERE pf.following_id = p_owner_id
    AND pf.follower_id <> p_owner_id
    AND NOT EXISTS (
      SELECT 1
      FROM public.notifications n
      WHERE n.user_id = pf.follower_id
        AND n.type = 'peer.project_uploaded'
        AND n.href = v_href
        AND n.created_at > now() - interval '2 minutes'
    );
END;
$$;

-- Trigger on projects: uploaded, assigned, verified, revision_required + followers
CREATE OR REPLACE FUNCTION public.handle_project_notification_trigger()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_href text := '/projects/' || NEW.id::text;
  v_now timestamptz := now();
  v_type text;
  v_title text;
  v_body text;
  v_is_upload boolean := false;
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.status IN ('submitted', 'unverified') THEN
      v_is_upload := true;
    END IF;
  ELSIF TG_OP = 'UPDATE' THEN
    IF OLD.status = 'draft' AND NEW.status IN ('submitted', 'unverified') THEN
      v_is_upload := true;
    END IF;
  END IF;

  IF v_is_upload THEN
    v_type := 'project.status_changed';
    v_title := 'Project uploaded: "' || NEW.title || '"';
    v_body := public.format_notification_with_date(
      'Your project "' || NEW.title || '" was uploaded and queued for review.',
      v_now
    );

    INSERT INTO public.notifications (user_id, type, title, body, href, created_at)
    SELECT DISTINCT uid, v_type, v_title, v_body, v_href, v_now
    FROM (
      SELECT NEW.owner_id AS uid
      UNION
      SELECT pm.user_id AS uid
      FROM public.project_members pm
      WHERE pm.project_id = NEW.id
        AND pm.user_id IS NOT NULL
    ) recipients
    WHERE NOT EXISTS (
      SELECT 1
      FROM public.notifications n
      WHERE n.user_id = recipients.uid
        AND n.href = v_href
        AND n.type IN ('project.status_changed', 'project.uploaded')
        AND n.created_at > v_now - interval '2 minutes'
    );

    PERFORM public.notify_followers_on_project_upload(NEW.id, NEW.owner_id, NEW.title, v_now);
  END IF;

  IF TG_OP = 'UPDATE' THEN
    -- Project assigned for review
    IF (
      (NEW.assigned_to IS NOT NULL AND NEW.assigned_to IS DISTINCT FROM OLD.assigned_to)
      OR (NEW.status IN ('under_review', 'in_progress') AND NEW.status IS DISTINCT FROM OLD.status)
    ) THEN
      v_type := 'project.assigned';
      v_title := 'Project assigned: "' || NEW.title || '"';
      v_body := public.format_notification_with_date(
        CASE
          WHEN NEW.assigned_to IS NOT NULL THEN
            'Your project "' || NEW.title || '" has been assigned to ' || NEW.assigned_to || ' for review.'
          ELSE
            'Your project "' || NEW.title || '" is now assigned for faculty/admin review.'
        END,
        v_now
      );

      INSERT INTO public.notifications (user_id, type, title, body, href, created_at)
      SELECT DISTINCT uid, v_type, v_title, v_body, v_href, v_now
      FROM (
        SELECT NEW.owner_id AS uid
        UNION
        SELECT pm.user_id AS uid
        FROM public.project_members pm
        WHERE pm.project_id = NEW.id
          AND pm.user_id IS NOT NULL
      ) recipients
      WHERE NOT EXISTS (
        SELECT 1
        FROM public.notifications n
        WHERE n.user_id = recipients.uid
          AND n.href = v_href
          AND n.type = 'project.assigned'
          AND n.created_at > v_now - interval '2 minutes'
      );
    END IF;

    -- Project verified / approved / published / featured
    IF NEW.status IN ('approved', 'published', 'featured')
       AND OLD.status IS DISTINCT FROM NEW.status
       AND OLD.status NOT IN ('approved', 'published', 'featured') THEN
      v_type := 'project.verified';
      v_title := 'Project verified: "' || NEW.title || '"';
      v_body := public.format_notification_with_date(
        'Congratulations! "' || NEW.title || '" has been verified and published to Build-X.',
        v_now
      );

      INSERT INTO public.notifications (user_id, type, title, body, href, created_at)
      SELECT DISTINCT uid, v_type, v_title, v_body, v_href, v_now
      FROM (
        SELECT NEW.owner_id AS uid
        UNION
        SELECT pm.user_id AS uid
        FROM public.project_members pm
        WHERE pm.project_id = NEW.id
          AND pm.user_id IS NOT NULL
      ) recipients
      WHERE NOT EXISTS (
        SELECT 1
        FROM public.notifications n
        WHERE n.user_id = recipients.uid
          AND n.href = v_href
          AND n.type = 'project.verified'
          AND n.created_at > v_now - interval '2 minutes'
      );
    END IF;

    -- Project revision required
    IF NEW.status = 'revision_required' AND OLD.status IS DISTINCT FROM NEW.status THEN
      v_type := 'project.revision_required';
      v_title := 'Revision required: "' || NEW.title || '"';
      v_body := public.format_notification_with_date(
        'Reviewers requested updates to "' || NEW.title || '" before verification.',
        v_now
      );

      INSERT INTO public.notifications (user_id, type, title, body, href, created_at)
      SELECT DISTINCT uid, v_type, v_title, v_body, v_href, v_now
      FROM (
        SELECT NEW.owner_id AS uid
        UNION
        SELECT pm.user_id AS uid
        FROM public.project_members pm
        WHERE pm.project_id = NEW.id
          AND pm.user_id IS NOT NULL
      ) recipients
      WHERE NOT EXISTS (
        SELECT 1
        FROM public.notifications n
        WHERE n.user_id = recipients.uid
          AND n.href = v_href
          AND n.type = 'project.revision_required'
          AND n.created_at > v_now - interval '2 minutes'
      );
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_projects_notifications ON public.projects;
CREATE TRIGGER trg_projects_notifications
  AFTER INSERT OR UPDATE ON public.projects
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_project_notification_trigger();

-- Optional trigger on project_reviews if that table exists
CREATE OR REPLACE FUNCTION public.handle_project_review_notification()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_project_title text;
  v_owner_id uuid;
  v_href text := '/projects/' || NEW.project_id::text;
  v_now timestamptz := COALESCE(NEW.created_at, now());
  v_type text;
  v_title text;
  v_body text;
BEGIN
  IF NEW.decision NOT IN ('approve', 'request_revision') THEN
    RETURN NEW;
  END IF;

  SELECT title, owner_id INTO v_project_title, v_owner_id
  FROM public.projects
  WHERE id = NEW.project_id;

  IF v_owner_id IS NULL THEN
    RETURN NEW;
  END IF;

  IF NEW.decision = 'approve' THEN
    v_type := 'project.verified';
    v_title := 'Project verified: "' || COALESCE(v_project_title, 'Project') || '"';
    v_body := public.format_notification_with_date(
      COALESCE(NULLIF(trim(NEW.feedback), ''), 'Your project has passed admin review.'),
      v_now
    );
  ELSE
    v_type := 'project.revision_required';
    v_title := 'Revision required: "' || COALESCE(v_project_title, 'Project') || '"';
    v_body := public.format_notification_with_date(
      COALESCE(NULLIF(trim(NEW.feedback), ''), 'Reviewer feedback was added — update and resubmit.'),
      v_now
    );
  END IF;

  INSERT INTO public.notifications (user_id, type, title, body, href, created_at)
  SELECT DISTINCT uid, v_type, v_title, v_body, v_href, v_now
  FROM (
    SELECT v_owner_id AS uid
    UNION
    SELECT pm.user_id AS uid
    FROM public.project_members pm
    WHERE pm.project_id = NEW.project_id
      AND pm.user_id IS NOT NULL
  ) recipients
  WHERE NOT EXISTS (
    SELECT 1
    FROM public.notifications n
    WHERE n.user_id = recipients.uid
      AND n.href = v_href
      AND n.type = v_type
      AND n.created_at > now() - interval '2 minutes'
  );

  RETURN NEW;
END;
$$;

DO $$
BEGIN
  IF to_regclass('public.project_reviews') IS NOT NULL THEN
    DROP TRIGGER IF EXISTS trg_project_reviews_notifications ON public.project_reviews;
    CREATE TRIGGER trg_project_reviews_notifications
      AFTER INSERT ON public.project_reviews
      FOR EACH ROW
      EXECUTE FUNCTION public.handle_project_review_notification();
  END IF;
END;
$$;

-- Trigger on organization_events: notify students when orgs announce upcoming events (e.g., GDG hackathon)
CREATE OR REPLACE FUNCTION public.handle_organization_event_notification()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_org_name text;
  v_org_status text;
  v_now timestamptz := now();
  v_href text := '/organizations/' || NEW.organization_id;
  v_title text;
  v_body text;
BEGIN
  IF NEW.status NOT IN ('upcoming', 'ongoing') THEN
    RETURN NEW;
  END IF;

  SELECT name, status INTO v_org_name, v_org_status
  FROM public.organizations
  WHERE id = NEW.organization_id;

  IF v_org_status IS NOT NULL AND v_org_status <> 'approved' THEN
    RETURN NEW;
  END IF;

  v_title := COALESCE(v_org_name, 'Campus Organization') || ': ' || NEW.title;
  v_body := public.format_notification_with_date(
    NEW.venue || ' on ' || to_char(NEW.event_date, 'FMMon DD, YYYY') || ' · ' || NEW.event_time,
    v_now
  );

  INSERT INTO public.notifications (user_id, type, title, body, href, created_at)
  SELECT p.id, 'organization.event', v_title, v_body, v_href, v_now
  FROM public.profiles p
  WHERE (p.role IN ('student', 'lead') OR p.role IS NULL)
    AND NOT EXISTS (
      SELECT 1
      FROM public.notifications n
      WHERE n.user_id = p.id
        AND n.type IN ('organization.event', 'organization.update')
        AND n.title = v_title
    );

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_organization_events_notifications ON public.organization_events;
CREATE TRIGGER trg_organization_events_notifications
  AFTER INSERT OR UPDATE ON public.organization_events
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_organization_event_notification();

-- Backfill recent active organization events once if within retention window
INSERT INTO public.notifications (user_id, type, title, body, href, created_at)
SELECT
  p.id,
  'organization.event',
  o.name || ': ' || oe.title,
  public.format_notification_with_date(
    oe.venue || ' on ' || to_char(oe.event_date, 'FMMon DD, YYYY') || ' · ' || oe.event_time,
    GREATEST(oe.created_at, now() - interval '9 days')
  ),
  '/organizations/' || oe.organization_id,
  GREATEST(oe.created_at, now() - interval '9 days')
FROM public.organization_events oe
JOIN public.organizations o ON o.id = oe.organization_id
CROSS JOIN public.profiles p
WHERE oe.status IN ('upcoming', 'ongoing')
  AND o.status = 'approved'
  AND oe.created_at >= now() - interval '10 days'
  AND (p.role IN ('student', 'lead') OR p.role IS NULL)
  AND NOT EXISTS (
    SELECT 1
    FROM public.notifications n
    WHERE n.user_id = p.id
      AND n.type IN ('organization.event', 'organization.update')
      AND n.title = (o.name || ': ' || oe.title)
  );

NOTIFY pgrst, 'reload schema';
