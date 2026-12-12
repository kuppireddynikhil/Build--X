-- =============================================================================
-- Build-X Phase 2: Complete Supabase Sample Data Seed (SQL Editor Compatible)
-- =============================================================================
-- Safe & repeatable: creates Auth users in `auth.users` & `auth.identities`
-- with password `BuildX2026`, then seeds departments, profiles, projects,
-- project_members, events, event_registrations, certificates, notifications,
-- support_tickets, ticket_messages, organizations, organization_members, and
-- organization_events.
-- =============================================================================

BEGIN;

-- Ensure pgcrypto functions (`crypt`, `gen_salt`) are accessible in both
-- Supabase Cloud (`extensions` schema) and local PostgreSQL (`public` schema).
SET LOCAL search_path TO public, extensions, auth;

-- -----------------------------------------------------------------------------
-- 0. Supabase Auth Users & Identities (Password for all test users: BuildX2026)
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  v_pw_hash text := crypt('BuildX2026', gen_salt('bf'));
  v_user record;
BEGIN
  FOR v_user IN
    SELECT * FROM (
      VALUES
        (
          '00000000-0000-4000-8000-000000000101'::uuid,
          'demo.student.one@svce.edu.in',
          '{"full_name":"Demo Student One","username":"demo_student_one","roll_number":"DEMO001","department_code":"CSE","study_year":3}'::jsonb
        ),
        (
          '00000000-0000-4000-8000-000000000102'::uuid,
          'demo.student.two@svce.edu.in',
          '{"full_name":"Demo Student Two","username":"demo_student_two","roll_number":"DEMO002","department_code":"CSM","study_year":2}'::jsonb
        ),
        (
          '00000000-0000-4000-8000-000000000103'::uuid,
          'demo.student.three@svce.edu.in',
          '{"full_name":"Demo Student Three","username":"demo_student_three","roll_number":"DEMO003","department_code":"ECE","study_year":4}'::jsonb
        ),
        (
          '00000000-0000-4000-8000-000000000901'::uuid,
          'demo.support.admin@svce.edu.in',
          '{"full_name":"Demo Support Admin","username":"demo_support_admin","department_code":"CSE"}'::jsonb
        )
    ) AS t(id, email, meta)
  LOOP
    INSERT INTO auth.users (
      instance_id,
      id,
      aud,
      role,
      email,
      encrypted_password,
      email_confirmed_at,
      confirmation_token,
      recovery_token,
      email_change_token_new,
      email_change,
      raw_app_meta_data,
      raw_user_meta_data,
      created_at,
      updated_at
    )
    SELECT
      '00000000-0000-0000-0000-000000000000'::uuid,
      v_user.id,
      'authenticated',
      'authenticated',
      v_user.email,
      v_pw_hash,
      NOW(),
      '',
      '',
      '',
      '',
      '{"provider":"email","providers":["email"]}'::jsonb,
      v_user.meta,
      NOW(),
      NOW()
    WHERE NOT EXISTS (
      SELECT 1 FROM auth.users u
      WHERE u.id = v_user.id OR lower(u.email) = lower(v_user.email)
    );

    INSERT INTO auth.identities (
      id,
      user_id,
      provider_id,
      identity_data,
      provider,
      last_sign_in_at,
      created_at,
      updated_at
    )
    SELECT
      v_user.id,
      v_user.id,
      v_user.id::text,
      jsonb_build_object(
        'sub', v_user.id::text,
        'email', v_user.email,
        'email_verified', true,
        'phone_verified', false
      ),
      'email',
      NOW(),
      NOW(),
      NOW()
    WHERE EXISTS (SELECT 1 FROM auth.users u WHERE u.id = v_user.id)
      AND NOT EXISTS (
        SELECT 1 FROM auth.identities i
        WHERE i.user_id = v_user.id AND i.provider = 'email'
      );
  END LOOP;
END $$;

-- 1. Departments
INSERT INTO public.departments (code, name)
VALUES
  ('CSE', 'Computer Science and Engineering'),
  ('CSM', 'Computer Science and Engineering (AI & ML)'),
  ('IT', 'Information Technology'),
  ('ECE', 'Electronics and Communication Engineering'),
  ('AIDS', 'Artificial Intelligence and Data Science'),
  ('EEE', 'Electrical and Electronics Engineering'),
  ('MECH', 'Mechanical Engineering')
ON CONFLICT (code) DO NOTHING;

-- 2. Profiles (3 Students + 1 Support Admin)
INSERT INTO public.profiles (
  id, full_name, username, roll_number, email, department_code, study_year,
  graduation_year, phone, bio, github_url, linkedin_url, portfolio_url, skills, role
)
VALUES
  (
    '00000000-0000-4000-8000-000000000101',
    'Demo Student One',
    'demo_student_one',
    'DEMO001',
    'demo.student.one@svce.edu.in',
    'CSE',
    3,
    2027,
    '+91 9000000101',
    'Full-stack builder working on Smart Campus Assistant and RAG systems.',
    'https://github.com/demo-student-one',
    'https://www.linkedin.com/in/demo-student-one',
    'https://demo1.buildxsvce.me',
    ARRAY['React', 'Next.js', 'TypeScript', 'Python'],
    'student'
  ),
  (
    '00000000-0000-4000-8000-000000000102',
    'Demo Student Two',
    'demo_student_two',
    'DEMO002',
    'demo.student.two@svce.edu.in',
    'CSM',
    2,
    2028,
    '+91 9000000102',
    'AI & ML student building campus mobility and smart scheduling tools.',
    'https://github.com/demo-student-two',
    'https://www.linkedin.com/in/demo-student-two',
    'https://demo2.buildxsvce.me',
    ARRAY['Python', 'Machine Learning', 'Flutter'],
    'student'
  ),
  (
    '00000000-0000-4000-8000-000000000103',
    'Demo Student Three',
    'demo_student_three',
    'DEMO003',
    'demo.student.three@svce.edu.in',
    'ECE',
    4,
    2026,
    '+91 9000000103',
    'Embedded systems & IoT engineer focused on campus energy telemetry.',
    'https://github.com/demo-student-three',
    'https://www.linkedin.com/in/demo-student-three',
    'https://demo3.buildxsvce.me',
    ARRAY['IoT', 'Embedded C', 'Postgres'],
    'student'
  ),
  (
    '00000000-0000-4000-8000-000000000901',
    'Demo Support Admin',
    'demo_support_admin',
    NULL,
    'demo.support.admin@svce.edu.in',
    'CSE',
    NULL,
    NULL,
    '+91 9000000901',
    'Build-X Campus Support Team reviewer.',
    '',
    '',
    '',
    ARRAY['Support'],
    'support_staff'
  )
