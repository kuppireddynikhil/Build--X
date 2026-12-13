-- =============================================================================
-- Build-X: Google Developer Groups on Campus (GDG) Priority Seed
-- =============================================================================
-- Safe & repeatable: run AFTER migrations through 20261213000004 and help-support-demo.sql.
-- Seeds:
--   * 3 GDG member auth accounts + profiles (Password: BuildX2026):
--       1. Sri Yamini (sri.yamini@svce.edu.in — CSM, 4th Year, Organization Lead)
--       2. Gowtham Krishna Puja (gowtham.puja@svce.edu.in — ECE, 3rd Year, Executive)
--       3. Sruthi Reddy (sruthi.reddy@svce.edu.in — CSE, 3rd Year, Executive)
--   * Google Developer Groups on Campus (org-gdg) with display_priority = 1
--   * Main Lead (Sri Yamini) + all 19 Executive Members with exact branches
--   * 6 verified GDG showcase projects
--   * 4 GDG events (2 upcoming, 1 ongoing, 1 completed)
-- =============================================================================

BEGIN;

SET LOCAL search_path TO public, extensions, auth;

-- Ensure departments exist cleanly
INSERT INTO public.departments (code, name)
VALUES
  ('CSE', 'Computer Science and Engineering'),
  ('CSM', 'Computer Science and Engineering (AI & ML)'),
  ('IT', 'Information Technology'),
  ('ECE', 'Electronics and Communication Engineering'),
  ('MECH', 'Mechanical Engineering')
ON CONFLICT (code) DO NOTHING;

