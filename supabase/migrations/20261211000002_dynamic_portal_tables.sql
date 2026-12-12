-- =============================================================================
-- Build-X Phase 2B: Dynamic Portal Tables (Comments, Upvotes, Teams, Guidance,
-- Follows, Notification Preferences, Contact Messages) + RLS + Grants
-- Run this in Supabase SQL Editor after 20261211000001_help_support_phase2.sql
-- =============================================================================

BEGIN;

-- Allow authenticated students to discover campus/public peers in /network
DROP POLICY IF EXISTS "profiles_select_own_or_staff" ON public.profiles;
CREATE POLICY "profiles_select_own_or_staff"
  ON public.profiles
  FOR SELECT
  TO authenticated
  USING (
    id = auth.uid()
    OR visibility IN ('public', 'campus')
    OR public.is_support_staff()
  );

-- -----------------------------------------------------------------------------
-- 1. Project Upvotes, Saved Bookmarks & Threaded Comments
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.project_upvotes (
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (project_id, user_id)
);

CREATE TABLE IF NOT EXISTS public.saved_projects (
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (project_id, user_id)
);

CREATE TABLE IF NOT EXISTS public.project_comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  parent_id uuid REFERENCES public.project_comments(id) ON DELETE CASCADE,
  author_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  author_name text NOT NULL,
  author_roll_number text,
  author_handle text,
  author_department_code text,
  body text NOT NULL CHECK (char_length(trim(body)) BETWEEN 1 AND 2000),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.comment_likes (
  comment_id uuid NOT NULL REFERENCES public.project_comments(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (comment_id, user_id)
);

ALTER TABLE public.project_upvotes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.saved_projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.project_comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.comment_likes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "project_upvotes_select_auth" ON public.project_upvotes;
CREATE POLICY "project_upvotes_select_auth" ON public.project_upvotes FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "project_upvotes_manage_own" ON public.project_upvotes;
CREATE POLICY "project_upvotes_manage_own" ON public.project_upvotes FOR ALL TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "saved_projects_manage_own" ON public.saved_projects;
CREATE POLICY "saved_projects_manage_own" ON public.saved_projects FOR ALL TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "project_comments_select_auth" ON public.project_comments;
CREATE POLICY "project_comments_select_auth" ON public.project_comments FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "project_comments_insert_own" ON public.project_comments;
CREATE POLICY "project_comments_insert_own" ON public.project_comments FOR INSERT TO authenticated WITH CHECK (author_id = auth.uid());
DROP POLICY IF EXISTS "project_comments_delete_own" ON public.project_comments;
CREATE POLICY "project_comments_delete_own" ON public.project_comments FOR DELETE TO authenticated USING (author_id = auth.uid());

DROP POLICY IF EXISTS "comment_likes_select_auth" ON public.comment_likes;
CREATE POLICY "comment_likes_select_auth" ON public.comment_likes FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "comment_likes_manage_own" ON public.comment_likes;
CREATE POLICY "comment_likes_manage_own" ON public.comment_likes FOR ALL TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

-- Allow project owners to manage their project_members rows
DROP POLICY IF EXISTS "project_members_manage_own" ON public.project_members;
CREATE POLICY "project_members_manage_own"
  ON public.project_members
  FOR ALL
  TO authenticated
  USING (
    EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_members.project_id AND p.owner_id = auth.uid())
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.projects p WHERE p.id = project_members.project_id AND p.owner_id = auth.uid())
  );

-- -----------------------------------------------------------------------------
-- 2. Peer Network Follows
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.peer_follows (
  follower_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  following_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (follower_id, following_id),
  CHECK (follower_id <> following_id)
);

ALTER TABLE public.peer_follows ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "peer_follows_select_involved" ON public.peer_follows;
CREATE POLICY "peer_follows_select_involved" ON public.peer_follows FOR SELECT TO authenticated USING (follower_id = auth.uid() OR following_id = auth.uid());
DROP POLICY IF EXISTS "peer_follows_manage_own" ON public.peer_follows;
CREATE POLICY "peer_follows_manage_own" ON public.peer_follows FOR ALL TO authenticated USING (follower_id = auth.uid()) WITH CHECK (follower_id = auth.uid());

-- -----------------------------------------------------------------------------
-- 3. Teams, Team Members & Team Invites
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.teams (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text NOT NULL UNIQUE,
  description text NOT NULL DEFAULT '',
  department_code text REFERENCES public.departments(code),
  created_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.team_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id uuid NOT NULL REFERENCES public.teams(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  name text NOT NULL,
  roll_number text NOT NULL DEFAULT '',
  role text NOT NULL DEFAULT 'member' CHECK (role IN ('lead', 'member')),
  role_label text NOT NULL DEFAULT 'Contributor',
  UNIQUE (team_id, user_id)
);

CREATE TABLE IF NOT EXISTS public.team_invites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id uuid NOT NULL REFERENCES public.teams(id) ON DELETE CASCADE,
  team_name text NOT NULL,
  project_id uuid REFERENCES public.projects(id) ON DELETE SET NULL,
  project_title text,
  email text NOT NULL,
  invitee_name text,
  role_label text DEFAULT 'Collaborator',
  invited_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  invited_by_name text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined', 'expired')),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '14 days'),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE OR REPLACE FUNCTION public.is_team_member(p_team_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.team_members tm
    WHERE tm.team_id = p_team_id AND tm.user_id = auth.uid()
  );
$$;