ON CONFLICT (id) DO NOTHING;

-- 3. Projects & Project Members
INSERT INTO public.projects (
  id, slug, title, tagline, problem, solution, impact, kind, status,
  owner_id, department_code, academic_year_label, repo_url, demo_url, cover_url, techs, tags,
  upvote_count, readiness_score, verified_by, published_at
)
VALUES
  (
    '00000000-0000-4000-8000-000000000201',
    'smart-campus-assistant',
    'Smart Campus Assistant',
    'AI-powered academic and campus navigation assistant for SVCE students.',
    'Students spend hours looking up lab schedules and syllabus updates.',
    'Citation-grounded conversational search built with Next.js and FastAPI.',
    'Adopted by 300+ first-year students.',
    'team',
    'published',
    '00000000-0000-4000-8000-000000000101',
    'CSE',
    '2026–27',
    'https://github.com/buildx-svce/smart-campus-assistant',
    'https://campusassist.buildxsvce.me',
    '/images/covers/ai.svg',
    ARRAY['Next.js', 'Python', 'FastAPI'],
    '[{"name":"AI/ML","slug":"ai-ml","kind":"category"}]'::jsonb,
    84,
    95,
    'Demo Support Admin',
    NOW() - interval '10 days'
  ),
  (
    '00000000-0000-4000-8000-000000000202',
    'ai-attendance-system',
    'AI Attendance System',
    'Computer-vision classroom attendance verification prototype (unpublished draft).',
    'Manual roll calls consume lecture time.',
    'Privacy-preserving edge inference dashboard.',
    'In active development.',
    'solo',
    'draft',
    '00000000-0000-4000-8000-000000000101',
    'CSM',
    '2026–27',
    'https://github.com/buildx-svce/ai-attendance-system',
    NULL,
    '/images/covers/code.svg',
    ARRAY['PyTorch', 'FastAPI'],
    '[{"name":"AI/ML","slug":"ai-ml","kind":"category"}]'::jsonb,
    0,
    NULL,
    NULL,
    NULL
  ),
  (
    '00000000-0000-4000-8000-000000000203',
    'iot-energy-monitor',
    'IoT Energy Monitor',
    'Campus laboratory power telemetry node with threshold alerts.',
    'Lab equipment idle power draw lacks visibility.',
    'ESP32 telemetry nodes reporting watt-hour usage in real time.',
    'Cut overnight lab standby consumption by 18%.',
    'team',
    'published',
    '00000000-0000-4000-8000-000000000103',
    'ECE',
    '2026–27',
    'https://github.com/buildx-svce/iot-energy-monitor',
    'https://greengrid.buildxsvce.me',
    '/images/covers/drone.svg',
    ARRAY['ESP32', 'Postgres'],
    '[{"name":"IoT","slug":"iot","kind":"category"}]'::jsonb,
    62,
    91,
    'Demo Support Admin',
    NOW() - interval '14 days'
  ),
  (
    '00000000-0000-4000-8000-000000000204',
    'campus-bus-tracker',
    'Campus Shuttle & Bus Tracker',
    'Live GPS bus arrival estimator across Tirupati & SVCE campus stops.',
    'Students miss morning shuttles without live ETA updates.',
    'Flutter commuter app backed by lightweight MQTT telemetry.',
    'Serves 500+ daily commuters.',
    'team',
    'featured',
    '00000000-0000-4000-8000-000000000102',
    'CSM',
    '2026–27',
    'https://github.com/buildx-svce/campus-bus-tracker',
    'https://shuttle.buildxsvce.me',
    '/images/covers/code.svg',
    ARRAY['Flutter', 'Python', 'Postgres'],
    '[{"name":"Web & Cloud","slug":"web-cloud","kind":"category"}]'::jsonb,
    112,
    97,
    'Demo Support Admin',
    NOW() - interval '6 days'
  ),
  (
    '00000000-0000-4000-8000-000000000205',
    'mediscan-triage-assistant',
    'MediScan Campus Triage',
    'Campus health-center symptom intake and lab queue tracker.',
    'Clinic walk-ins experience long manual intake queues.',
    'HIPAA-aware structured intake portal with instant doctor summaries.',
    'Tested during SVCE Health Week.',
    'solo',
    'under_review',
    '00000000-0000-4000-8000-000000000102',
    'CSM',
    '2026–27',
    'https://github.com/buildx-svce/mediscan-triage',
    NULL,
    '/images/covers/health.svg',
    ARRAY['React', 'FastAPI'],
    '[{"name":"HealthTech","slug":"healthtech","kind":"category"}]'::jsonb,
    0,
    NULL,
    NULL,
    NULL
  )
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.project_members (
  id, project_id, user_id, name, roll_number, handle, department_code, role, role_label
)
VALUES
  ('00000000-0000-4000-8000-000000000251', '00000000-0000-4000-8000-000000000201', '00000000-0000-4000-8000-000000000101', 'Demo Student One', 'DEMO001', 'demo_student_one', 'CSE', 'lead', 'Team Lead'),
  ('00000000-0000-4000-8000-000000000252', '00000000-0000-4000-8000-000000000201', '00000000-0000-4000-8000-000000000102', 'Demo Student Two', 'DEMO002', 'demo_student_two', 'CSM', 'member', 'ML Engineer'),
  ('00000000-0000-4000-8000-000000000253', '00000000-0000-4000-8000-000000000203', '00000000-0000-4000-8000-000000000103', 'Demo Student Three', 'DEMO003', 'demo_student_three', 'ECE', 'lead', 'Hardware Lead'),
  ('00000000-0000-4000-8000-000000000254', '00000000-0000-4000-8000-000000000204', '00000000-0000-4000-8000-000000000102', 'Demo Student Two', 'DEMO002', 'demo_student_two', 'CSM', 'lead', 'Team Lead')
ON CONFLICT (id) DO NOTHING;

