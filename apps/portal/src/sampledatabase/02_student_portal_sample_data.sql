-- =============================================================================
-- Build-X Student Portal — Sample Data Seed (All Student Features)
-- Compatible with 01_student_portal_schema.sql & Supabase SQL Editor
-- =============================================================================

begin;
select set_config('buildx.status_transition', 'on', false);

-- Disable only user-defined triggers (never RI_ConstraintTrigger system triggers)
-- if those triggers exist on the target database.
do $$ begin
  if exists (
    select 1 from pg_trigger
    where tgname = 'on_project_status_changed'
      and tgrelid = 'public.project_status_history'::regclass
  ) then
    alter table public.project_status_history disable trigger on_project_status_changed;
  end if;
  if exists (
    select 1 from pg_trigger
    where tgname = 'on_team_invite_created'
      and tgrelid = 'public.team_invites'::regclass
  ) then
    alter table public.team_invites disable trigger on_team_invite_created;
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 1. Institution, Allowed Domain, Departments, Skills, Categories, Tech Stacks
-- ---------------------------------------------------------------------------
insert into public.institutions (id, name, short_name, city, website) values
  ('00000000-0000-4000-8000-000000000001', 'Sri Venkateswara College of Engineering', 'SVCE', 'Sriperumbudur', 'https://www.svce.ac.in')
on conflict (short_name) do nothing;

insert into public.allowed_email_domains (domain, institution_id) values
  ('svce.ac.in', '00000000-0000-4000-8000-000000000001')
on conflict (domain) do nothing;

insert into public.departments (id, institution_id, name, code) values
  (md5('dept:CSE')::uuid, '00000000-0000-4000-8000-000000000001', 'Computer Science and Engineering', 'CSE'),
  (md5('dept:IT')::uuid, '00000000-0000-4000-8000-000000000001', 'Information Technology', 'IT'),
  (md5('dept:ECE')::uuid, '00000000-0000-4000-8000-000000000001', 'Electronics and Communication Engineering', 'ECE'),
  (md5('dept:AIDS')::uuid, '00000000-0000-4000-8000-000000000001', 'Artificial Intelligence and Data Science', 'AIDS')
on conflict do nothing;

insert into public.skills (name, slug) values
  ('React', 'react'), ('Next.js', 'next-js'), ('TypeScript', 'typescript'), ('Python', 'python'),
  ('Flutter', 'flutter'), ('Machine Learning', 'machine-learning'), ('IoT', 'iot'), ('Embedded C', 'embedded-c'),
  ('UI/UX', 'ui-ux'), ('Postgres', 'postgres'), ('Cloud', 'cloud'), ('Robotics', 'robotics')
on conflict (slug) do nothing;

insert into public.tech_stacks (name, slug) values
  ('Next.js', 'next-js'), ('Supabase', 'supabase'), ('Python', 'python'),
  ('PyTorch', 'pytorch'), ('Flutter', 'flutter'), ('Arduino', 'arduino'), ('React', 'react'), ('TypeScript', 'typescript')
on conflict (slug) do nothing;

insert into public.tags (name, slug, kind) values
  ('AI/ML', 'ai-ml', 'category'),
  ('IoT', 'iot', 'category'),
  ('Cybersecurity', 'cybersecurity', 'category'),
  ('Web Development', 'web-development', 'category'),
  ('Mobile Development', 'mobile-development', 'category'),
  ('Robotics', 'robotics', 'category'),
  ('Data Science', 'data-science', 'category'),
  ('Healthcare', 'healthcare-cat', 'category'),
  ('Sustainability', 'sustainability-cat', 'category')
on conflict (slug) do nothing;

insert into public.roles (key, name) values
  ('student', 'Student'), ('faculty_mentor', 'Faculty Mentor'), ('reviewer', 'Reviewer'), ('admin', 'Admin')
on conflict (key) do nothing;

insert into public.certificate_templates (id, name, fields) values (
  '00000000-0000-4000-8000-0000000000c1',
  'BuildX default (A4 landscape)',
  '[{"key":"recipient_name","x":421,"y":250,"fontSize":34,"align":"center"}]'::jsonb
) on conflict (id) do nothing;