REVOKE ALL ON FUNCTION public.is_team_member(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_team_member(uuid) TO authenticated;

ALTER TABLE public.teams ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.team_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.team_invites ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "teams_select_member_or_creator" ON public.teams;
CREATE POLICY "teams_select_member_or_creator" ON public.teams FOR SELECT TO authenticated USING (created_by = auth.uid() OR public.is_team_member(id));
DROP POLICY IF EXISTS "teams_insert_own" ON public.teams;
CREATE POLICY "teams_insert_own" ON public.teams FOR INSERT TO authenticated WITH CHECK (created_by = auth.uid());

DROP POLICY IF EXISTS "team_members_select_member" ON public.team_members;
CREATE POLICY "team_members_select_member" ON public.team_members FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.is_team_member(team_id));
DROP POLICY IF EXISTS "team_members_insert_self_or_lead" ON public.team_members;
CREATE POLICY "team_members_insert_self_or_lead" ON public.team_members FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid() OR public.is_team_member(team_id));

DROP POLICY IF EXISTS "team_invites_select_involved" ON public.team_invites;
CREATE POLICY "team_invites_select_involved"
  ON public.team_invites
  FOR SELECT
  TO authenticated
  USING (
    invited_by = auth.uid()
    OR lower(email) = lower((SELECT p.email FROM public.profiles p WHERE p.id = auth.uid()))
    OR public.is_team_member(team_id)
  );
DROP POLICY IF EXISTS "team_invites_manage_involved" ON public.team_invites;
CREATE POLICY "team_invites_manage_involved"
  ON public.team_invites
  FOR ALL
  TO authenticated
  USING (
    invited_by = auth.uid()
    OR lower(email) = lower((SELECT p.email FROM public.profiles p WHERE p.id = auth.uid()))
  )
  WITH CHECK (
    invited_by = auth.uid()
    OR lower(email) = lower((SELECT p.email FROM public.profiles p WHERE p.id = auth.uid()))
  );

-- -----------------------------------------------------------------------------
-- 4. Guidance & Mentorship Requests (Distinct from Help & Support Tickets)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.guidance_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  number integer GENERATED BY DEFAULT AS IDENTITY,
  student_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  subject text NOT NULL,
  department_code text NOT NULL REFERENCES public.departments(code),
  project_id uuid REFERENCES public.projects(id) ON DELETE SET NULL,
  project_title text,
  abstract text NOT NULL,
  contact_phone text,
  repo_url text,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'pending', 'resolved', 'closed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.guidance_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  guidance_id uuid NOT NULL REFERENCES public.guidance_requests(id) ON DELETE CASCADE,
  author_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  author_name text NOT NULL,
  author_role text NOT NULL DEFAULT 'Student' CHECK (author_role IN ('Mentor', 'Admin', 'Student')),
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.guidance_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.guidance_messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "guidance_requests_own_or_staff" ON public.guidance_requests;
CREATE POLICY "guidance_requests_own_or_staff"
  ON public.guidance_requests
  FOR ALL
  TO authenticated
  USING (student_id = auth.uid() OR public.is_support_staff())
  WITH CHECK (student_id = auth.uid());

DROP POLICY IF EXISTS "guidance_messages_own_or_staff" ON public.guidance_messages;
CREATE POLICY "guidance_messages_own_or_staff"
  ON public.guidance_messages
  FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.guidance_requests g
      WHERE g.id = guidance_messages.guidance_id
        AND (g.student_id = auth.uid() OR public.is_support_staff())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.guidance_requests g
      WHERE g.id = guidance_messages.guidance_id AND g.student_id = auth.uid()
    )
  );

-- -----------------------------------------------------------------------------
-- 5. Notification Preferences & Contact Admin Messages
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.notification_preferences (
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  event_type text NOT NULL,
  label text NOT NULL,
  description text NOT NULL DEFAULT '',
  in_app boolean NOT NULL DEFAULT true,
  email boolean NOT NULL DEFAULT true,
  digest boolean NOT NULL DEFAULT false,
  PRIMARY KEY (user_id, event_type)
);

CREATE TABLE IF NOT EXISTS public.contact_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  number integer GENERATED BY DEFAULT AS IDENTITY,
  user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  name text NOT NULL,
  email text NOT NULL,
  role text NOT NULL,
  message text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.notification_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contact_messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "notification_prefs_manage_own" ON public.notification_preferences;
CREATE POLICY "notification_prefs_manage_own" ON public.notification_preferences FOR ALL TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "contact_messages_manage_own" ON public.contact_messages;
CREATE POLICY "contact_messages_manage_own" ON public.contact_messages FOR ALL TO authenticated USING (user_id = auth.uid() OR public.is_support_staff()) WITH CHECK (user_id = auth.uid());

-- -----------------------------------------------------------------------------
-- 6. Explicit Table Privileges for `authenticated`
-- -----------------------------------------------------------------------------
GRANT SELECT, INSERT, DELETE ON public.project_upvotes TO authenticated;
GRANT SELECT, INSERT, DELETE ON public.saved_projects TO authenticated;
GRANT SELECT, INSERT, DELETE ON public.project_comments TO authenticated;
GRANT SELECT, INSERT, DELETE ON public.comment_likes TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.project_members TO authenticated;
GRANT SELECT, INSERT, DELETE ON public.peer_follows TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.teams TO authenticated;
GRANT SELECT, INSERT, DELETE ON public.team_members TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.team_invites TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.guidance_requests TO authenticated;
GRANT SELECT, INSERT ON public.guidance_messages TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.notification_preferences TO authenticated;
GRANT SELECT, INSERT ON public.contact_messages TO authenticated;
GRANT UPDATE ON public.events TO authenticated;

COMMIT;