-- 4. Events & Per-User Event Registrations
INSERT INTO public.events (
  id, slug, title, type, summary, starts_at, ends_at, venue, is_online, capacity, registered_count
)
VALUES
  (
    '00000000-0000-4000-8000-000000000301',
    'svce-winter-hackathon-2026',
    'SVCE Winter Innovation Hackathon',
    'hackathon',
    '36-hour campus build sprint focused on AI, IoT, and Sustainable Campus tooling.',
    NOW() + interval '7 days',
    NOW() + interval '9 days',
    'Innovation Center, Room 3112',
    false,
    120,
    84
  ),
  (
    '00000000-0000-4000-8000-000000000302',
    'rag-systems-workshop',
    'Production RAG & Vector Search Workshop',
    'workshop',
    'Hands-on session on indexing campus knowledge bases with Postgres pgvector.',
    NOW() + interval '12 days',
    NOW() + interval '12 days' + interval '3 hours',
    'Online (Build-X Live Stream)',
    true,
    200,
    140
  ),
  (
    '00000000-0000-4000-8000-000000000303',
    'embedded-iot-demo-day',
    'Hardware & Edge IoT Demo Day',
    'demo_day',
    'Live hardware showcase for ECE & EEE student prototypes.',
    NOW() + interval '20 days',
    NOW() + interval '20 days' + interval '5 hours',
    'Main Auditorium, SVCE',
    false,
    150,
    65
  )
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.event_registrations (id, event_id, user_id, status, ticket_code)
VALUES
  ('00000000-0000-4000-8000-000000000401', '00000000-0000-4000-8000-000000000301', '00000000-0000-4000-8000-000000000101', 'registered', 'BX-EVT-DEMO1-01'),
  ('00000000-0000-4000-8000-000000000402', '00000000-0000-4000-8000-000000000302', '00000000-0000-4000-8000-000000000101', 'registered', 'BX-EVT-DEMO1-02'),
  ('00000000-0000-4000-8000-000000000403', '00000000-0000-4000-8000-000000000301', '00000000-0000-4000-8000-000000000102', 'registered', 'BX-EVT-DEMO2-01'),
  ('00000000-0000-4000-8000-000000000404', '00000000-0000-4000-8000-000000000303', '00000000-0000-4000-8000-000000000103', 'registered', 'BX-EVT-DEMO3-01')
ON CONFLICT (id) DO NOTHING;

-- 5. Certificates (Different certificates per user)
INSERT INTO public.certificates (
  id, user_id, code, title, recipient_name, status, issued_at, event_title, project_title, hash
)
VALUES
  (
    '00000000-0000-4000-8000-000000000501',
    '00000000-0000-4000-8000-000000000101',
    'BX-2026-DEMO1A',
    'Verified Campus Builder — AI Track',
    'Demo Student One',
    'valid',
    NOW() - interval '15 days',
    'SVCE Innovation Showcase',
    'Smart Campus Assistant',
    'sha256:9f8a12c4d0e1a4b2c89d1122aabbccdd0011223344556677'
  ),
  (
    '00000000-0000-4000-8000-000000000502',
    '00000000-0000-4000-8000-000000000102',
    'BX-2026-DEMO2A',
    'Best Mobile Innovation Award',
    'Demo Student Two',
    'valid',
    NOW() - interval '8 days',
    'SVCE Mobility Challenge',
    'Campus Shuttle & Bus Tracker',
    'sha256:7b31e9a01f229c45d89e4433ccddeeff9988776655443322'
  ),
  (
    '00000000-0000-4000-8000-000000000503',
    '00000000-0000-4000-8000-000000000103',
    'BX-2026-DEMO3A',
    'Excellence in Embedded Hardware',
    'Demo Student Three',
    'valid',
    NOW() - interval '20 days',
    'Hardware & Edge IoT Demo Day',
    'IoT Energy Monitor',
    'sha256:3c44b2f801a94e12b77c556611223344aabbccddeeff0011'
  )
ON CONFLICT (id) DO NOTHING;

-- 6. Notifications (Per-user inbox)
INSERT INTO public.notifications (id, user_id, type, title, body, href, read_at, created_at)
VALUES
  (
    '00000000-0000-4000-8000-000000000601',
    '00000000-0000-4000-8000-000000000101',
    'support.reply',
    'New support reply on BX-DEMO-001',
    'Demo Support Admin replied to "Unable to upload project documentation".',
    '/help',
    NULL,
    NOW() - interval '4 hours'
  ),
  (
    '00000000-0000-4000-8000-000000000602',
    '00000000-0000-4000-8000-000000000102',
    'project.featured',
    'Campus Shuttle & Bus Tracker featured!',
    'Your project has been promoted to featured campus spotlight.',
    '/projects',
    NULL,
    NOW() - interval '2 days'
  ),
  (
    '00000000-0000-4000-8000-000000000603',
    '00000000-0000-4000-8000-000000000103',
    'certificate.issued',
    'Certificate BX-2026-DEMO3A issued',
    'Your Excellence in Embedded Hardware credential is now verifiable.',
    '/certificates',
    NOW() - interval '5 days',
    NOW() - interval '20 days'
  )
ON CONFLICT (id) DO NOTHING;