-- -----------------------------------------------------------------------------
-- 1. GDG Member Login Accounts (Password for all 3 accounts: BuildX2026)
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
          '00000000-0000-4000-8000-000000000501'::uuid,
          'sri.yamini@svce.edu.in',
          '{"full_name":"Sri Yamini","username":"sri_yamini","roll_number":"GDG001","department_code":"CSM","study_year":4}'::jsonb
        ),
        (
          '00000000-0000-4000-8000-000000000502'::uuid,
          'gowtham.puja@svce.edu.in',
          '{"full_name":"Gowtham Krishna Puja","username":"gowtham_puja","roll_number":"GDG002","department_code":"ECE","study_year":3}'::jsonb
        ),
        (
          '00000000-0000-4000-8000-000000000503'::uuid,
          'sruthi.reddy@svce.edu.in',
          '{"full_name":"Sruthi Reddy","username":"sruthi_reddy","roll_number":"GDG003","department_code":"CSE","study_year":3}'::jsonb
        )
    ) AS u(id, email, meta)
  LOOP
    INSERT INTO auth.users (
      instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      confirmation_token, recovery_token, email_change_token_new, email_change,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at
    )
    SELECT
      '00000000-0000-0000-0000-000000000000',
      v_user.id,
      'authenticated',
      'authenticated',
      v_user.email,
      v_pw_hash,
      NOW(),
      '', '', '', '',
      '{"provider":"email","providers":["email"]}'::jsonb,
      v_user.meta,
      NOW(),
      NOW()
    WHERE NOT EXISTS (
      SELECT 1 FROM auth.users u
      WHERE u.id = v_user.id OR lower(u.email) = lower(v_user.email)
    );

    INSERT INTO auth.identities (
      id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at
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
      NOW(), NOW(), NOW()
    WHERE EXISTS (SELECT 1 FROM auth.users u WHERE u.id = v_user.id)
      AND NOT EXISTS (
        SELECT 1 FROM auth.identities i
        WHERE i.user_id = v_user.id AND i.provider = 'email'
      );
  END LOOP;
END $$;

INSERT INTO public.profiles (
  id, full_name, username, roll_number, email, department_code, study_year, graduation_year,
  bio, visibility, open_to_collab, skills, role
)
VALUES
  (
    '00000000-0000-4000-8000-000000000501',
    'Sri Yamini',
    'sri_yamini',
    'GDG001',
    'sri.yamini@svce.edu.in',
    'CSM',
    4,
    2026,
    'Organization Lead at Google Developer Groups on Campus SVCE · AI/ML & Cloud Builder.',
    'campus',
    true,
    ARRAY['Gemini API', 'Python', 'Cloud', 'TypeScript'],
    'student'
  ),
  (
    '00000000-0000-4000-8000-000000000502',
    'Gowtham Krishna Puja',
    'gowtham_puja',
    'GDG002',
    'gowtham.puja@svce.edu.in',
    'ECE',
    3,
    2027,
    'Executive Member at GDG on Campus SVCE · Flutter, Cloud Run, and Embedded Systems.',
    'campus',
    true,
    ARRAY['Flutter', 'Dart', 'Go', 'ESP32'],
    'student'
  ),
  (
    '00000000-0000-4000-8000-000000000503',
    'Sruthi Reddy',
    'sruthi_reddy',
    'GDG003',
    'sruthi.reddy@svce.edu.in',
    'CSE',
    3,
    2027,
    'Executive Member at GDG on Campus SVCE · Firebase, React, and TensorFlow Lite.',
    'campus',
    true,
    ARRAY['React', 'Firebase', 'TensorFlow Lite', 'Python'],
    'student'
  )
ON CONFLICT (id) DO NOTHING;

-- -----------------------------------------------------------------------------
-- 2. Organization: Google Developer Groups on Campus (First Priority)
-- -----------------------------------------------------------------------------
INSERT INTO public.organizations (
  id, slug, name, logo, cover_image, category, short_description, description,
  objectives, activities, head_name, head_email, head_linkedin_url,
  member_count, status, display_priority
)
VALUES (
  'org-gdg',
  'google-developer-groups-on-campus',
  'Google Developer Groups on Campus',
  '/images/covers/code.svg',
  '/images/campus-hero.png',
  'Technical',
  'Google-supported student developer community at SVCE focused on Android, Cloud, AI, and Web.',
  'Google Developer Groups on Campus (GDG on Campus SVCE) empowers student builders to learn Google developer technologies through peer-led Study Jams, Solution Challenge sprints, and hands-on AI & Cloud workshops.',
  ARRAY[
    'Host Build with AI, Cloud, Flutter, and Android Study Jams',
    'Mentor interdisciplinary student teams for the Google Solution Challenge',
    'Ship open-source campus tools built on modern cloud & AI stacks'
  ],
  ARRAY[
    'Android & Kotlin Study Jams',
    'Build with AI Workshops',
    'Cloud Study Jams',
    'Google Solution Challenge Sprints'
  ],
  'Sri Yamini',
  'sri.yamini@svce.edu.in',
  'https://www.linkedin.com/in/sri-yamini',
  240,
  'approved',
  1
)
ON CONFLICT (id) DO UPDATE SET
  display_priority = 1,
  head_name = EXCLUDED.head_name,
  head_email = EXCLUDED.head_email,
  status = 'approved';

-- -----------------------------------------------------------------------------
-- 3. GDG Lead (Sri Yamini — 4th Yr CSM) + 19 Executive Members
-- -----------------------------------------------------------------------------
INSERT INTO public.organization_members (
  id, organization_id, name, role, role_title, email, linkedin_url, branch_code, study_year, display_order
)
VALUES
  ('gdg-lead-1', 'org-gdg', 'Sri Yamini', 'lead', 'GDG on Campus Lead', 'sri.yamini@svce.edu.in', 'https://www.linkedin.com/in/sri-yamini', 'CSM', 4, 1),
  ('gdg-exec-1', 'org-gdg', 'Gowtham Krishna Puja', 'member', 'Executive Member', 'gowtham.puja@svce.edu.in', 'https://www.linkedin.com/in/gowtham-puja', 'ECE', 3, 2),
  ('gdg-exec-2', 'org-gdg', 'S Manasa', 'member', 'Executive Member', 's.manasa@svce.edu.in', 'https://www.linkedin.com/in/s-manasa', 'ECE', 3, 3),
  ('gdg-exec-3', 'org-gdg', 'Cherukuri vastav sekar', 'member', 'Executive Member', 'vastav.sekar@svce.edu.in', 'https://www.linkedin.com/in/vastav-sekar', 'CSM', 3, 4),
  ('gdg-exec-4', 'org-gdg', 'J.Tejasri', 'member', 'Executive Member', 'j.tejasri@svce.edu.in', 'https://www.linkedin.com/in/j-tejasri', 'CSM', 3, 5),
  ('gdg-exec-5', 'org-gdg', 'Asmitha', 'member', 'Executive Member', 'asmitha@svce.edu.in', 'https://www.linkedin.com/in/asmitha', 'IT', 3, 6),
  ('gdg-exec-6', 'org-gdg', 'K Ravi Kumar', 'member', 'Executive Member', 'k.ravikumar@svce.edu.in', 'https://www.linkedin.com/in/k-ravikumar', 'MECH', 3, 7),
  ('gdg-exec-7', 'org-gdg', 'Alla. Sankar Anudeep Reddy', 'member', 'Executive Member', 'anudeep.reddy@svce.edu.in', 'https://www.linkedin.com/in/anudeep-reddy', 'CSM', 3, 8),
  ('gdg-exec-8', 'org-gdg', 'Sruthi Reddy', 'member', 'Executive Member', 'sruthi.reddy@svce.edu.in', 'https://www.linkedin.com/in/sruthi-reddy', 'CSE', 3, 9),
  ('gdg-exec-9', 'org-gdg', 'K.Thulasi', 'member', 'Executive Member', 'k.thulasi@svce.edu.in', 'https://www.linkedin.com/in/k-thulasi', 'CSM', 3, 10),
  ('gdg-exec-10', 'org-gdg', 'G.RISHI', 'member', 'Executive Member', 'g.rishi@svce.edu.in', 'https://www.linkedin.com/in/g-rishi', 'CSM', 3, 11),
  ('gdg-exec-11', 'org-gdg', 'K.Bhanu Teja Reddy', 'member', 'Executive Member', 'bhanu.teja@svce.edu.in', 'https://www.linkedin.com/in/bhanu-teja', 'ECE', 3, 12),
  ('gdg-exec-12', 'org-gdg', 'GUNDALA HEMASAI', 'member', 'Executive Member', 'gundala.hemasai@svce.edu.in', 'https://www.linkedin.com/in/gundala-hemasai', 'ECE', 3, 13),
  ('gdg-exec-13', 'org-gdg', 'C.Chidvilasini Reddy', 'member', 'Executive Member', 'chidvilasini.reddy@svce.edu.in', 'https://www.linkedin.com/in/chidvilasini-reddy', 'CSM', 3, 14),
  ('gdg-exec-14', 'org-gdg', 'Sree Haasan Avula', 'member', 'Executive Member', 'sree.haasan@svce.edu.in', 'https://www.linkedin.com/in/sree-haasan', 'CSM', 3, 15),
  ('gdg-exec-15', 'org-gdg', 'Thoshan', 'member', 'Executive Member', 'thoshan@svce.edu.in', 'https://www.linkedin.com/in/thoshan', 'CSM', 3, 16),
  ('gdg-exec-16', 'org-gdg', 'R.vasavi krishna', 'member', 'Executive Member', 'vasavi.krishna@svce.edu.in', 'https://www.linkedin.com/in/vasavi-krishna', 'ECE', 3, 17),
  ('gdg-exec-17', 'org-gdg', 'B.Bhanusree', 'member', 'Executive Member', 'b.bhanusree@svce.edu.in', 'https://www.linkedin.com/in/b-bhanusree', 'CSM', 3, 18),
  ('gdg-exec-18', 'org-gdg', 'Govardhan Reddy Aadi', 'member', 'Executive Member', 'govardhan.aadi@svce.edu.in', 'https://www.linkedin.com/in/govardhan-aadi', 'CSM', 3, 19),
  ('gdg-exec-19', 'org-gdg', 'P.Chandana', 'member', 'Executive Member', 'p.chandana@svce.edu.in', 'https://www.linkedin.com/in/p-chandana', 'IT', 3, 20)
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  role = EXCLUDED.role,
  role_title = EXCLUDED.role_title,
  branch_code = EXCLUDED.branch_code,
  study_year = EXCLUDED.study_year,
  display_order = EXCLUDED.display_order;

-- -----------------------------------------------------------------------------
-- 4. 6 Verified GDG on Campus Student Projects
-- -----------------------------------------------------------------------------
INSERT INTO public.projects (
  id, slug, title, tagline, problem, solution, impact, kind, status,
  owner_id, department_code, organization_id, academic_year_label, repo_url, demo_url,
  cover_url, images, techs, tags, upvote_count, readiness_score, verified_by,
  submitted_at, published_at, created_at, updated_at
)
VALUES
  (
    '00000000-0000-4000-8000-000000000701',
    'gdg-study-jams-companion',
    'GDG Campus Study Jams Companion',
    'Peer badge progress tracker and Jetpack Compose starter lab companion.',
    'First-year Study Jam attendees lose track of multi-pathway codelab checkpoints.',
    'Kotlin Multiplatform & Firebase dashboard tracking milestone completion and mentor queues.',
    'Used by 180+ SVCE Study Jam participants.',
    'team', 'featured', '00000000-0000-4000-8000-000000000501', 'CSM', 'org-gdg', '2026–27',
    'https://github.com/buildx-svce/gdg-study-jams', 'https://gdgjams.buildxsvce.me',
    '/images/covers/code.svg',
    '[{"url":"/images/covers/code.svg","alt":"Study Jam milestones"},{"url":"/images/covers/ai.svg","alt":"Leaderboard panel"}]'::jsonb,
    ARRAY['Kotlin', 'Firebase', 'Jetpack Compose'],
    '[{"name":"Mobile & Android","slug":"mobile","kind":"category"}]'::jsonb,
    95, 97, 'Demo Support Admin', NOW() - interval '15 days', NOW() - interval '10 days', NOW() - interval '22 days', NOW() - interval '10 days'
  ),
  (
    '00000000-0000-4000-8000-000000000702',
    'gdg-gemini-notes-summarizer',
    'Gemini Campus Notes Summarizer',
    'Multimodal whiteboard snapshot and lecture slide revision guide powered by Gemini.',
    'Handwritten board formulas and dense PDF decks take hours to reorganize.',
    'Next.js workspace converting lecture photos into structured Markdown & practice quizzes.',
    'Adopted across 3 AI/ML Study Jam cohorts.',
    'team', 'published', '00000000-0000-4000-8000-000000000501', 'CSM', 'org-gdg', '2026–27',
    'https://github.com/buildx-svce/gdg-gemini-notes', 'https://gemininotes.buildxsvce.me',
    '/images/covers/ai.svg',
    '[{"url":"/images/covers/ai.svg","alt":"Gemini revision flow"},{"url":"/images/covers/code.svg","alt":"Markdown export"}]'::jsonb,
    ARRAY['Gemini API', 'Next.js', 'TypeScript'],
    '[{"name":"AI/ML","slug":"ai-ml","kind":"category"}]'::jsonb,
    82, 95, 'Demo Support Admin', NOW() - interval '14 days', NOW() - interval '9 days', NOW() - interval '20 days', NOW() - interval '9 days'
  ),
  (
    '00000000-0000-4000-8000-000000000703',
    'gdg-flutter-timetable-alert',
    'Flutter Timetable & Lab Alert App',
    'Cross-platform student timetable with Cloud Run push alerts for room changes.',
    'Last-minute lab room shifts are missed inside noisy chat groups.',
    'Flutter mobile app backed by Cloud Run REST triggers and department calendars.',
    'Tested by 210 ECE & CSM students.',
    'team', 'published', '00000000-0000-4000-8000-000000000502', 'ECE', 'org-gdg', '2026–27',
    'https://github.com/buildx-svce/gdg-flutter-timetable', NULL,
    '/images/covers/health.svg',
    '[{"url":"/images/covers/health.svg","alt":"Timetable cards"},{"url":"/images/covers/code.svg","alt":"Cloud Run trigger"}]'::jsonb,
    ARRAY['Flutter', 'Dart', 'Cloud Run'],
    '[{"name":"Mobile & Android","slug":"mobile","kind":"category"}]'::jsonb,
    64, 93, 'Demo Support Admin', NOW() - interval '13 days', NOW() - interval '8 days', NOW() - interval '18 days', NOW() - interval '8 days'
  ),
  (
    '00000000-0000-4000-8000-000000000704',
    'gdg-firebase-hackathon-board',
    'Firebase Hackathon Live Leaderboard',
    'Real-time jury scoring and Solution Challenge team sprint progress console.',
    '24-hour hackathons rely on static spreadsheets to calculate mentor check-ins.',
    'Firestore live listeners updating rubric weights and stage countdowns in real time.',
    'Powered SVCE Winter Hack Sprint.',
    'team', 'published', '00000000-0000-4000-8000-000000000503', 'CSE', 'org-gdg', '2026–27',
    'https://github.com/buildx-svce/gdg-firebase-board', NULL,
    '/images/covers/code.svg',
    '[{"url":"/images/covers/code.svg","alt":"Live scorecard"},{"url":"/images/covers/ai.svg","alt":"Jury rubric"}]'::jsonb,
    ARRAY['React', 'Firebase', 'Tailwind'],
    '[{"name":"Web & Cloud","slug":"web-cloud","kind":"category"}]'::jsonb,
    71, 94, 'Demo Support Admin', NOW() - interval '12 days', NOW() - interval '7 days', NOW() - interval '17 days', NOW() - interval '7 days'
  ),
  (
    '00000000-0000-4000-8000-000000000705',
    'gdg-cloudrun-microservice-bench',
    'Cloud Run Campus Microservice Bench',
    'Cold-start latency profiler and container autoscaling benchmark suite.',
    'Student cloud teams struggle to size container concurrency for event spikes.',
    'Go load runner deploying sample REST workloads to Cloud Run with P95 latency reports.',
    'Saved 40% student cloud credits in workshops.',
    'solo', 'approved', '00000000-0000-4000-8000-000000000502', 'ECE', 'org-gdg', '2026–27',
    'https://github.com/buildx-svce/gdg-cloudrun-bench', NULL,
    '/images/covers/security.svg',
    '[{"url":"/images/covers/security.svg","alt":"P95 latency graph"},{"url":"/images/covers/code.svg","alt":"Container profile"}]'::jsonb,
    ARRAY['Go', 'Docker', 'Cloud Run'],
    '[{"name":"Web & Cloud","slug":"web-cloud","kind":"category"}]'::jsonb,
    49, 91, 'Demo Support Admin', NOW() - interval '11 days', NOW() - interval '6 days', NOW() - interval '16 days', NOW() - interval '6 days'
  ),
  (
    '00000000-0000-4000-8000-000000000706',
    'gdg-tflite-crop-detector',
    'TensorFlow Lite Leaf Disease Detector',
    'Offline Android diagnostic scanner helping regional farmers identify crop blight.',
    'Rural farms lack connectivity for cloud image classification models.',
    'Quantized MobileNetV3 TFLite model bundled in Android with Telugu remediation tips.',
    'Solution Challenge regional finalist prototype.',
    'team', 'published', '00000000-0000-4000-8000-000000000503', 'CSE', 'org-gdg', '2026–27',
    'https://github.com/buildx-svce/gdg-tflite-crop', NULL,
    '/images/covers/drone.svg',
    '[{"url":"/images/covers/drone.svg","alt":"Field leaf scan"},{"url":"/images/covers/ai.svg","alt":"Model confidence breakdown"}]'::jsonb,
    ARRAY['TensorFlow Lite', 'Android', 'Python'],
    '[{"name":"AI/ML","slug":"ai-ml","kind":"category"}]'::jsonb,
    88, 96, 'Demo Support Admin', NOW() - interval '10 days', NOW() - interval '5 days', NOW() - interval '15 days', NOW() - interval '5 days'
  )
ON CONFLICT (id) DO UPDATE SET
  status = EXCLUDED.status,
  organization_id = EXCLUDED.organization_id,
  images = EXCLUDED.images,
  verified_by = EXCLUDED.verified_by;

INSERT INTO public.project_members (
  project_id, user_id, name, roll_number, handle, department_code, role, role_label
)
SELECT
  p.id,
  p.owner_id,
  pr.full_name,
  pr.roll_number,
  pr.username,
  pr.department_code,
  'lead',
  CASE WHEN p.kind = 'team' THEN 'Team Lead' ELSE 'Author' END
FROM public.projects p
JOIN public.profiles pr ON pr.id = p.owner_id
WHERE p.organization_id = 'org-gdg'
ON CONFLICT (project_id, user_id) DO NOTHING;

-- -----------------------------------------------------------------------------
-- 5. 4 GDG on Campus Events (2 Upcoming, 1 Ongoing, 1 Completed)
-- -----------------------------------------------------------------------------
INSERT INTO public.organization_events (
  id, organization_id, title, description, image, event_date, event_time, venue, status
)
VALUES
  (
    'ev-gdg-1',
    'org-gdg',
    'Build with AI: Gemini & Vertex Workshop',
    'Hands-on lab building Gemini multimodal apps and RAG workflows on Google Cloud.',
    '/images/covers/ai.svg',
    CURRENT_DATE + 7,
    '10:00 AM',
    'Central Auditorium',
    'upcoming'
  ),
  (
    'ev-gdg-2',
    'org-gdg',
    'Google Solution Challenge Info Session',
    'Team formation, SDG problem framing, and mentorship roadmap for 2027 entries.',
    '/images/covers/code.svg',
    CURRENT_DATE + 14,
    '2:00 PM',
    'Seminar Hall 1',
    'upcoming'
  ),
  (
    'ev-gdg-3',
    'org-gdg',
    'Android & Compose Study Jam Lab',
    'Ongoing peer coding clinic building Jetpack Compose campus utilities.',
    '/images/covers/code.svg',
    CURRENT_DATE,
    '2:00 PM - 5:00 PM',
    'CSE Lab 2',
    'ongoing'
  ),
  (
    'ev-gdg-4',
    'org-gdg',
    'GDG Cloud Community Kickoff 2026',
    'Inaugural onboarding for GDG on Campus SVCE members and executive tracks.',
    '/images/covers/ai.svg',
    CURRENT_DATE - 24,
    '10:30 AM',
    'Main Auditorium',
    'completed'
  )
ON CONFLICT (id) DO UPDATE SET
  status = EXCLUDED.status,
  event_date = EXCLUDED.event_date;

COMMIT;