insert into public.review_rubrics (id, name, criteria) values (
  '00000000-0000-4000-8000-0000000000a1',
  'Standard project rubric v1',
  '[{"key":"innovation","label":"Innovation","weight":0.25,"max":10}]'::jsonb
) on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- 2. Sample Student & Mentor Profiles (Password: BuildX@local-2026)
-- ---------------------------------------------------------------------------
insert into auth.users (
  id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change
)
values
  (md5('user:nikhil@svce.ac.in')::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'nikhil@svce.ac.in', extensions.crypt('BuildX@local-2026', extensions.gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{"full_name":"K. Nikhil"}', now(), now(), '', '', '', ''),
  (md5('user:hema@svce.ac.in')::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'hema@svce.ac.in', extensions.crypt('BuildX@local-2026', extensions.gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{"full_name":"Hema Sri"}', now(), now(), '', '', '', ''),
  (md5('user:arjun@svce.ac.in')::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'arjun@svce.ac.in', extensions.crypt('BuildX@local-2026', extensions.gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{"full_name":"Arjun Ramesh"}', now(), now(), '', '', '', ''),
  (md5('user:kavya@svce.ac.in')::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'kavya@svce.ac.in', extensions.crypt('BuildX@local-2026', extensions.gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{"full_name":"Kavya Srinivasan"}', now(), now(), '', '', '', ''),
  (md5('user:mentor.cse@svce.ac.in')::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'mentor.cse@svce.ac.in', extensions.crypt('BuildX@local-2026', extensions.gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{"full_name":"Prof. Karthik Iyer"}', now(), now(), '', '', '', '')
on conflict (id) do nothing;

insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
values
  (md5('ident:nikhil@svce.ac.in')::uuid, md5('user:nikhil@svce.ac.in')::uuid, md5('user:nikhil@svce.ac.in')::uuid::text, jsonb_build_object('sub', md5('user:nikhil@svce.ac.in')::uuid::text, 'email', 'nikhil@svce.ac.in', 'email_verified', true), 'email', now(), now(), now()),
  (md5('ident:hema@svce.ac.in')::uuid, md5('user:hema@svce.ac.in')::uuid, md5('user:hema@svce.ac.in')::uuid::text, jsonb_build_object('sub', md5('user:hema@svce.ac.in')::uuid::text, 'email', 'hema@svce.ac.in', 'email_verified', true), 'email', now(), now(), now()),
  (md5('ident:arjun@svce.ac.in')::uuid, md5('user:arjun@svce.ac.in')::uuid, md5('user:arjun@svce.ac.in')::uuid::text, jsonb_build_object('sub', md5('user:arjun@svce.ac.in')::uuid::text, 'email', 'arjun@svce.ac.in', 'email_verified', true), 'email', now(), now(), now()),
  (md5('ident:kavya@svce.ac.in')::uuid, md5('user:kavya@svce.ac.in')::uuid, md5('user:kavya@svce.ac.in')::uuid::text, jsonb_build_object('sub', md5('user:kavya@svce.ac.in')::uuid::text, 'email', 'kavya@svce.ac.in', 'email_verified', true), 'email', now(), now(), now()),
  (md5('ident:mentor.cse@svce.ac.in')::uuid, md5('user:mentor.cse@svce.ac.in')::uuid, md5('user:mentor.cse@svce.ac.in')::uuid::text, jsonb_build_object('sub', md5('user:mentor.cse@svce.ac.in')::uuid::text, 'email', 'mentor.cse@svce.ac.in', 'email_verified', true), 'email', now(), now(), now())
on conflict do nothing;

insert into public.profiles (id, email, full_name, handle, roll_number, department_id, graduation_year, bio, github_url, linkedin_url, portfolio_url, visibility, open_to_collab, onboarded_at, consent_at)
values
  (md5('user:nikhil@svce.ac.in')::uuid, 'nikhil@svce.ac.in', 'K. Nikhil', 'k-nikhil', '22B81A6601', md5('dept:CSE')::uuid, 2027, 'Full-stack and embedded builder at SVCE.', 'https://github.com/nikhil-buildx', 'https://linkedin.com/in/nikhil-svce', 'https://nikhil.dev', 'public', true, now(), now()),
  (md5('user:hema@svce.ac.in')::uuid, 'hema@svce.ac.in', 'Hema Sri', 'hema-sri', '22B81A6614', md5('dept:AIDS')::uuid, 2027, 'Building accessible ML and edge-AI systems.', 'https://github.com/hema-svce', 'https://linkedin.com/in/hema-svce', null, 'public', true, now(), now()),
  (md5('user:arjun@svce.ac.in')::uuid, 'arjun@svce.ac.in', 'Arjun Ramesh', 'arjun-ramesh', '22B81A0408', md5('dept:ECE')::uuid, 2026, 'Embedded systems and lab instrumentation.', 'https://github.com/arjun-svce', null, null, 'public', false, now(), now()),
  (md5('user:kavya@svce.ac.in')::uuid, 'kavya@svce.ac.in', 'Kavya Srinivasan', 'kavya-s', '23B81A1205', md5('dept:IT')::uuid, 2028, 'UI/UX designer and React developer.', 'https://github.com/kavya-svce', null, null, 'campus', true, now(), now()),
  (md5('user:mentor.cse@svce.ac.in')::uuid, 'mentor.cse@svce.ac.in', 'Prof. Karthik Iyer', 'prof-karthik', null, md5('dept:CSE')::uuid, null, 'Faculty Mentor — CSE Innovation Wing.', null, null, null, 'campus', false, now(), now())
on conflict (id) do update set
  full_name = excluded.full_name,
  handle = excluded.handle,
  roll_number = excluded.roll_number,
  department_id = excluded.department_id,
  graduation_year = excluded.graduation_year,
  bio = excluded.bio,
  github_url = excluded.github_url,
  linkedin_url = excluded.linkedin_url,
  portfolio_url = excluded.portfolio_url,
  visibility = excluded.visibility,
  open_to_collab = excluded.open_to_collab,
  onboarded_at = excluded.onboarded_at,
  consent_at = excluded.consent_at;

insert into public.user_roles (user_id, role, department_id) values
  (md5('user:nikhil@svce.ac.in')::uuid, 'student', null),
  (md5('user:hema@svce.ac.in')::uuid, 'student', null),
  (md5('user:arjun@svce.ac.in')::uuid, 'student', null),
  (md5('user:kavya@svce.ac.in')::uuid, 'student', null),
  (md5('user:mentor.cse@svce.ac.in')::uuid, 'faculty_mentor', md5('dept:CSE')::uuid)
on conflict do nothing;

insert into public.profile_skills (profile_id, skill_id)
select md5('user:nikhil@svce.ac.in')::uuid, id from public.skills where slug in ('react', 'next-js', 'typescript', 'iot', 'postgres')
on conflict do nothing;

insert into public.profile_skills (profile_id, skill_id)
select md5('user:hema@svce.ac.in')::uuid, id from public.skills where slug in ('python', 'machine-learning', 'flutter')
on conflict do nothing;

-- ---------------------------------------------------------------------------
-- 3. Canonical Team & Individual Projects Across Lifecycle States
-- ---------------------------------------------------------------------------
insert into public.teams (id, name, slug, department_id, created_by) values
  (md5('team:greengrid')::uuid, 'Team GreenGrid', 'team-greengrid', md5('dept:CSE')::uuid, md5('user:nikhil@svce.ac.in')::uuid),
  (md5('team:signbridge')::uuid, 'Team SignBridge', 'team-signbridge', md5('dept:AIDS')::uuid, md5('user:hema@svce.ac.in')::uuid),
  (md5('team:busbuddy')::uuid, 'Team BusBuddy', 'team-busbuddy', md5('dept:CSE')::uuid, md5('user:nikhil@svce.ac.in')::uuid)
on conflict (id) do nothing;

insert into public.team_members (team_id, profile_id, role, role_label) values
  (md5('team:greengrid')::uuid, md5('user:nikhil@svce.ac.in')::uuid, 'lead', 'Team Lead'),
  (md5('team:greengrid')::uuid, md5('user:hema@svce.ac.in')::uuid, 'member', 'Co-Developer'),
  (md5('team:signbridge')::uuid, md5('user:hema@svce.ac.in')::uuid, 'lead', 'Team Lead'),
  (md5('team:signbridge')::uuid, md5('user:nikhil@svce.ac.in')::uuid, 'member', 'Frontend Developer'),
  (md5('team:busbuddy')::uuid, md5('user:nikhil@svce.ac.in')::uuid, 'lead', 'Team Lead')
on conflict do nothing;

insert into public.projects (
  id, slug, title, tagline, problem, solution, impact, kind, status,
  owner_id, team_id, department_id, repo_url, repo_url_normalized, demo_url,
  upvote_count, submitted_at, approved_at, published_at, featured_at
) values
  (
    md5('proj:greengrid')::uuid, 'greengrid-campus', 'GreenGrid Campus',
    'Real-time hostel and lab energy telemetry with anomaly alerts.',
    'Campus buildings leave HVAC and lab lighting running after hours without block-level visibility.',
    'ESP32 CT-clamp nodes stream MQTT telemetry to Supabase with threshold alerts.',
    'Identified 18% off-peak idle draw across two blocks during pilot.',
    'team', 'featured', md5('user:nikhil@svce.ac.in')::uuid, md5('team:greengrid')::uuid, md5('dept:CSE')::uuid,
    'https://github.com/nikhil-buildx/greengrid-campus', 'https://github.com/nikhil-buildx/greengrid-campus',
    'https://greengrid-demo.vercel.app', 42,
    now() - interval '15 days', now() - interval '12 days', now() - interval '10 days', now() - interval '8 days'
  ),
  (
    md5('proj:signbridge')::uuid, 'signbridge-translator', 'SignBridge',
    'On-device sign language to speech interpreter for campus classrooms.',
    'Hearing-impaired students lack low-latency classroom translation tools.',
    'On-device hand-landmark classifier in PyTorch paired with a Flutter audio interface.',
    'Supports 120 classroom gestures at 30fps on mid-range Android devices.',
    'team', 'published', md5('user:hema@svce.ac.in')::uuid, md5('team:signbridge')::uuid, md5('dept:AIDS')::uuid,
    'https://github.com/hema-svce/signbridge', 'https://github.com/hema-svce/signbridge',
    null, 31,
    now() - interval '9 days', now() - interval '6 days', now() - interval '5 days', null
  ),
  (
    md5('proj:studysync')::uuid, 'studysync-planner', 'StudySync Planner',
    'Department study group matcher and exam sprint calendar.',
    'Students struggle to coordinate peer revision groups across electives.',
    'Calendar matching and shared Pomodoro study rooms built with Next.js.',
    'Tested by 45 second-year CSE students.',
    'solo', 'revision_required', md5('user:nikhil@svce.ac.in')::uuid, null, md5('dept:CSE')::uuid,
    'https://github.com/nikhil-buildx/studysync', 'https://github.com/nikhil-buildx/studysync',
    null, 0,
    now() - interval '4 days', null, null, null
  ),
  (
    md5('proj:busbuddy')::uuid, 'busbuddy-svce', 'BusBuddy SVCE',
    'Live campus shuttle ETA tracker for morning and evening routes.',
    'Students wait without knowing whether college shuttles have passed intermediate stops.',
    'GPS telemetry from shuttle beacons displayed on a lightweight mobile web map.',
    null,
    'team', 'draft', md5('user:nikhil@svce.ac.in')::uuid, md5('team:busbuddy')::uuid, md5('dept:CSE')::uuid,
    'https://github.com/nikhil-buildx/busbuddy', 'https://github.com/nikhil-buildx/busbuddy',
    null, 0,
    null, null, null, null
  ),
  (
    md5('proj:meditrack')::uuid, 'meditrack-clinic', 'MediTrack Campus Clinic',
    'Digital triage queue and prescription log for the campus health centre.',
    'Paper-based dispensary logs slow down urgent student visits during peak hours.',
    'QR check-in with fast lookup for campus nurses and anonymized stock alerts.',
    'Cut average student clinic wait times by 40% during trial.',
    'solo', 'published', md5('user:arjun@svce.ac.in')::uuid, null, md5('dept:ECE')::uuid,
    'https://github.com/arjun-svce/meditrack', 'https://github.com/arjun-svce/meditrack',
    'https://meditrack-svce.vercel.app', 27,
    now() - interval '14 days', now() - interval '11 days', now() - interval '9 days', null
  ),
  (
    md5('proj:cropdoctor')::uuid, 'cropdoctor-vision', 'CropDoctor Edge AI',
    'Offline leaf blight detector for agricultural extension demos.',
    'Rural farmers need instant plant disease screening without mobile data.',
    'Quantized MobileNetV3 model packaged inside a Flutter Android app.',
    'Achieved 94.2% validation accuracy across 14 crop diseases.',
    'team', 'featured', md5('user:hema@svce.ac.in')::uuid, md5('team:signbridge')::uuid, md5('dept:AIDS')::uuid,
    'https://github.com/hema-svce/cropdoctor', 'https://github.com/hema-svce/cropdoctor',
    'https://cropdoctor-demo.vercel.app', 53,
    now() - interval '20 days', now() - interval '18 days', now() - interval '16 days', now() - interval '14 days'
  ),
  (
    md5('proj:safewalk')::uuid, 'safewalk-sos', 'SafeWalk Campus SOS',
    'One-tap emergency beacon sharing live hostel-route coordinates with security.',
    'Students walking late from central library lack direct campus security alert routing.',
    'WebSocket SOS beacon with automated security desk alert and checkpoint timer.',
    'Adopted for pilot testing by hostel welfare committee.',
    'solo', 'published', md5('user:kavya@svce.ac.in')::uuid, null, md5('dept:IT')::uuid,
    'https://github.com/kavya-svce/safewalk', 'https://github.com/kavya-svce/safewalk',
    null, 22,
    now() - interval '7 days', now() - interval '5 days', now() - interval '4 days', null
  ),
  (
    md5('proj:waterwatch')::uuid, 'waterwatch-mesh', 'WaterWatch Tank Telemetry',
    'Ultrasonic tank-level and pH monitoring across hostel water blocks.',
    'Overflowing overhead tanks and undetected turbidity issues waste thousands of litres.',
    'LoRaWAN ultrasonic nodes feeding real-time water quality graphs and overflow alarms.',
    null,
    'team', 'under_review', md5('user:nikhil@svce.ac.in')::uuid, md5('team:greengrid')::uuid, md5('dept:CSE')::uuid,
    'https://github.com/nikhil-buildx/waterwatch', 'https://github.com/nikhil-buildx/waterwatch',
    null, 0,
    now() - interval '2 days', null, null, null
  ),
  (
    md5('proj:labbook')::uuid, 'labbook-qr', 'LabBook Equipment Manager',
    'QR checkout and calibration tracker for ECE & IoT lab instruments.',
    'Shared oscilloscopes and multimeters go uncalibrated due to manual paper logs.',
    'Scan-to-borrow workflow with overdue reminders and calibration history.',
    'Tracks 140+ lab instruments across 3 electronics laboratories.',
    'solo', 'approved', md5('user:arjun@svce.ac.in')::uuid, null, md5('dept:ECE')::uuid,
    'https://github.com/arjun-svce/labbook-qr', 'https://github.com/arjun-svce/labbook-qr',
    null, 0,
    now() - interval '5 days', now() - interval '1 day', null, null
  ),
  (
    md5('proj:examprep')::uuid, 'examprep-rag', 'ExamPrep Syllabus Copilot',
    'Citation-backed question bank assistant for university end-semester prep.',
    'Students waste hours searching scattered PDFs for past-paper topic breakdowns.',
    'Hybrid Postgres full-text + vector retrieval citing exact unit and syllabus pages.',
    null,
    'solo', 'draft', md5('user:nikhil@svce.ac.in')::uuid, null, md5('dept:CSE')::uuid,
    'https://github.com/nikhil-buildx/examprep-rag', 'https://github.com/nikhil-buildx/examprep-rag',
    null, 0,
    null, null, null, null
  )
on conflict (id) do nothing;

insert into public.project_members (project_id, profile_id, role, role_label) values
  (md5('proj:greengrid')::uuid, md5('user:nikhil@svce.ac.in')::uuid, 'lead', 'Team Lead'),
  (md5('proj:greengrid')::uuid, md5('user:hema@svce.ac.in')::uuid, 'member', 'Co-Developer'),
  (md5('proj:signbridge')::uuid, md5('user:hema@svce.ac.in')::uuid, 'lead', 'Team Lead'),
  (md5('proj:signbridge')::uuid, md5('user:nikhil@svce.ac.in')::uuid, 'member', 'Frontend Developer'),
  (md5('proj:studysync')::uuid, md5('user:nikhil@svce.ac.in')::uuid, 'lead', 'Creator'),
  (md5('proj:busbuddy')::uuid, md5('user:nikhil@svce.ac.in')::uuid, 'lead', 'Team Lead'),
  (md5('proj:meditrack')::uuid, md5('user:arjun@svce.ac.in')::uuid, 'lead', 'Creator'),
  (md5('proj:cropdoctor')::uuid, md5('user:hema@svce.ac.in')::uuid, 'lead', 'Team Lead'),
  (md5('proj:cropdoctor')::uuid, md5('user:nikhil@svce.ac.in')::uuid, 'member', 'Cloud & API'),
  (md5('proj:safewalk')::uuid, md5('user:kavya@svce.ac.in')::uuid, 'lead', 'Creator'),
  (md5('proj:waterwatch')::uuid, md5('user:nikhil@svce.ac.in')::uuid, 'lead', 'Team Lead'),
  (md5('proj:waterwatch')::uuid, md5('user:hema@svce.ac.in')::uuid, 'member', 'Analytics'),
  (md5('proj:labbook')::uuid, md5('user:arjun@svce.ac.in')::uuid, 'lead', 'Creator'),
  (md5('proj:examprep')::uuid, md5('user:nikhil@svce.ac.in')::uuid, 'lead', 'Creator')
on conflict do nothing;

insert into public.team_invites (team_id, project_id, email, invitee_name, role_label, department_id, invited_by, token)
values (
  md5('team:busbuddy')::uuid, md5('proj:busbuddy')::uuid, 'kavya@svce.ac.in',
  'Kavya Srinivasan', 'UI/UX Designer', md5('dept:IT')::uuid,
  md5('user:nikhil@svce.ac.in')::uuid, 'sample-invite-token-busbuddy-001'
) on conflict do nothing;

insert into public.project_tags (project_id, tag_id)
select md5('proj:greengrid')::uuid, id from public.tags where slug in ('iot', 'sustainability-cat')
on conflict do nothing;
insert into public.project_tags (project_id, tag_id)
select md5('proj:meditrack')::uuid, id from public.tags where slug in ('healthcare-cat', 'web-development')
on conflict do nothing;
insert into public.project_tags (project_id, tag_id)
select md5('proj:cropdoctor')::uuid, id from public.tags where slug in ('ai-ml', 'sustainability-cat')
on conflict do nothing;
insert into public.project_tags (project_id, tag_id)
select md5('proj:safewalk')::uuid, id from public.tags where slug in ('mobile-development', 'cybersecurity')
on conflict do nothing;

insert into public.project_tech_stacks (project_id, tech_stack_id)
select md5('proj:greengrid')::uuid, id from public.tech_stacks where slug in ('next-js', 'supabase', 'python', 'arduino')
on conflict do nothing;
insert into public.project_tech_stacks (project_id, tech_stack_id)
select md5('proj:cropdoctor')::uuid, id from public.tech_stacks where slug in ('python', 'pytorch', 'flutter')
on conflict do nothing;
insert into public.project_tech_stacks (project_id, tech_stack_id)
select md5('proj:meditrack')::uuid, id from public.tech_stacks where slug in ('next-js', 'supabase', 'typescript')
on conflict do nothing;
insert into public.project_tech_stacks (project_id, tech_stack_id)
select md5('proj:safewalk')::uuid, id from public.tech_stacks where slug in ('react', 'typescript', 'supabase')
on conflict do nothing;

insert into public.project_reviews (id, project_id, reviewer_id, rubric_id, decision, feedback, required_changes, total_score)
values (
  md5('rev:studysync')::uuid, md5('proj:studysync')::uuid, md5('user:mentor.cse@svce.ac.in')::uuid,
  '00000000-0000-4000-8000-0000000000a1', 'request_revision',
  'Great start! Please attach a 1-minute demo walkthrough and architecture diagram.',
  '["Add demo video URL", "Include database schema screenshot"]'::jsonb, 7.2
) on conflict (id) do nothing;

insert into public.project_comments (id, project_id, author_id, parent_id, body, is_internal) values
  (md5('cmt:1')::uuid, md5('proj:greengrid')::uuid, md5('user:arjun@svce.ac.in')::uuid, null, 'Impressive telemetry accuracy! How did you calibrate the CT clamps?', false),
  (md5('cmt:2')::uuid, md5('proj:greengrid')::uuid, md5('user:nikhil@svce.ac.in')::uuid, md5('cmt:1')::uuid, 'We benchmarked against a clamp multimeter across 5 load levels.', false)
on conflict (id) do nothing;

insert into public.project_comment_likes (comment_id, profile_id) values
  (md5('cmt:1')::uuid, md5('user:nikhil@svce.ac.in')::uuid),
  (md5('cmt:1')::uuid, md5('user:hema@svce.ac.in')::uuid)
on conflict do nothing;

-- ---------------------------------------------------------------------------
-- 4. Networking (Directional Following / Followers)
-- ---------------------------------------------------------------------------
insert into public.connections (follower_id, following_id, kind, status) values
  (md5('user:nikhil@svce.ac.in')::uuid, md5('user:hema@svce.ac.in')::uuid, 'follow', 'accepted'),
  (md5('user:nikhil@svce.ac.in')::uuid, md5('user:arjun@svce.ac.in')::uuid, 'follow', 'accepted'),
  (md5('user:hema@svce.ac.in')::uuid, md5('user:nikhil@svce.ac.in')::uuid, 'follow', 'accepted'),
  (md5('user:kavya@svce.ac.in')::uuid, md5('user:nikhil@svce.ac.in')::uuid, 'follow', 'accepted')
on conflict do nothing;

-- ---------------------------------------------------------------------------
-- 5. Events, Certificates, Guidance/Support Tickets, FAQs & Notifications
-- ---------------------------------------------------------------------------
insert into public.events (id, slug, title, type, summary, starts_at, ends_at, venue, capacity, registration_url, status) values
  (md5('evt:ai-workshop')::uuid, 'build-with-ai-2026', 'Build with AI — Hands-on Workshop', 'workshop', 'Ship your first RAG assistant in an afternoon.', now() + interval '10 days', now() + interval '10 days 4 hours', 'CSE Seminar Hall', 120, null, 'published'),
  (md5('evt:demo-day')::uuid, 'demo-day-2027', 'BuildX Annual Demo Day', 'demo_day', 'Showcase verified student products to alumni and recruiters.', now() + interval '35 days', now() + interval '35 days 6 hours', 'Convention Centre', 400, 'https://buildxsvce.me/events/demo-day-2027', 'published'),
  (md5('evt:hackathon')::uuid, 'buildx-hackathon-2026', 'BuildX Hackathon 2026', 'hackathon', '36 hours, 60 student teams, one campus.', now() - interval '35 days', now() - interval '33 days', 'SVCE Main Auditorium', 300, null, 'published')
on conflict (id) do nothing;

insert into public.event_registrations (event_id, profile_id, status) values
  (md5('evt:ai-workshop')::uuid, md5('user:nikhil@svce.ac.in')::uuid, 'registered'),
  (md5('evt:hackathon')::uuid, md5('user:nikhil@svce.ac.in')::uuid, 'attended')
on conflict do nothing;

insert into public.certificates (code, template_id, recipient_id, recipient_name, title, event_id, project_id, hash, status, issued_at) values
  ('BX-2026-7K3QF9', '00000000-0000-4000-8000-0000000000c1', md5('user:nikhil@svce.ac.in')::uuid, 'K. Nikhil', 'Best Sustainability Project — BuildX Demo Day', md5('evt:hackathon')::uuid, md5('proj:greengrid')::uuid, encode(extensions.digest('BX-2026-7K3QF9|nikhil', 'sha256'), 'hex'), 'valid', now() - interval '12 days'),
  ('BX-2026-4H8VN2', '00000000-0000-4000-8000-0000000000c1', md5('user:nikhil@svce.ac.in')::uuid, 'K. Nikhil', 'Finalist — BuildX Campus Hackathon 2026', md5('evt:hackathon')::uuid, md5('proj:signbridge')::uuid, encode(extensions.digest('BX-2026-4H8VN2|nikhil', 'sha256'), 'hex'), 'valid', now() - interval '30 days'),
  ('BX-2026-9T5XM7', '00000000-0000-4000-8000-0000000000c1', md5('user:nikhil@svce.ac.in')::uuid, 'K. Nikhil', 'Edge AI & Cloud Bootcamp Completion', md5('evt:ai-workshop')::uuid, md5('proj:cropdoctor')::uuid, encode(extensions.digest('BX-2026-9T5XM7|nikhil', 'sha256'), 'hex'), 'valid', now() - interval '45 days'),
  ('BX-2026-3P6QR1', '00000000-0000-4000-8000-0000000000c1', md5('user:hema@svce.ac.in')::uuid, 'Hema Sri', 'Best AI Innovation — BuildX Demo Day', md5('evt:hackathon')::uuid, md5('proj:cropdoctor')::uuid, encode(extensions.digest('BX-2026-3P6QR1|hema', 'sha256'), 'hex'), 'valid', now() - interval '12 days')
on conflict (code) do nothing;

insert into public.faqs (id, question, answer_html, category, position, is_published) values
  (md5('faq:verification')::uuid, 'How does Admin Verification work on Build-X?', '<p>When you upload a complete project, it enters the Build-X Administrator review queue. Admins verify repositories, demos, and team contributions within 48 hours.</p>', 'verification', 1, true),
  (md5('faq:guidance')::uuid, 'Can incomplete or early-stage projects request Admin Guidance?', '<p>Yes. Switch to Request Guidance in Upload Project or open the Guidance page to connect with faculty mentors.</p>', 'guidance', 2, true)
on conflict (id) do nothing;

insert into public.support_tickets (id, subject, kind, department_id, project_id, abstract, contact_phone, repo_url, status, requester_id, requester_email, resolved_at) values
  (md5('tkt:guidance1')::uuid, 'ESP32 MQTT packet drops on campus Wi-Fi', 'guidance', md5('dept:CSE')::uuid, md5('proj:busbuddy')::uuid, 'BusBuddy nodes disconnect when roaming between access points.', '+91 9391353310', 'https://github.com/nikhil-buildx/busbuddy', 'pending', md5('user:nikhil@svce.ac.in')::uuid, 'nikhil@svce.ac.in', null),
  (md5('tkt:guidance2')::uuid, 'LoRaWAN gateway antenna placement for WaterWatch', 'guidance', md5('dept:CSE')::uuid, md5('proj:waterwatch')::uuid, 'Ultrasonic telemetry from Block C rooftop drops packets during peak interference.', '+91 9391353310', 'https://github.com/nikhil-buildx/waterwatch', 'open', md5('user:nikhil@svce.ac.in')::uuid, 'nikhil@svce.ac.in', null),
  (md5('tkt:guidance3')::uuid, 'Pgvector indexing speed for ExamPrep PDF chunks', 'guidance', md5('dept:CSE')::uuid, md5('proj:examprep')::uuid, 'Similarity queries exceed 800ms once 20,000 syllabus chunks are indexed.', '+91 9391353310', 'https://github.com/nikhil-buildx/examprep-rag', 'pending', md5('user:nikhil@svce.ac.in')::uuid, 'nikhil@svce.ac.in', null),
  (md5('tkt:guidance4')::uuid, 'WebSocket auth token refresh in StudySync rooms', 'guidance', md5('dept:CSE')::uuid, md5('proj:studysync')::uuid, 'Long Pomodoro sessions lose Realtime channel auth after 60 minutes.', '+91 9391353310', 'https://github.com/nikhil-buildx/studysync', 'resolved', md5('user:nikhil@svce.ac.in')::uuid, 'nikhil@svce.ac.in', now() - interval '2 days'),
  (md5('tkt:guidance5')::uuid, 'CT clamp calibration curve for 3-phase lab panels', 'guidance', md5('dept:CSE')::uuid, md5('proj:greengrid')::uuid, 'Non-linear ADC readings below 1.2A on 30A split-core transformers.', '+91 9391353310', 'https://github.com/nikhil-buildx/greengrid-campus', 'closed', md5('user:nikhil@svce.ac.in')::uuid, 'nikhil@svce.ac.in', now() - interval '10 days')
on conflict (id) do nothing;

insert into public.ticket_messages (id, ticket_id, author_id, body, is_internal) values
  (md5('tmsg:1')::uuid, md5('tkt:guidance1')::uuid, md5('user:nikhil@svce.ac.in')::uuid, 'PubSubClient disconnects for ~25s while moving past Block B.', false),
  (md5('tmsg:2')::uuid, md5('tkt:guidance1')::uuid, md5('user:mentor.cse@svce.ac.in')::uuid, 'Enable cleanSession=false and buffer GPS coordinates in RTC memory during reconnects.', false),
  (md5('tmsg:3')::uuid, md5('tkt:guidance2')::uuid, md5('user:nikhil@svce.ac.in')::uuid, 'Should we mount the LoRa gateway on the CSE terrace or 4th-floor balcony for line of sight?', false),
  (md5('tmsg:4')::uuid, md5('tkt:guidance2')::uuid, md5('user:mentor.cse@svce.ac.in')::uuid, 'Mount on the CSE terrace mast with a 5dBi fiberglass omni antenna; check lab key access with Room 3112.', false),
  (md5('tmsg:5')::uuid, md5('tkt:guidance3')::uuid, md5('user:nikhil@svce.ac.in')::uuid, 'Sequential scan is occurring even with an ivfflat index on the embeddings column.', false),
  (md5('tmsg:6')::uuid, md5('tkt:guidance3')::uuid, md5('user:mentor.cse@svce.ac.in')::uuid, 'Switch to an HNSW index (`m=16, ef_construction=64`) and filter by department_id before ordering by cosine distance.', false),
  (md5('tmsg:7')::uuid, md5('tkt:guidance4')::uuid, md5('user:nikhil@svce.ac.in')::uuid, 'Realtime presence drops after the JWT expires mid-session.', false),
  (md5('tmsg:8')::uuid, md5('tkt:guidance4')::uuid, md5('user:mentor.cse@svce.ac.in')::uuid, 'Call `supabase.realtime.setAuth(session.access_token)` inside `onAuthStateChange` on `TOKEN_REFRESHED`.', false),
  (md5('tmsg:9')::uuid, md5('tkt:guidance5')::uuid, md5('user:nikhil@svce.ac.in')::uuid, 'Readings below 1.2A drift by 12% on ESP32 ADC1.', false),
  (md5('tmsg:10')::uuid, md5('tkt:guidance5')::uuid, md5('user:mentor.cse@svce.ac.in')::uuid, 'Use an ADS1115 16-bit external ADC over I2C with a 33-ohm burden resistor for low-current accuracy.', false)
on conflict (id) do nothing;

insert into public.notifications (user_id, type, title, body, href, dedupe_key) values
  (md5('user:nikhil@svce.ac.in')::uuid, 'project.status_changed', '"GreenGrid Campus" is now featured', 'Your team project is live on the showcase.', '/projects/' || md5('proj:greengrid')::uuid::text, 'featured:greengrid'),
  (md5('user:nikhil@svce.ac.in')::uuid, 'guidance.response', 'Prof. Karthik Iyer replied to your guidance request', 'Enable cleanSession=false and buffer GPS coordinates.', '/guidance', 'guidance:reply1')
on conflict do nothing;

do $$ begin
  if exists (
    select 1 from pg_trigger
    where tgname = 'on_project_status_changed'
      and tgrelid = 'public.project_status_history'::regclass
  ) then
    alter table public.project_status_history enable trigger on_project_status_changed;
  end if;
  if exists (
    select 1 from pg_trigger
    where tgname = 'on_team_invite_created'
      and tgrelid = 'public.team_invites'::regclass
  ) then
    alter table public.team_invites enable trigger on_team_invite_created;
  end if;
end $$;

select set_config('buildx.status_transition', 'off', false);
commit;