-- 7. Eight Help & Support Tickets (NOW()-relative timestamps)
INSERT INTO public.support_tickets (
  id, reference_number, student_id, support_channel, ticket_type, category,
  priority, department_code, contact_number, project_id, subject, description,
  status, assigned_to, is_verified, unread_admin_reply_count, created_at, updated_at
)
VALUES
  (
    '00000000-0000-4000-8000-000000001001',
    'BX-DEMO-001',
    '00000000-0000-4000-8000-000000000101',
    'help_support',
    'student_support',
    'project_uploading_failure',
    'high',
    'CSE',
    '+91 9000000101',
    '00000000-0000-4000-8000-000000000201',
    'Unable to upload project documentation',
    'I am unable to upload my project documentation. The upload fails after selecting the file.',
    'in_progress',
    '00000000-0000-4000-8000-000000000901',
    true,
    1,
    NOW() - interval '12 hours',
    NOW() - interval '4 hours'
  ),
  (
    '00000000-0000-4000-8000-000000001002',
    'BX-DEMO-002',
    '00000000-0000-4000-8000-000000000101',
    'help_support',
    'team_request',
    'team_membership_issue',
    'normal',
    'CSE',
    '+91 9000000101',
    NULL,
    'Request to add a new team member',
    'Please assist with adding a newly joined CSE teammate to our project team.',
    'resolved',
    '00000000-0000-4000-8000-000000000901',
    true,
    0,
    NOW() - interval '4 days',
    NOW() - interval '84 hours'
  ),
  (
    '00000000-0000-4000-8000-000000001003',
    'BX-DEMO-003',
    '00000000-0000-4000-8000-000000000101',
    'help_support',
    'student_support',
    'incorrect_project_information',
    'low',
    'CSE',
    '+91 9000000101',
    NULL,
    'Incorrect project information',
    'The academic year label on our archived project page displays the wrong term.',
    'closed',
    '00000000-0000-4000-8000-000000000901',
    true,
    0,
    NOW() - interval '8 days',
    NOW() - interval '7 days'
  ),
  (
    '00000000-0000-4000-8000-000000001004',
    'BX-DEMO-004',
    '00000000-0000-4000-8000-000000000102',
    'help_support',
    'student_support',
    'approval_question',
    'normal',
    'CSM',
    '+91 9000000102',
    NULL,
    'Project approval status clarification',
    'Could you confirm the timeline for faculty review on our latest submission?',
    'under_verification',
    '00000000-0000-4000-8000-000000000901',
    true,
    1,
    NOW() - interval '3 days',
    NOW() - interval '60 hours'
  ),
  (
    '00000000-0000-4000-8000-000000001005',
    'BX-DEMO-005',
    '00000000-0000-4000-8000-000000000102',
    'help_support',
    'student_support',
    'profile_problem',
    'high',
    'CSM',
    '+91 9000000102',
    NULL,
    'Profile details not updating',
    'My skills tags were not saving when updating my student profile.',
    'resolved',
    '00000000-0000-4000-8000-000000000901',
    true,
    0,
    NOW() - interval '7 days',
    NOW() - interval '6 days'
  ),
  (
    '00000000-0000-4000-8000-000000001006',
    'BX-DEMO-006',
    '00000000-0000-4000-8000-000000000103',
    'help_support',
    'team_request',
    'team_membership_issue',
    'normal',
    'ECE',
    '+91 9000000103',
    '00000000-0000-4000-8000-000000000203',
    'Team invitation not received',
    'My teammate sent an invite for IoT Energy Monitor, but it does not appear in my Teams inbox.',
    'unassigned',
    NULL,
    false,
    0,
    NOW() - interval '6 hours',
    NOW() - interval '6 hours'
  ),
  (
    '00000000-0000-4000-8000-000000001007',
    'BX-DEMO-007',
    '00000000-0000-4000-8000-000000000103',
    'help_support',
    'student_support',
    'file_upload_error',
    'urgent',
    'ECE',
    '+91 9000000103',
    NULL,
    'File upload error',
    'Receiving a timeout when attaching PNG circuit diagrams.',
    'resolved',
    '00000000-0000-4000-8000-000000000901',
    true,
    0,
    NOW() - interval '4 days',
    NOW() - interval '80 hours'
  ),
  (
    '00000000-0000-4000-8000-000000001008',
    'BX-DEMO-008',
    '00000000-0000-4000-8000-000000000103',
    'help_support',
    'student_support',
    'technical_problem',
    'normal',
    'ECE',
    '+91 9000000103',
    '00000000-0000-4000-8000-000000000203',
    'Unable to access project details',
    'Opening the IoT Energy Monitor detail view showed an authorization warning.',
    'closed',
    '00000000-0000-4000-8000-000000000901',
    true,
    0,
    NOW() - interval '9 days',
    NOW() - interval '8 days'
  )
ON CONFLICT (id) DO NOTHING;

-- 8. Ticket Messages
INSERT INTO public.ticket_messages (id, ticket_id, author_id, author_name, author_role, body, is_internal, created_at)
VALUES
  (
    '00000000-0000-4000-8000-000000002001',
    '00000000-0000-4000-8000-000000001001',
    '00000000-0000-4000-8000-000000000101',
    'Demo Student One',
    'student',
    'I am unable to upload my project documentation. The upload fails after selecting the file.',
    false,
    NOW() - interval '12 hours'
  ),
  (
    '00000000-0000-4000-8000-000000002002',
    '00000000-0000-4000-8000-000000001001',
    '00000000-0000-4000-8000-000000000901',
    'Demo Support Admin',
    'support',
    'Please confirm the file format and size of your document.',
    false,
    NOW() - interval '10 hours'
  ),
  (
    '00000000-0000-4000-8000-000000002003',
    '00000000-0000-4000-8000-000000001001',
    '00000000-0000-4000-8000-000000000101',
    'Demo Student One',
    'student',
    'The document is a PDF file and its size is approximately 2 MB.',
    false,
    NOW() - interval '8 hours'
  ),
  (
    '00000000-0000-4000-8000-000000002004',
    '00000000-0000-4000-8000-000000001001',
    '00000000-0000-4000-8000-000000000901',
    'Demo Support Admin',
    'support',
    'Thank you. Our technical team is investigating the issue.',
    false,
    NOW() - interval '4 hours'
  ),
  (
    '00000000-0000-4000-8000-000000002005',
    '00000000-0000-4000-8000-000000001001',
    '00000000-0000-4000-8000-000000000901',
    'Demo Support Admin',
    'admin',
    '[INTERNAL STAFF NOTE] Check R2 presigned MIME policy on student-docs bucket.',
    true,
    NOW() - interval '3 hours'
  ),
  (
    '00000000-0000-4000-8000-000000002006',
    '00000000-0000-4000-8000-000000001002',
    '00000000-0000-4000-8000-000000000101',
    'Demo Student One',
    'student',
    'Please assist with adding a newly joined CSE teammate to our project team.',
    false,
    NOW() - interval '4 days'
  ),
  (
    '00000000-0000-4000-8000-000000002007',
    '00000000-0000-4000-8000-000000001002',
    '00000000-0000-4000-8000-000000000901',
    'Demo Support Admin',
    'support',
    'Your team membership request has been processed successfully.',
    false,
    NOW() - interval '84 hours'
  ),
  (
    '00000000-0000-4000-8000-000000002008',
    '00000000-0000-4000-8000-000000001003',
    '00000000-0000-4000-8000-000000000101',
    'Demo Student One',
    'student',
    'The academic year label on our archived project page displays the wrong term.',
    false,
    NOW() - interval '8 days'
  ),
  (
    '00000000-0000-4000-8000-000000002009',
    '00000000-0000-4000-8000-000000001003',
    '00000000-0000-4000-8000-000000000901',
    'Demo Support Admin',
    'support',
    'The project information has been corrected.',
    false,
    NOW() - interval '7 days'
  ),
  (
    '00000000-0000-4000-8000-000000002010',
    '00000000-0000-4000-8000-000000001004',
    '00000000-0000-4000-8000-000000000102',
    'Demo Student Two',
    'student',
    'Could you confirm the timeline for faculty review on our latest submission?',
    false,
    NOW() - interval '3 days'
  ),
  (
    '00000000-0000-4000-8000-000000002011',
    '00000000-0000-4000-8000-000000001004',
    '00000000-0000-4000-8000-000000000901',
    'Demo Support Admin',
    'support',
    'Your project is currently being reviewed.',
    false,
    NOW() - interval '60 hours'
  ),
  (
    '00000000-0000-4000-8000-000000002012',
    '00000000-0000-4000-8000-000000001005',
    '00000000-0000-4000-8000-000000000102',
    'Demo Student Two',
    'student',
    'My skills tags were not saving when updating my student profile.',
    false,
    NOW() - interval '7 days'
  ),
  (
    '00000000-0000-4000-8000-000000002013',
    '00000000-0000-4000-8000-000000001005',
    '00000000-0000-4000-8000-000000000901',
    'Demo Support Admin',
    'support',
    'Please refresh your profile. The issue has been resolved.',
    false,
    NOW() - interval '6 days'
  ),
  (
    '00000000-0000-4000-8000-000000002014',
    '00000000-0000-4000-8000-000000001006',
    '00000000-0000-4000-8000-000000000103',
    'Demo Student Three',
    'student',
    'My teammate sent an invite for IoT Energy Monitor, but it does not appear in my Teams inbox.',
    false,
    NOW() - interval '6 hours'
  ),
  (
    '00000000-0000-4000-8000-000000002015',
    '00000000-0000-4000-8000-000000001007',
    '00000000-0000-4000-8000-000000000103',
    'Demo Student Three',
    'student',
    'Receiving a timeout when attaching PNG circuit diagrams.',
    false,
    NOW() - interval '4 days'
  ),
  (
    '00000000-0000-4000-8000-000000002016',
    '00000000-0000-4000-8000-000000001007',
    '00000000-0000-4000-8000-000000000901',
    'Demo Support Admin',
    'support',
    'The upload service is now functioning normally.',
    false,
    NOW() - interval '80 hours'
  ),
  (
    '00000000-0000-4000-8000-000000002017',
    '00000000-0000-4000-8000-000000001008',
    '00000000-0000-4000-8000-000000000103',
    'Demo Student Three',
    'student',
    'Opening the IoT Energy Monitor detail view showed an authorization warning.',
    false,
    NOW() - interval '9 days'
  ),
  (
    '00000000-0000-4000-8000-000000002018',
    '00000000-0000-4000-8000-000000001008',
    '00000000-0000-4000-8000-000000000901',
    'Demo Support Admin',
    'support',
    'Your project access has been restored.',
    false,
    NOW() - interval '8 days'
  )
