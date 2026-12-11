-- =============================================================================
-- Build-X Phase 2: Database Cooldown Boundary & RLS Verification Tests
-- Pure PostgreSQL / Supabase SQL Editor compatible (no pgTAP extension needed)
-- Everything runs inside BEGIN ... ROLLBACK so no test rows persist.
-- =============================================================================

BEGIN;
SET LOCAL search_path TO public, extensions, auth;

DO $$
DECLARE
  v_uid uuid := '00000000-0000-4000-8000-000000000199';
  v_other_uid uuid := '00000000-0000-4000-8000-000000000101';
  v_blocked boolean;
  v_count integer;
BEGIN
  -- 0. Create isolated test student for this rolled-back transaction
  INSERT INTO auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    confirmation_token, recovery_token, email_change_token_new, email_change,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at
  )
  VALUES (
    '00000000-0000-0000-0000-000000000000',
    v_uid,
    'authenticated',
    'authenticated',
    'cooldown.test@svce.edu.in',
    crypt('BuildX2026', gen_salt('bf')),
    now(),
    '', '', '', '',
    '{"provider":"email","providers":["email"]}'::jsonb,
    '{}'::jsonb,
    now(),
    now()
  )
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.profiles (
    id, full_name, username, roll_number, email, department_code, study_year, role
  )
  VALUES (
    v_uid, 'Cooldown Test Student', 'cooldown_test', 'TEST199',
    'cooldown.test@svce.edu.in', 'CSE', 3, 'student'
  )
  ON CONFLICT (id) DO NOTHING;

  -- Test 1: No previous ticket -> creation succeeds
  PERFORM set_config('request.jwt.claim.sub', v_uid::text, true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
  PERFORM set_config(
    'request.jwt.claims',
    json_build_object('sub', v_uid::text, 'role', 'authenticated')::text,
    true
  );
  PERFORM public.create_help_support_ticket(
    'student_support', 'technical_problem', 'normal', 'CSE',
    '+91 9000000199', NULL,
    'First test ticket', 'Detailed first test ticket description.'
  );
  RAISE NOTICE 'PASS [1/8]: First ticket created with no prior history.';

  -- Test 2: 47 hours 59 minutes ago -> blocked regardless of ticket type/priority
  UPDATE public.support_tickets
  SET created_at = now() - interval '47 hours 59 minutes'
  WHERE student_id = v_uid;

  v_blocked := false;
  BEGIN
    PERFORM public.create_help_support_ticket(
      'team_request', 'team_membership_issue', 'urgent', 'CSE',
      '+91 9000000199', NULL,
      'Blocked early ticket', 'Should fail at 47h59m.'
    );
  EXCEPTION WHEN OTHERS THEN
    v_blocked := true;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'FAIL [2/8]: Expected 47h59m ticket creation to be blocked.';
  END IF;
  RAISE NOTICE 'PASS [2/8]: Second ticket at 47h 59m rejected.';

  -- Test 3: Resolved ticket within 48 hours still enforces cooldown
  UPDATE public.support_tickets
  SET status = 'resolved', created_at = now() - interval '12 hours'
  WHERE student_id = v_uid;

  v_blocked := false;
  BEGIN
    PERFORM public.create_help_support_ticket(
      'student_support', 'other', 'low', 'CSE',
      '+91 9000000199', NULL,
      'Blocked resolved cooldown', 'Should fail even after resolving prior ticket.'
    );
  EXCEPTION WHEN OTHERS THEN
    v_blocked := true;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'FAIL [3/8]: Resolved ticket should not reset 48h cooldown.';
  END IF;
  RAISE NOTICE 'PASS [3/8]: Resolved ticket within 48h still enforces cooldown.';

  -- Test 4: Exact 48-hour boundary -> allowed
  UPDATE public.support_tickets
  SET created_at = now() - interval '48 hours'
  WHERE student_id = v_uid;

  PERFORM public.create_help_support_ticket(
    'student_support', 'technical_problem', 'normal', 'CSE',
    '+91 9000000199', NULL,
    'Exact boundary ticket', 'Allowed at exactly 48 hours.'
  );
  RAISE NOTICE 'PASS [4/8]: Ticket creation succeeds at exact 48-hour boundary.';

  -- Test 5: More than 48 hours ago -> allowed
  UPDATE public.support_tickets
  SET created_at = now() - interval '49 hours'
  WHERE student_id = v_uid;

  PERFORM public.create_help_support_ticket(
    'student_support', 'technical_problem', 'normal', 'CSE',
    '+91 9000000199', NULL,
    'Post-cooldown ticket', 'Allowed after 49 hours.'
  );
  RAISE NOTICE 'PASS [5/8]: Ticket creation succeeds after 49 hours.';

  -- Test 6: Max 2 attachments trigger rejects 3rd screenshot
  v_blocked := false;
  BEGIN
    INSERT INTO public.ticket_attachments (ticket_id, uploaded_by, storage_key, file_name, mime_type, size_bytes)
    SELECT id, v_uid, 'test/k1.png', '1.png', 'image/png', 1024 FROM public.support_tickets WHERE student_id = v_uid LIMIT 1;
    INSERT INTO public.ticket_attachments (ticket_id, uploaded_by, storage_key, file_name, mime_type, size_bytes)
    SELECT id, v_uid, 'test/k2.png', '2.png', 'image/png', 1024 FROM public.support_tickets WHERE student_id = v_uid LIMIT 1;
    INSERT INTO public.ticket_attachments (ticket_id, uploaded_by, storage_key, file_name, mime_type, size_bytes)
    SELECT id, v_uid, 'test/k3.png', '3.png', 'image/png', 1024 FROM public.support_tickets WHERE student_id = v_uid LIMIT 1;
  EXCEPTION WHEN OTHERS THEN
    v_blocked := true;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'FAIL [6/8]: Trigger allowed more than 2 screenshot attachments.';
  END IF;
  RAISE NOTICE 'PASS [6/8]: Max 2 screenshot attachments trigger enforced.';

  -- Test 7 & 8: Verify RLS enforcement under `authenticated` role
  -- (PostgreSQL superuser bypasses RLS unless role is switched to `authenticated`)
  SET LOCAL ROLE authenticated;
  PERFORM set_config('request.jwt.claim.sub', v_other_uid::text, true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
  PERFORM set_config(
    'request.jwt.claims',
    json_build_object('sub', v_other_uid::text, 'role', 'authenticated')::text,
    true
  );

  SELECT count(*)::integer INTO v_count
  FROM public.ticket_messages
  WHERE ticket_id = '00000000-0000-4000-8000-000000001001'
    AND is_internal = true;

  IF v_count <> 0 THEN
    RAISE EXCEPTION 'FAIL [7/8]: Student could read internal staff note.';
  END IF;
  RAISE NOTICE 'PASS [7/8]: Internal staff notes hidden from student under RLS.';

  SELECT count(*)::integer INTO v_count
  FROM public.support_tickets
  WHERE id = '00000000-0000-4000-8000-000000001006';

  IF v_count <> 0 THEN
    RAISE EXCEPTION 'FAIL [8/8]: Student could read another student ticket.';
  END IF;
  RAISE NOTICE 'PASS [8/8]: Other students tickets hidden under RLS.';
END $$;

ROLLBACK;
