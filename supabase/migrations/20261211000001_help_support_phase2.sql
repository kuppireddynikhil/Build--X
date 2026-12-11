  -- =============================================================================
  -- Build-X Phase 2: Complete Supabase Schema, RLS Policies & 48h Cooldown RPC
  -- Run this in Supabase SQL Editor (Cloud or Local) before seeding data.
  -- =============================================================================

  BEGIN;

  CREATE EXTENSION IF NOT EXISTS pgcrypto;

  -- -----------------------------------------------------------------------------
  -- 1. Departments (publicly readable for Sign Up branch selection)
  -- -----------------------------------------------------------------------------
  CREATE TABLE IF NOT EXISTS public.departments (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    code text NOT NULL UNIQUE,
    name text NOT NULL
  );

  ALTER TABLE public.departments ENABLE ROW LEVEL SECURITY;

  DROP POLICY IF EXISTS "departments_public_read" ON public.departments;
  CREATE POLICY "departments_public_read"
    ON public.departments
    FOR SELECT
    TO anon, authenticated
    USING (true);

  -- -----------------------------------------------------------------------------
  -- 2. Profiles (1:1 with auth.users, strict @svce.edu.in domain constraint)
  -- -----------------------------------------------------------------------------
  CREATE TABLE IF NOT EXISTS public.profiles (
    id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    full_name text NOT NULL,
    username text NOT NULL UNIQUE,
    roll_number text UNIQUE,
    email text NOT NULL UNIQUE CHECK (lower(split_part(email, '@', 2)) = 'svce.edu.in'),
    department_code text REFERENCES public.departments(code),
    study_year integer CHECK (study_year BETWEEN 1 AND 4),
    graduation_year integer,
    phone text,
    bio text NOT NULL DEFAULT '',
    avatar_url text,
    github_url text NOT NULL DEFAULT '',
    linkedin_url text NOT NULL DEFAULT '',
    portfolio_url text NOT NULL DEFAULT '',
    visibility text NOT NULL DEFAULT 'campus' CHECK (visibility IN ('public', 'campus', 'private')),
    open_to_collab boolean NOT NULL DEFAULT true,
    skills text[] NOT NULL DEFAULT '{}',
    role text NOT NULL DEFAULT 'student' CHECK (role IN ('student', 'support_staff', 'admin')),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
  );

  CREATE INDEX IF NOT EXISTS idx_profiles_username_lower ON public.profiles (lower(username));

  ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

  -- SECURITY DEFINER helpers break RLS self-recursion when policies inspect role
  CREATE OR REPLACE FUNCTION public.is_support_staff()
  RETURNS boolean
  LANGUAGE sql
  STABLE
  SECURITY DEFINER
  SET search_path = public
  AS $$
    SELECT EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.role IN ('support_staff', 'admin')
    );
  $$;

  CREATE OR REPLACE FUNCTION public.current_user_role()
  RETURNS text
  LANGUAGE sql
  STABLE
  SECURITY DEFINER
  SET search_path = public
  AS $$
    SELECT p.role
    FROM public.profiles p
    WHERE p.id = auth.uid()
    LIMIT 1;
  $$;

  REVOKE ALL ON FUNCTION public.is_support_staff() FROM PUBLIC;
  GRANT EXECUTE ON FUNCTION public.is_support_staff() TO authenticated;
  REVOKE ALL ON FUNCTION public.current_user_role() FROM PUBLIC;
  GRANT EXECUTE ON FUNCTION public.current_user_role() TO authenticated;

  DROP POLICY IF EXISTS "profiles_select_own_or_staff" ON public.profiles;
  CREATE POLICY "profiles_select_own_or_staff"
    ON public.profiles
    FOR SELECT
    TO authenticated
    USING (
      id = auth.uid()
      OR public.is_support_staff()
    );

  DROP POLICY IF EXISTS "profiles_update_own" ON public.profiles;
  CREATE POLICY "profiles_update_own"
    ON public.profiles
    FOR UPDATE
    TO authenticated
    USING (id = auth.uid())
    WITH CHECK (
      id = auth.uid()
      AND role = public.current_user_role()
    );

  -- -----------------------------------------------------------------------------
  -- 3. Projects & Project Members
  -- -----------------------------------------------------------------------------
  CREATE TABLE IF NOT EXISTS public.projects (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    slug text NOT NULL UNIQUE,
    title text NOT NULL,
    tagline text NOT NULL DEFAULT '',
    problem text NOT NULL DEFAULT '',
    solution text NOT NULL DEFAULT '',
    impact text NOT NULL DEFAULT '',
    kind text NOT NULL DEFAULT 'solo' CHECK (kind IN ('solo', 'team')),
    status text NOT NULL DEFAULT 'draft'
      CHECK (status IN ('draft', 'submitted', 'under_review', 'revision_required', 'approved', 'published', 'featured', 'rejected')),
    owner_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    department_code text NOT NULL REFERENCES public.departments(code),
    academic_year_label text NOT NULL DEFAULT '2026–27',
    repo_url text,
    demo_url text,
    video_url text,
    cover_url text,
    techs text[] NOT NULL DEFAULT '{}',
    tags jsonb NOT NULL DEFAULT '[]'::jsonb,
    upvote_count integer NOT NULL DEFAULT 0,
    readiness_score integer,
    verified_by text,
    submitted_at timestamptz,
    published_at timestamptz,
    featured_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
  );

  CREATE TABLE IF NOT EXISTS public.project_members (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
    user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
    name text NOT NULL,
    roll_number text,
    handle text,
    department_code text,
    role text NOT NULL DEFAULT 'member' CHECK (role IN ('lead', 'member')),
    role_label text NOT NULL DEFAULT 'Contributor',
    UNIQUE (project_id, user_id)
  );

  ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;
  ALTER TABLE public.project_members ENABLE ROW LEVEL SECURITY;

  -- SECURITY DEFINER helper prevents mutual RLS recursion between projects and project_members
  CREATE OR REPLACE FUNCTION public.is_project_member(p_project_id uuid)
  RETURNS boolean
  LANGUAGE sql
  STABLE
  SECURITY DEFINER
  SET search_path = public
  AS $$
    SELECT EXISTS (
      SELECT 1
      FROM public.project_members pm
      WHERE pm.project_id = p_project_id
        AND pm.user_id = auth.uid()
    );
  $$;

  REVOKE ALL ON FUNCTION public.is_project_member(uuid) FROM PUBLIC;
  GRANT EXECUTE ON FUNCTION public.is_project_member(uuid) TO authenticated;

  DROP POLICY IF EXISTS "projects_select_visible_or_member" ON public.projects;
  CREATE POLICY "projects_select_visible_or_member"
    ON public.projects
    FOR SELECT
    TO authenticated
    USING (
      status IN ('published', 'featured', 'approved')
      OR owner_id = auth.uid()
      OR public.is_project_member(id)
    );

  DROP POLICY IF EXISTS "projects_insert_own" ON public.projects;
  CREATE POLICY "projects_insert_own"
    ON public.projects
    FOR INSERT
    TO authenticated
    WITH CHECK (owner_id = auth.uid());

  DROP POLICY IF EXISTS "projects_update_own" ON public.projects;
  CREATE POLICY "projects_update_own"
    ON public.projects
    FOR UPDATE
    TO authenticated
    USING (owner_id = auth.uid())
    WITH CHECK (owner_id = auth.uid());

  DROP POLICY IF EXISTS "project_members_select_visible" ON public.project_members;
  CREATE POLICY "project_members_select_visible"
    ON public.project_members
    FOR SELECT
    TO authenticated
    USING (
      user_id = auth.uid()
      OR EXISTS (
        SELECT 1 FROM public.projects p
        WHERE p.id = project_members.project_id
          AND (
            p.status IN ('published', 'featured', 'approved')
            OR p.owner_id = auth.uid()
          )
      )
    );

  -- -----------------------------------------------------------------------------
  -- 4. Events & Per-User Event Registrations
  -- -----------------------------------------------------------------------------
  CREATE TABLE IF NOT EXISTS public.events (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    slug text NOT NULL UNIQUE,
    title text NOT NULL,
    type text NOT NULL CHECK (type IN ('hackathon', 'workshop', 'demo_day', 'seminar')),
    summary text NOT NULL DEFAULT '',
    starts_at timestamptz NOT NULL,
    ends_at timestamptz NOT NULL,
    venue text,
    is_online boolean NOT NULL DEFAULT false,
    capacity integer NOT NULL DEFAULT 100,
    registered_count integer NOT NULL DEFAULT 0,
    registration_url text,
    created_at timestamptz NOT NULL DEFAULT now()
  );

  CREATE TABLE IF NOT EXISTS public.event_registrations (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    event_id uuid NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
    user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    status text NOT NULL DEFAULT 'registered' CHECK (status IN ('registered', 'waitlisted', 'cancelled')),
    ticket_code text NOT NULL UNIQUE,
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (event_id, user_id)
  );

  ALTER TABLE public.events ENABLE ROW LEVEL SECURITY;
  ALTER TABLE public.event_registrations ENABLE ROW LEVEL SECURITY;

  DROP POLICY IF EXISTS "events_select_authenticated" ON public.events;
  CREATE POLICY "events_select_authenticated"
    ON public.events
    FOR SELECT
    TO authenticated
    USING (true);

  DROP POLICY IF EXISTS "event_regs_manage_own" ON public.event_registrations;
  CREATE POLICY "event_regs_manage_own"
    ON public.event_registrations
    FOR ALL
    TO authenticated
    USING (user_id = auth.uid())
    WITH CHECK (user_id = auth.uid());

  -- -----------------------------------------------------------------------------
  -- 5. Certificates (scoped per authenticated student)
  -- -----------------------------------------------------------------------------
  CREATE TABLE IF NOT EXISTS public.certificates (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    code text NOT NULL UNIQUE,
    title text NOT NULL,
    recipient_name text NOT NULL,
    status text NOT NULL DEFAULT 'valid' CHECK (status IN ('valid', 'revoked')),
    issued_at timestamptz NOT NULL DEFAULT now(),
    event_title text,
    project_title text,
    hash text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
  );

  ALTER TABLE public.certificates ENABLE ROW LEVEL SECURITY;

  DROP POLICY IF EXISTS "certificates_select_own" ON public.certificates;
  CREATE POLICY "certificates_select_own"
    ON public.certificates
    FOR SELECT
    TO authenticated
    USING (user_id = auth.uid());

  -- -----------------------------------------------------------------------------
  -- 6. Notifications (scoped per user)
  -- -----------------------------------------------------------------------------
  CREATE TABLE IF NOT EXISTS public.notifications (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    type text NOT NULL,
    title text NOT NULL,
    body text,
    href text,
    read_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now()
  );

  ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

  DROP POLICY IF EXISTS "notifications_manage_own" ON public.notifications;
  CREATE POLICY "notifications_manage_own"
    ON public.notifications
    FOR ALL
    TO authenticated
    USING (user_id = auth.uid())
    WITH CHECK (user_id = auth.uid());

  -- -----------------------------------------------------------------------------
  -- 7. Help & Support Tickets, Messages & Private Screenshot Attachments
  -- -----------------------------------------------------------------------------
  CREATE TABLE IF NOT EXISTS public.support_tickets (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    reference_number text NOT NULL UNIQUE,
    student_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    support_channel text NOT NULL DEFAULT 'help_support' CHECK (support_channel IN ('help_support', 'guidance')),
    ticket_type text NOT NULL DEFAULT 'student_support' CHECK (ticket_type IN ('student_support', 'team_request')),
    category text NOT NULL DEFAULT 'other',
    priority text NOT NULL DEFAULT 'normal' CHECK (priority IN ('low', 'normal', 'high', 'urgent')),
    department_code text NOT NULL REFERENCES public.departments(code),
    contact_number text NOT NULL,
    project_id uuid REFERENCES public.projects(id) ON DELETE SET NULL,
    subject text NOT NULL CHECK (char_length(trim(subject)) BETWEEN 5 AND 150),
    description text NOT NULL CHECK (char_length(trim(description)) BETWEEN 10 AND 3000),
    status text NOT NULL DEFAULT 'unchecked'
      CHECK (status IN ('unchecked', 'unassigned', 'under_verification', 'in_progress', 'resolved', 'closed')),
    assigned_to uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
    is_verified boolean NOT NULL DEFAULT false,
    unread_admin_reply_count integer NOT NULL DEFAULT 0,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
  );

  CREATE INDEX IF NOT EXISTS idx_support_tickets_student_cooldown
    ON public.support_tickets (student_id, support_channel, created_at DESC);

  CREATE TABLE IF NOT EXISTS public.ticket_messages (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    ticket_id uuid NOT NULL REFERENCES public.support_tickets(id) ON DELETE CASCADE,
    author_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    author_name text NOT NULL,
    author_role text NOT NULL DEFAULT 'student' CHECK (author_role IN ('student', 'support', 'admin')),
    body text NOT NULL CHECK (char_length(trim(body)) BETWEEN 1 AND 2000),
    is_internal boolean NOT NULL DEFAULT false,
    created_at timestamptz NOT NULL DEFAULT now()
  );

  CREATE INDEX IF NOT EXISTS idx_ticket_messages_ticket_created
    ON public.ticket_messages (ticket_id, created_at ASC);

  CREATE TABLE IF NOT EXISTS public.ticket_attachments (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    ticket_id uuid NOT NULL REFERENCES public.support_tickets(id) ON DELETE CASCADE,
    uploaded_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    storage_key text NOT NULL UNIQUE,
    file_name text NOT NULL,
    mime_type text NOT NULL CHECK (mime_type IN ('image/png', 'image/jpeg', 'image/webp')),
    size_bytes integer NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 5242880),
    created_at timestamptz NOT NULL DEFAULT now()
  );

  CREATE INDEX IF NOT EXISTS idx_ticket_attachments_ticket_id
    ON public.ticket_attachments (ticket_id);

  -- Enforce max 2 attachments per ticket at the database boundary
  CREATE OR REPLACE FUNCTION public.enforce_max_two_ticket_attachments()
  RETURNS trigger
  LANGUAGE plpgsql
  AS $$
  DECLARE
    existing_count integer;
  BEGIN
    SELECT count(*) INTO existing_count
    FROM public.ticket_attachments
    WHERE ticket_id = NEW.ticket_id;

    IF existing_count >= 2 THEN
      RAISE EXCEPTION 'A support ticket can have at most 2 screenshot attachments.'
        USING ERRCODE = 'check_violation';
    END IF;

    RETURN NEW;
  END;
  $$;

  DROP TRIGGER IF EXISTS trg_max_two_ticket_attachments ON public.ticket_attachments;
  CREATE TRIGGER trg_max_two_ticket_attachments
    BEFORE INSERT ON public.ticket_attachments
    FOR EACH ROW
    EXECUTE FUNCTION public.enforce_max_two_ticket_attachments();

  ALTER TABLE public.support_tickets ENABLE ROW LEVEL SECURITY;
  ALTER TABLE public.ticket_messages ENABLE ROW LEVEL SECURITY;
  ALTER TABLE public.ticket_attachments ENABLE ROW LEVEL SECURITY;

  -- Students CANNOT directly INSERT into support_tickets (must use RPC enforcing 48h cooldown)
  DROP POLICY IF EXISTS "students_insert_own_support_tickets" ON public.support_tickets;

  DROP POLICY IF EXISTS "students_select_own_support_tickets" ON public.support_tickets;
  CREATE POLICY "students_select_own_support_tickets"
    ON public.support_tickets
    FOR SELECT
    TO authenticated
    USING (
      student_id = auth.uid()
      OR public.is_support_staff()
    );

  DROP POLICY IF EXISTS "students_update_unread_own_tickets" ON public.support_tickets;
  CREATE POLICY "students_update_unread_own_tickets"
    ON public.support_tickets
    FOR UPDATE
    TO authenticated
    USING (student_id = auth.uid())
    WITH CHECK (
      student_id = auth.uid()
      AND status = (SELECT st.status FROM public.support_tickets st WHERE st.id = support_tickets.id)
      AND assigned_to IS NOT DISTINCT FROM (SELECT st.assigned_to FROM public.support_tickets st WHERE st.id = support_tickets.id)
      AND is_verified = (SELECT st.is_verified FROM public.support_tickets st WHERE st.id = support_tickets.id)
    );

  -- Students see ONLY non-internal messages on their own tickets
  DROP POLICY IF EXISTS "students_select_visible_ticket_messages" ON public.ticket_messages;
  CREATE POLICY "students_select_visible_ticket_messages"
    ON public.ticket_messages
    FOR SELECT
    TO authenticated
    USING (
      (
        is_internal = false
        AND EXISTS (
          SELECT 1 FROM public.support_tickets st
          WHERE st.id = ticket_messages.ticket_id
            AND st.student_id = auth.uid()
        )
      )
      OR public.is_support_staff()
    );

  -- Students can reply ONLY on their own non-closed tickets, never setting is_internal=true
  DROP POLICY IF EXISTS "students_insert_reply_own_open_tickets" ON public.ticket_messages;
  CREATE POLICY "students_insert_reply_own_open_tickets"
    ON public.ticket_messages
    FOR INSERT
    TO authenticated
    WITH CHECK (
      author_id = auth.uid()
      AND author_role = 'student'
      AND is_internal = false
      AND EXISTS (
        SELECT 1 FROM public.support_tickets st
        WHERE st.id = ticket_messages.ticket_id
          AND st.student_id = auth.uid()
          AND st.status <> 'closed'
      )
    );

  DROP POLICY IF EXISTS "students_select_own_ticket_attachments" ON public.ticket_attachments;
  CREATE POLICY "students_select_own_ticket_attachments"
    ON public.ticket_attachments
    FOR SELECT
    TO authenticated
    USING (
      EXISTS (
        SELECT 1 FROM public.support_tickets st
        WHERE st.id = ticket_attachments.ticket_id
          AND st.student_id = auth.uid()
      )
      OR public.is_support_staff()
    );

  -- -----------------------------------------------------------------------------
  -- 8. Concurrency-Safe 48-Hour Cooldown RPC
  -- -----------------------------------------------------------------------------
  CREATE OR REPLACE FUNCTION public.create_help_support_ticket(
    p_ticket_type text,
    p_category text,
    p_priority text,
    p_department_code text,
    p_contact_number text,
    p_project_id uuid,
    p_subject text,
    p_description text,
    p_attachments jsonb DEFAULT '[]'::jsonb
  )
  RETURNS public.support_tickets
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path = public
  AS $$
  DECLARE
    v_user_id uuid := auth.uid();
    v_profile public.profiles;
    v_last_created timestamptz;
    v_next_eligible timestamptz;
    v_ticket public.support_tickets;
    v_ref text;
    v_att jsonb;
  BEGIN
    IF v_user_id IS NULL THEN
      RAISE EXCEPTION 'Authentication required.' USING ERRCODE = 'insufficient_privilege';
    END IF;

    -- Per-user transaction advisory lock prevents concurrent race submissions
    PERFORM pg_advisory_xact_lock(hashtext('help_support_cooldown:' || v_user_id::text));

    SELECT * INTO v_profile FROM public.profiles WHERE id = v_user_id;
    IF v_profile.id IS NULL THEN
      RAISE EXCEPTION 'Student profile not found.' USING ERRCODE = 'invalid_parameter_value';
    END IF;

    IF p_ticket_type NOT IN ('student_support', 'team_request') THEN
      RAISE EXCEPTION 'Invalid ticket type.' USING ERRCODE = 'invalid_parameter_value';
    END IF;

    IF p_priority NOT IN ('low', 'normal', 'high', 'urgent') THEN
      RAISE EXCEPTION 'Invalid ticket priority.' USING ERRCODE = 'invalid_parameter_value';
    END IF;

    IF length(trim(COALESCE(p_subject, ''))) < 5 OR length(trim(p_subject)) > 150 THEN
      RAISE EXCEPTION 'Subject must be between 5 and 150 characters.' USING ERRCODE = 'invalid_parameter_value';
    END IF;

    IF length(trim(COALESCE(p_description, ''))) < 10 OR length(trim(p_description)) > 3000 THEN
      RAISE EXCEPTION 'Description must be between 10 and 3000 characters.' USING ERRCODE = 'invalid_parameter_value';
    END IF;

    IF jsonb_typeof(p_attachments) <> 'array' OR jsonb_array_length(p_attachments) > 2 THEN
      RAISE EXCEPTION 'At most 2 screenshot attachments are permitted.' USING ERRCODE = 'invalid_parameter_value';
    END IF;

    -- Rolling 48-hour cooldown check using authoritative server timestamp now()
    SELECT max(st.created_at)
    INTO v_last_created
    FROM public.support_tickets st
    WHERE st.student_id = v_user_id
      AND st.support_channel = 'help_support';

    IF v_last_created IS NOT NULL THEN
      v_next_eligible := v_last_created + interval '48 hours';
      IF now() < v_next_eligible THEN
        RAISE EXCEPTION 'COOLDOWN_ACTIVE: Next eligible ticket creation at %', v_next_eligible
          USING ERRCODE = 'raise_exception';
      END IF;
    END IF;

    -- Validate project visibility/authorization if project_id is provided
    IF p_project_id IS NOT NULL THEN
      IF NOT EXISTS (
        SELECT 1 FROM public.projects pr
        WHERE pr.id = p_project_id
          AND (
            pr.status IN ('published', 'featured', 'approved')
            OR pr.owner_id = v_user_id
            OR EXISTS (
              SELECT 1 FROM public.project_members pm
              WHERE pm.project_id = pr.id AND pm.user_id = v_user_id
            )
          )
      ) THEN
        RAISE EXCEPTION 'Selected project is not accessible.' USING ERRCODE = 'insufficient_privilege';
      END IF;
    END IF;

    v_ref := 'BX-SUP-' || to_char(now(), 'YYYYMMDD') || '-' || upper(substr(gen_random_uuid()::text, 1, 6));

    INSERT INTO public.support_tickets (
      reference_number,
      student_id,
      support_channel,
      ticket_type,
      category,
      priority,
      department_code,
      contact_number,
      project_id,
      subject,
      description,
      status,
      assigned_to,
      is_verified
    )
    VALUES (
      v_ref,
      v_user_id,
      'help_support',
      p_ticket_type,
      p_category,
      p_priority,
      p_department_code,
      trim(p_contact_number),
      p_project_id,
      trim(p_subject),
      trim(p_description),
      'unchecked',
      NULL,
      false
    )
    RETURNING * INTO v_ticket;

    INSERT INTO public.ticket_messages (
      ticket_id,
      author_id,
      author_name,
      author_role,
      body,
      is_internal
    )
    VALUES (
      v_ticket.id,
      v_user_id,
      v_profile.full_name,
      'student',
      trim(p_description),
      false
    );

    FOR v_att IN SELECT * FROM jsonb_array_elements(p_attachments)
    LOOP
      INSERT INTO public.ticket_attachments (
        ticket_id,
        uploaded_by,
        storage_key,
        file_name,
        mime_type,
        size_bytes
      )
      VALUES (
        v_ticket.id,
        v_user_id,
        v_att->>'storage_key',
        v_att->>'file_name',
        v_att->>'mime_type',
        (v_att->>'size_bytes')::integer
      );
    END LOOP;

    INSERT INTO public.notifications (user_id, type, title, body, href)
    VALUES (
      v_user_id,
      'support.ticket_created',
      'Support ticket ' || v_ref || ' submitted',
      trim(p_subject),
      '/help'
    );

    RETURN v_ticket;
  END;
  $$;

  REVOKE ALL ON FUNCTION public.create_help_support_ticket(text, text, text, text, text, uuid, text, text, jsonb) FROM PUBLIC;
  GRANT EXECUTE ON FUNCTION public.create_help_support_ticket(text, text, text, text, text, uuid, text, text, jsonb) TO authenticated;

  -- -----------------------------------------------------------------------------
  -- 9. Private Storage Bucket for Support Screenshots
  -- -----------------------------------------------------------------------------
  INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  VALUES (
    'support-attachments',
    'support-attachments',
    false,
    5242880,
    ARRAY['image/png', 'image/jpeg', 'image/webp']
  )
  ON CONFLICT (id) DO NOTHING;

  DROP POLICY IF EXISTS "support_attachments_upload_own" ON storage.objects;
  CREATE POLICY "support_attachments_upload_own"
    ON storage.objects
    FOR INSERT
    TO authenticated
    WITH CHECK (
      bucket_id = 'support-attachments'
      AND (storage.foldername(name))[1] = auth.uid()::text
    );

  DROP POLICY IF EXISTS "support_attachments_read_own" ON storage.objects;
  CREATE POLICY "support_attachments_read_own"
    ON storage.objects
    FOR SELECT
    TO authenticated
    USING (
      bucket_id = 'support-attachments'
      AND (
        (storage.foldername(name))[1] = auth.uid()::text
        OR public.is_support_staff()
      )
    );

  -- -----------------------------------------------------------------------------
  -- 10. Campus Organizations, Team Roster (Leads / Domain / Tech Support / Members) & Events
  -- -----------------------------------------------------------------------------
  CREATE TABLE IF NOT EXISTS public.organizations (
    id text PRIMARY KEY,
    slug text NOT NULL UNIQUE,
    name text NOT NULL,
    logo text NOT NULL,
    cover_image text NOT NULL,
    category text NOT NULL,
    short_description text NOT NULL,
    description text NOT NULL,
    objectives text[] NOT NULL DEFAULT '{}',
    activities text[] NOT NULL DEFAULT '{}',
    head_name text NOT NULL,
    head_email text NOT NULL,
    head_linkedin_url text NOT NULL,
    member_count integer NOT NULL DEFAULT 0,
    status text NOT NULL DEFAULT 'approved' CHECK (status IN ('approved', 'pending', 'draft')),
    created_at timestamptz NOT NULL DEFAULT now()
  );

  CREATE TABLE IF NOT EXISTS public.organization_members (
    id text PRIMARY KEY,
    organization_id text NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
    name text NOT NULL,
    role text NOT NULL CHECK (role IN ('lead', 'domain_lead', 'tech_support', 'member')),
    role_title text NOT NULL,
    email text NOT NULL,
    linkedin_url text NOT NULL,
    display_order integer NOT NULL DEFAULT 0
  );

  CREATE INDEX IF NOT EXISTS idx_organization_members_org
    ON public.organization_members (organization_id, display_order);

  CREATE TABLE IF NOT EXISTS public.organization_events (
    id text PRIMARY KEY,
    organization_id text NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
    title text NOT NULL,
    description text NOT NULL,
    image text,
    event_date date NOT NULL,
    event_time text NOT NULL,
    venue text NOT NULL,
    status text NOT NULL DEFAULT 'upcoming' CHECK (status IN ('upcoming', 'completed'))
  );

  ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;
  ALTER TABLE public.organization_members ENABLE ROW LEVEL SECURITY;
  ALTER TABLE public.organization_events ENABLE ROW LEVEL SECURITY;

  DROP POLICY IF EXISTS "organizations_public_read_approved" ON public.organizations;
  CREATE POLICY "organizations_public_read_approved"
    ON public.organizations
    FOR SELECT
    TO anon, authenticated
    USING (status = 'approved');

  DROP POLICY IF EXISTS "organization_members_public_read" ON public.organization_members;
  CREATE POLICY "organization_members_public_read"
    ON public.organization_members
    FOR SELECT
    TO anon, authenticated
    USING (
      EXISTS (
        SELECT 1 FROM public.organizations o
        WHERE o.id = organization_members.organization_id
          AND o.status = 'approved'
      )
    );

  DROP POLICY IF EXISTS "organization_events_public_read" ON public.organization_events;
  CREATE POLICY "organization_events_public_read"
    ON public.organization_events
    FOR SELECT
    TO anon, authenticated
    USING (
      EXISTS (
        SELECT 1 FROM public.organizations o
        WHERE o.id = organization_events.organization_id
          AND o.status = 'approved'
      )
    );

  -- -----------------------------------------------------------------------------
  -- 11. Explicit Table Privileges for Supabase `anon` and `authenticated` Roles
  -- (Required when creating tables via Supabase Dashboard SQL Editor)
  -- -----------------------------------------------------------------------------
  GRANT USAGE ON SCHEMA public TO anon, authenticated;

  GRANT SELECT ON public.departments TO anon, authenticated;
  GRANT SELECT ON public.organizations TO anon, authenticated;
  GRANT SELECT ON public.organization_members TO anon, authenticated;
  GRANT SELECT ON public.organization_events TO anon, authenticated;

  GRANT SELECT, UPDATE ON public.profiles TO authenticated;
  GRANT SELECT, INSERT, UPDATE ON public.projects TO authenticated;
  GRANT SELECT ON public.project_members TO authenticated;
  GRANT SELECT ON public.events TO authenticated;
  GRANT SELECT, INSERT, UPDATE, DELETE ON public.event_registrations TO authenticated;
  GRANT SELECT ON public.certificates TO authenticated;
  GRANT SELECT, INSERT, UPDATE, DELETE ON public.notifications TO authenticated;
  -- Note: students do NOT have INSERT on support_tickets; creation goes through create_help_support_ticket()
  GRANT SELECT, UPDATE ON public.support_tickets TO authenticated;
  GRANT SELECT, INSERT ON public.ticket_messages TO authenticated;
  GRANT SELECT ON public.ticket_attachments TO authenticated;

  COMMIT;