ON CONFLICT (id) DO NOTHING;

-- 9. Campus Organizations, Leads, Domain Leads, Technical Support, Members & Events
INSERT INTO public.organizations (
  id, slug, name, logo, cover_image, category, short_description, description,
  objectives, activities, head_name, head_email, head_linkedin_url, member_count, status
)
VALUES
  (
    'org-robotics',
    'svce-robotics-club',
    'SVCE Robotics Club',
    '/images/covers/drone.svg',
    '/images/campus-hero.png',
    'Technical',
    'Build autonomous robots, compete, and innovate across interdisciplinary teams.',
    'SVCE Robotics Club brings students together to design, prototype, and demonstrate practical robotics systems. Members work with embedded systems, computer vision, CAD, and machine learning.',
    ARRAY['Create hands-on learning opportunities', 'Represent SVCE in national robotics competitions', 'Build responsible, accessible automation'],
    ARRAY['Robot design sprints', 'Arduino and ROS workshops', 'Drone demonstrations', 'Inter-college competitions'],
    'Arjun Ramesh',
    'arjun.ramesh@svce.edu.in',
    'https://www.linkedin.com/in/arjun-ramesh',
    86,
    'approved'
  ),
  (
    'org-cultural',
    'aarambh-cultural-society',
    'Aarambh Cultural Society',
    '/images/covers/health.svg',
    '/images/campus-hero.png',
    'Cultural',
    'A home for music, theatre, dance, festivals, and campus celebrations.',
    'Aarambh celebrates the rich cultural diversity of the campus through performances, festivals, workshops, and community events.',
    ARRAY['Promote inclusive cultural expression', 'Organize annual cultural festivals', 'Support emerging student artists'],
    ARRAY['Music and dance rehearsals', 'Street theatre', 'Festival production', 'Open mic nights'],
    'Meera Nair',
    'meera.nair@svce.edu.in',
    'https://www.linkedin.com/in/meera-nair',
    124,
    'approved'
  ),
  (
    'org-enterprise',
    'entrepreneurship-cell',
    'Entrepreneurship Cell',
    '/images/covers/ai.svg',
    '/images/campus-hero.png',
    'Entrepreneurship',
    'Turn student ideas into validated startups with mentorship and pitch practice.',
    'The Entrepreneurship Cell helps students explore founding, validate customer problems, and communicate investable ideas.',
    ARRAY['Develop founder skills', 'Connect ideas with mentors', 'Create an inclusive campus startup network'],
    ARRAY['Startup Saturdays', 'Pitch decks', 'Founder talks', 'Prototype showcases'],
    'Rohan Das',
    'rohan.das@svce.edu.in',
    'https://www.linkedin.com/in/rohan-das',
    72,
    'approved'
  ),
  (
    'org-photo',
    'shutter-society',
    'Shutter Society',
    '/images/covers/code.svg',
    '/images/campus-hero.png',
    'Arts and Photography',
    'Explore visual storytelling through photography, film, and design.',
    'Shutter Society is a creative community for photography walks, editorial projects, short films, and visual art exhibitions.',
    ARRAY['Build visual literacy', 'Document campus life', 'Host public exhibitions'],
    ARRAY['Photo walks', 'Editing labs', 'Documentary projects', 'Art exhibitions'],
    'Ishita Rao',
    'ishita.rao@svce.edu.in',
    'https://www.linkedin.com/in/ishita-rao',
    58,
    'approved'
  ),
  (
    'org-service',
    'nirmaan-social-service',
    'Nirmaan Social Service',
    '/images/covers/security.svg',
    '/images/campus-hero.png',
    'Social Service',
    'Student-led service initiatives for education, sustainability, and the community.',
    'Nirmaan organizes sustained outreach projects with local communities, NGOs, and campus sustainability teams.',
    ARRAY['Create measurable social impact', 'Build civic responsibility', 'Partner with community organizations'],
    ARRAY['Learning drives', 'Clean-campus campaigns', 'Blood donation support', 'Community technology clinics'],
    'Aarav Sharma',
    'aarav.sharma@svce.edu.in',
    'https://www.linkedin.com/in/aarav-sharma',
    103,
    'approved'
  ),
  (
    'org-sports',
    'svce-sports-collective',
    'SVCE Sports Collective',
    '/images/covers/health.svg',
    '/images/campus-hero.png',
    'Sports',
    'Competitive and recreational sport for every SVCE student.',
    'The Sports Collective coordinates training, tournaments, wellness sessions, and interdepartmental competitions.',
    ARRAY['Encourage participation', 'Develop competitive teams', 'Promote well-being'],
    ARRAY['Interdepartment tournaments', 'Fitness clinics', 'Cricket and football leagues', 'Marathons'],
    'Meera Nair',
    'meera.nair@svce.edu.in',
    'https://www.linkedin.com/in/meera-nair',
    141,
    'approved'
  )
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.organization_members (
  id, organization_id, name, role, role_title, email, linkedin_url, display_order
)
VALUES
  -- SVCE Robotics Club (1 Lead, 3 Domain Leads, 1 Technical Support Lead, 5 Members)
  ('robotics-lead-1', 'org-robotics', 'Arjun Ramesh', 'lead', 'Club Lead', 'arjun.ramesh@svce.edu.in', 'https://www.linkedin.com/in/arjun-ramesh', 1),
  ('robotics-domain-1', 'org-robotics', 'Karthikeya Reddy', 'domain_lead', 'Embedded & Firmware Domain Lead', 'karthikeya.reddy@svce.edu.in', 'https://www.linkedin.com/in/karthikeya-reddy', 2),
  ('robotics-domain-2', 'org-robotics', 'Sneha Varma', 'domain_lead', 'AI & Computer Vision Domain Lead', 'sneha.varma@svce.edu.in', 'https://www.linkedin.com/in/sneha-varma', 3),
  ('robotics-domain-3', 'org-robotics', 'Pranav Kulkarni', 'domain_lead', 'Mechanical & CAD Domain Lead', 'pranav.kulkarni@svce.edu.in', 'https://www.linkedin.com/in/pranav-kulkarni', 4),
  ('robotics-tech-1', 'org-robotics', 'Divya Krishnan', 'tech_support', 'Technical Support Lead', 'divya.krishnan@svce.edu.in', 'https://www.linkedin.com/in/divya-krishnan', 5),
  ('robotics-member-1', 'org-robotics', 'Harsha Vardhan', 'member', 'ROS2 Navigation Member', 'harsha.vardhan@svce.edu.in', 'https://www.linkedin.com/in/harsha-vardhan', 6),
  ('robotics-member-2', 'org-robotics', 'Ananya Sharma', 'member', 'Sensor Fusion Member', 'ananya.sharma@svce.edu.in', 'https://www.linkedin.com/in/ananya-sharma', 7),
  ('robotics-member-3', 'org-robotics', 'Siddharth Rao', 'member', 'PCB Prototyping Member', 'siddharth.rao@svce.edu.in', 'https://www.linkedin.com/in/siddharth-rao', 8),
  ('robotics-member-4', 'org-robotics', 'Keerthana Iyer', 'member', 'Drone Telemetry Member', 'keerthana.iyer@svce.edu.in', 'https://www.linkedin.com/in/keerthana-iyer', 9),
  ('robotics-member-5', 'org-robotics', 'Vikram Aditya', 'member', 'Control Systems Member', 'vikram.aditya@svce.edu.in', 'https://www.linkedin.com/in/vikram-aditya', 10),

  -- Aarambh Cultural Society
  ('cultural-lead-1', 'org-cultural', 'Meera Nair', 'lead', 'Society Lead', 'meera.nair@svce.edu.in', 'https://www.linkedin.com/in/meera-nair', 1),
  ('cultural-domain-1', 'org-cultural', 'Riya Menon', 'domain_lead', 'Music & Vocals Domain Lead', 'riya.menon@svce.edu.in', 'https://www.linkedin.com/in/riya-menon', 2),
  ('cultural-domain-2', 'org-cultural', 'Aditya Joshi', 'domain_lead', 'Theatre & Drama Domain Lead', 'aditya.joshi@svce.edu.in', 'https://www.linkedin.com/in/aditya-joshi', 3),
  ('cultural-domain-3', 'org-cultural', 'Tanvi Deshmukh', 'domain_lead', 'Dance & Choreography Domain Lead', 'tanvi.deshmukh@svce.edu.in', 'https://www.linkedin.com/in/tanvi-deshmukh', 4),
  ('cultural-tech-1', 'org-cultural', 'Nikhil Varma', 'tech_support', 'Stage & Audio Technical Support Lead', 'nikhil.varma@svce.edu.in', 'https://www.linkedin.com/in/nikhil-varma', 5),
  ('cultural-member-1', 'org-cultural', 'Pooja Hegde', 'member', 'Club Member', 'pooja.hegde@svce.edu.in', 'https://www.linkedin.com/in/pooja-hegde', 6),
  ('cultural-member-2', 'org-cultural', 'Saurabh Mishra', 'member', 'Club Member', 'saurabh.mishra@svce.edu.in', 'https://www.linkedin.com/in/saurabh-mishra', 7),
  ('cultural-member-3', 'org-cultural', 'Lakshmi Priya', 'member', 'Club Member', 'lakshmi.priya@svce.edu.in', 'https://www.linkedin.com/in/lakshmi-priya', 8),
  ('cultural-member-4', 'org-cultural', 'VarunTeja K', 'member', 'Club Member', 'varunteja.k@svce.edu.in', 'https://www.linkedin.com/in/varunteja-k', 9),
  ('cultural-member-5', 'org-cultural', 'Neha Kulkarni', 'member', 'Club Member', 'neha.kulkarni@svce.edu.in', 'https://www.linkedin.com/in/neha-kulkarni', 10),

  -- Entrepreneurship Cell
  ('ecell-lead-1', 'org-enterprise', 'Rohan Das', 'lead', 'E-Cell Lead', 'rohan.das@svce.edu.in', 'https://www.linkedin.com/in/rohan-das', 1),
  ('ecell-domain-1', 'org-enterprise', 'Shruti Agarwal', 'domain_lead', 'Incubation & Mentorship Domain Lead', 'shruti.agarwal@svce.edu.in', 'https://www.linkedin.com/in/shruti-agarwal', 2),
  ('ecell-domain-2', 'org-enterprise', 'Manish Tiwari', 'domain_lead', 'Product & Pitch Domain Lead', 'manish.tiwari@svce.edu.in', 'https://www.linkedin.com/in/manish-tiwari', 3),
  ('ecell-domain-3', 'org-enterprise', 'Kavya Subramanian', 'domain_lead', 'Corporate Relations Domain Lead', 'kavya.subramanian@svce.edu.in', 'https://www.linkedin.com/in/kavya-subramanian', 4),
  ('ecell-tech-1', 'org-enterprise', 'Tarun Balaji', 'tech_support', 'Portal & Web Technical Support Lead', 'tarun.balaji@svce.edu.in', 'https://www.linkedin.com/in/tarun-balaji', 5),
  ('ecell-member-1', 'org-enterprise', 'Aishwarya N', 'member', 'Club Member', 'aishwarya.n@svce.edu.in', 'https://www.linkedin.com/in/aishwarya-n', 6),
  ('ecell-member-2', 'org-enterprise', 'Deepak Kumar', 'member', 'Club Member', 'deepak.kumar@svce.edu.in', 'https://www.linkedin.com/in/deepak-kumar', 7),
  ('ecell-member-3', 'org-enterprise', 'Nandini Bose', 'member', 'Club Member', 'nandini.bose@svce.edu.in', 'https://www.linkedin.com/in/nandini-bose', 8),
  ('ecell-member-4', 'org-enterprise', 'Gaurav Shetty', 'member', 'Club Member', 'gaurav.shetty@svce.edu.in', 'https://www.linkedin.com/in/gaurav-shetty', 9),
  ('ecell-member-5', 'org-enterprise', 'Ritika Sen', 'member', 'Club Member', 'ritika.sen@svce.edu.in', 'https://www.linkedin.com/in/ritika-sen', 10),

  -- Shutter Society
  ('photo-lead-1', 'org-photo', 'Ishita Rao', 'lead', 'Club Lead', 'ishita.rao@svce.edu.in', 'https://www.linkedin.com/in/ishita-rao', 1),
  ('photo-domain-1', 'org-photo', 'Akash Patel', 'domain_lead', 'Portrait & Street Domain Lead', 'akash.patel@svce.edu.in', 'https://www.linkedin.com/in/akash-patel', 2),
  ('photo-domain-2', 'org-photo', 'Diya Kapoor', 'domain_lead', 'Cinematography Domain Lead', 'diya.kapoor@svce.edu.in', 'https://www.linkedin.com/in/diya-kapoor', 3),
  ('photo-domain-3', 'org-photo', 'Yashwant Sai', 'domain_lead', 'Post-Processing Domain Lead', 'yashwant.sai@svce.edu.in', 'https://www.linkedin.com/in/yashwant-sai', 4),
  ('photo-tech-1', 'org-photo', 'Kiran Babu', 'tech_support', 'Camera Gear Technical Support Lead', 'kiran.babu@svce.edu.in', 'https://www.linkedin.com/in/kiran-babu', 5),
  ('photo-member-1', 'org-photo', 'Bhavana S', 'member', 'Club Member', 'bhavana.s@svce.edu.in', 'https://www.linkedin.com/in/bhavana-s', 6),
  ('photo-member-2', 'org-photo', 'Chetan Verma', 'member', 'Club Member', 'chetan.verma@svce.edu.in', 'https://www.linkedin.com/in/chetan-verma', 7),
  ('photo-member-3', 'org-photo', 'Mounika Devi', 'member', 'Club Member', 'mounika.devi@svce.edu.in', 'https://www.linkedin.com/in/mounika-devi', 8),
  ('photo-member-4', 'org-photo', 'Pavan Kalyan', 'member', 'Club Member', 'pavan.kalyan@svce.edu.in', 'https://www.linkedin.com/in/pavan-kalyan', 9),
  ('photo-member-5', 'org-photo', 'Simran Kaur', 'member', 'Club Member', 'simran.kaur@svce.edu.in', 'https://www.linkedin.com/in/simran-kaur', 10),

  -- Nirmaan Social Service
  ('service-lead-1', 'org-service', 'Aarav Sharma', 'lead', 'Organization Lead', 'aarav.sharma@svce.edu.in', 'https://www.linkedin.com/in/aarav-sharma', 1),
  ('service-domain-1', 'org-service', 'Niharika Prasad', 'domain_lead', 'Education Outreach Domain Lead', 'niharika.prasad@svce.edu.in', 'https://www.linkedin.com/in/niharika-prasad', 2),
  ('service-domain-2', 'org-service', 'Vivek Chaitanya', 'domain_lead', 'Sustainability Domain Lead', 'vivek.chaitanya@svce.edu.in', 'https://www.linkedin.com/in/vivek-chaitanya', 3),
  ('service-domain-3', 'org-service', 'Swathi Reddy', 'domain_lead', 'Community Health Domain Lead', 'swathi.reddy@svce.edu.in', 'https://www.linkedin.com/in/swathi-reddy', 4),
  ('service-tech-1', 'org-service', 'Suresh Goud', 'tech_support', 'Operations Technical Support Lead', 'suresh.goud@svce.edu.in', 'https://www.linkedin.com/in/suresh-goud', 5),
  ('service-member-1', 'org-service', 'Harika N', 'member', 'Club Member', 'harika.n@svce.edu.in', 'https://www.linkedin.com/in/harika-n', 6),
  ('service-member-2', 'org-service', 'Lokesh Naidu', 'member', 'Club Member', 'lokesh.naidu@svce.edu.in', 'https://www.linkedin.com/in/lokesh-naidu', 7),
  ('service-member-3', 'org-service', 'Pallavi Joshi', 'member', 'Club Member', 'pallavi.joshi@svce.edu.in', 'https://www.linkedin.com/in/pallavi-joshi', 8),
  ('service-member-4', 'org-service', 'Rakesh Varma', 'member', 'Club Member', 'rakesh.varma@svce.edu.in', 'https://www.linkedin.com/in/rakesh-varma', 9),
  ('service-member-5', 'org-service', 'Tejaswini M', 'member', 'Club Member', 'tejaswini.m@svce.edu.in', 'https://www.linkedin.com/in/tejaswini-m', 10),

  -- SVCE Sports Collective
  ('sports-lead-1', 'org-sports', 'Meera Nair', 'lead', 'Sports Collective Lead', 'meera.nair@svce.edu.in', 'https://www.linkedin.com/in/meera-nair', 1),
  ('sports-domain-1', 'org-sports', 'Rohit Yadav', 'domain_lead', 'Cricket & Athletics Domain Lead', 'rohit.yadav@svce.edu.in', 'https://www.linkedin.com/in/rohit-yadav', 2),
  ('sports-domain-2', 'org-sports', 'Sanya Mirza', 'domain_lead', 'Badminton & Tennis Domain Lead', 'sanya.mirza@svce.edu.in', 'https://www.linkedin.com/in/sanya-mirza', 3),
  ('sports-domain-3', 'org-sports', 'Naveen Chandra', 'domain_lead', 'Football & Basketball Domain Lead', 'naveen.chandra@svce.edu.in', 'https://www.linkedin.com/in/naveen-chandra', 4),
  ('sports-tech-1', 'org-sports', 'Ajay Krishna', 'tech_support', 'Scheduling Technical Support Lead', 'ajay.krishna@svce.edu.in', 'https://www.linkedin.com/in/ajay-krishna', 5),
  ('sports-member-1', 'org-sports', 'Charan Teja', 'member', 'Club Member', 'charan.teja@svce.edu.in', 'https://www.linkedin.com/in/charan-teja', 6),
  ('sports-member-2', 'org-sports', 'Geethika R', 'member', 'Club Member', 'geethika.r@svce.edu.in', 'https://www.linkedin.com/in/geethika-r', 7),
  ('sports-member-3', 'org-sports', 'Koushik V', 'member', 'Club Member', 'koushik.v@svce.edu.in', 'https://www.linkedin.com/in/koushik-v', 8),
  ('sports-member-4', 'org-sports', 'Madhuri L', 'member', 'Club Member', 'madhuri.l@svce.edu.in', 'https://www.linkedin.com/in/madhuri-l', 9),
  ('sports-member-5', 'org-sports', 'Srinivas Rao', 'member', 'Club Member', 'srinivas.rao@svce.edu.in', 'https://www.linkedin.com/in/srinivas-rao', 10)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.organization_events (
  id, organization_id, title, description, image, event_date, event_time, venue, status
)
VALUES
  ('ev-robot-1', 'org-robotics', 'Autonomous Line-Follower Challenge', 'Design and tune a self-navigating robot in a timed campus challenge.', '/images/covers/drone.svg', '2026-12-19', '10:00 AM', 'Innovation Lab', 'upcoming'),
  ('ev-robot-2', 'org-robotics', 'ROS2 for Beginners', 'A guided introduction to robot middleware and simulation.', '/images/covers/ai.svg', '2026-11-21', '2:30 PM', 'Seminar Hall 3', 'completed'),
  ('ev-robot-3', 'org-robotics', 'Robotics Open Lab', 'Drop in to see current student robotics projects and live demonstrations.', '/images/covers/drone.svg', CURRENT_DATE, '10:00 AM - 4:00 PM', 'Innovation Lab', 'ongoing'),
  ('ev-cultural-1', 'org-cultural', 'Aarambh Open Stage', 'An evening of music, poetry, and short performance pieces.', NULL, '2026-12-24', '5:30 PM', 'Central Auditorium', 'upcoming')
ON CONFLICT (id) DO NOTHING;

-- 10. Dynamic Portal Data: Comments, Follows, Teams, Invites & Guidance Requests
INSERT INTO public.project_comments (
  id, project_id, parent_id, author_id, author_name, author_roll_number, author_handle, author_department_code, body, created_at
)
VALUES
  (
    '00000000-0000-4000-8000-000000003001',
    '00000000-0000-4000-8000-000000000201',
    NULL,
    '00000000-0000-4000-8000-000000000102',
    'Demo Student Two',
    'DEMO002',
    'demo_student_two',
    'CSM',
    'Citation latency on timetable queries feels super snappy!',
    NOW() - interval '2 days'
  ),
  (
    '00000000-0000-4000-8000-000000003002',
    '00000000-0000-4000-8000-000000000201',
    '00000000-0000-4000-8000-000000003001',
    '00000000-0000-4000-8000-000000000101',
    'Demo Student One',
    'DEMO001',
    'demo_student_one',
    'CSE',
    'Thanks! Next release adds exam hall lookups too.',
    NOW() - interval '1 day'
  )
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.peer_follows (follower_id, following_id)
VALUES
  ('00000000-0000-4000-8000-000000000101', '00000000-0000-4000-8000-000000000102'),
  ('00000000-0000-4000-8000-000000000102', '00000000-0000-4000-8000-000000000101'),
  ('00000000-0000-4000-8000-000000000103', '00000000-0000-4000-8000-000000000101')
ON CONFLICT DO NOTHING;

INSERT INTO public.teams (id, name, slug, description, department_code, created_by)
VALUES
  (
    '00000000-0000-4000-8000-000000004001',
    'Campus RAG Builders',
    'campus-rag-builders',
    'Interdisciplinary student team shipping Smart Campus Assistant.',
    'CSE',
    '00000000-0000-4000-8000-000000000101'
  ),
  (
    '00000000-0000-4000-8000-000000004002',
    'Edge Telemetry Lab',
    'edge-telemetry-lab',
    'Hardware and embedded firmware team for campus energy telemetry.',
    'ECE',
    '00000000-0000-4000-8000-000000000103'
  )
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.team_members (id, team_id, user_id, name, roll_number, role, role_label)
VALUES
  ('00000000-0000-4000-8000-000000004101', '00000000-0000-4000-8000-000000004001', '00000000-0000-4000-8000-000000000101', 'Demo Student One', 'DEMO001', 'lead', 'Team Lead'),
  ('00000000-0000-4000-8000-000000004102', '00000000-0000-4000-8000-000000004001', '00000000-0000-4000-8000-000000000102', 'Demo Student Two', 'DEMO002', 'member', 'ML Engineer'),
  ('00000000-0000-4000-8000-000000004103', '00000000-0000-4000-8000-000000004002', '00000000-0000-4000-8000-000000000103', 'Demo Student Three', 'DEMO003', 'lead', 'Hardware Lead')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.team_invites (
  id, team_id, team_name, project_id, project_title, email, invitee_name, role_label, invited_by, invited_by_name, status
)
VALUES
  (
    '00000000-0000-4000-8000-000000004201',
    '00000000-0000-4000-8000-000000004002',
    'Edge Telemetry Lab',
    '00000000-0000-4000-8000-000000000203',
    'IoT Energy Monitor',
    'demo.student.one@svce.edu.in',
    'Demo Student One',
    'Dashboard Engineer',
    '00000000-0000-4000-8000-000000000103',
    'Demo Student Three',
    'pending'
  )
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.guidance_requests (
  id, number, student_id, subject, department_code, project_id, project_title, abstract, repo_url, status, created_at, updated_at
)
VALUES
  (
    '00000000-0000-4000-8000-000000005001',
    101,
    '00000000-0000-4000-8000-000000000101',
    'Chunking strategy for multi-column syllabus PDFs',
    'CSE',
    '00000000-0000-4000-8000-000000000201',
    'Smart Campus Assistant',
    'Seeking mentor advice on preserving credit tables when chunking SVCE regulation PDFs for RAG retrieval.',
    'https://github.com/buildx-svce/smart-campus-assistant',
    'open',
    NOW() - interval '2 days',
    NOW() - interval '1 day'
  )
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.guidance_messages (id, guidance_id, author_id, author_name, author_role, body, created_at)
VALUES
  (
    '00000000-0000-4000-8000-000000005101',
    '00000000-0000-4000-8000-000000005001',
    '00000000-0000-4000-8000-000000000101',
    'Demo Student One',
    'Student',
    'Seeking mentor advice on preserving credit tables when chunking SVCE regulation PDFs for RAG retrieval.',
    NOW() - interval '2 days'
  ),
  (
    '00000000-0000-4000-8000-000000005102',
    '00000000-0000-4000-8000-000000005001',
    '00000000-0000-4000-8000-000000000901',
    'Dr. Priya Venkat',
    'Mentor',
    'Convert PDF tables to Markdown first with pdfplumber, then keep each table as an atomic chunk with parent heading metadata.',
    NOW() - interval '1 day'
  )
ON CONFLICT (id) DO NOTHING;

COMMIT;
