-- =============================================================================
-- Build-X: Guilds Sample Data + Existing User Mobile Number Backfill
-- =============================================================================
-- Run AFTER:
--   1. supabase/migrations/20261221000001_teams_and_notifications.sql
--   2. supabase/migrations/20261221000002_profile_names_and_phone.sql
--   3. supabase/migrations/20261221000003_guilds_and_team_management.sql
--   4. supabase/migrations/20261221000004_guild_problem_statement_and_verified_team.sql
--   5. Your existing users / student seed (e.g. help-support-demo.sql / csm_2024_students_seed.sql)
--
-- Safe & repeatable: uses ONLY existing users already present in `public.profiles`.
-- Teams are created ONLY for `verified` Guild projects (pending projects wait for admin verification).
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. Ensure every existing user in public.profiles has a valid 10-digit mobile number
-- -----------------------------------------------------------------------------
WITH numbered_missing AS (
  SELECT
    id,
    row_number() OVER (ORDER BY created_at ASC, id ASC) AS rn
  FROM public.profiles
  WHERE phone IS NULL OR trim(phone) = ''
)
UPDATE public.profiles p
SET
  phone = '+91 98' || lpad((10000000 + numbered_missing.rn)::text, 8, '0'),
  updated_at = now()
FROM numbered_missing
WHERE p.id = numbered_missing.id;

-- Keep auth.users user_metadata.phone synced for those users
UPDATE auth.users u
SET raw_user_meta_data = jsonb_set(
  COALESCE(u.raw_user_meta_data, '{}'::jsonb),
  '{phone}',
  to_jsonb(p.phone),
  true
)
FROM public.profiles p
WHERE u.id = p.id
  AND p.phone IS NOT NULL
  AND trim(p.phone) <> ''
  AND COALESCE(u.raw_user_meta_data->>'phone', '') = '';

-- -----------------------------------------------------------------------------
-- 2. Seed Guilds Collaboration Projects & Verified Teams from Existing Users
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  v_student_ids uuid[];
  v_student_names text[];
  v_student_rolls text[];
  v_student_depts text[];
  v_student_phones text[];
  v_student_count integer;
  v_idx integer;
  v_pick integer;
  v_author_id uuid;
  v_author_name text;
  v_author_roll text;
  v_author_dept text;
  v_author_phone text;
  v_team_id uuid;
  v_team_slug text;
  v_fallback_dept text;
  v_sample record;
BEGIN
  SELECT
    array_agg(p.id ORDER BY p.created_at ASC, p.full_name ASC),
    array_agg(
      COALESCE(NULLIF(trim(concat_ws(' ', p.first_name, p.last_name)), ''), p.full_name)
      ORDER BY p.created_at ASC, p.full_name ASC
    ),
    array_agg(COALESCE(p.roll_number, '') ORDER BY p.created_at ASC, p.full_name ASC),
    array_agg(p.department_code ORDER BY p.created_at ASC, p.full_name ASC),
    array_agg(COALESCE(NULLIF(trim(p.phone), ''), '+91 9810000001') ORDER BY p.created_at ASC, p.full_name ASC)
  INTO
    v_student_ids,
    v_student_names,
    v_student_rolls,
    v_student_depts,
    v_student_phones
  FROM public.profiles p
  WHERE p.role = 'student' OR p.role IS NULL;

  v_student_count := COALESCE(array_length(v_student_ids, 1), 0);
  IF v_student_count = 0 THEN
    RAISE EXCEPTION 'No existing users found in public.profiles. Sign up or seed users first.';
  END IF;

  SELECT code INTO v_fallback_dept FROM public.departments ORDER BY code ASC LIMIT 1;

  v_idx := 0;
  FOR v_sample IN
    SELECT * FROM (
      VALUES
        (
          'web-cloud',
          'Web & Cloud',
          'CampusHelp Web Portal + AI RAG',
          'WebAssist AI Squad',
          'Students struggle to locate verified syllabus units and notes across scattered department portals.',
          'We built the Next.js + Supabase frontend and authentication for student course notes and need an AI/ML teammate to design a FastAPI RAG pipeline over syllabus PDFs.',
          'Need AI developer to integrate an LLM study assistant into our Next.js portal',
          'https://github.com/buildx-svce/webassist-rag',
          'verified',
          interval '5 days'
        ),
        (
          'ai-ml',
          'AI & Machine Learning',
          'Multimodal Sign Language Tutor',
          'VisionSign Builders',
          'Learners lack real-time visual feedback when practicing Indian Sign Language gestures independently.',
          'Our PyTorch + MediaPipe hand-pose classifier detects 45 ISL signs at 94% accuracy. We need a frontend/cloud collaborator to build a low-latency WebRTC practice dashboard.',
          'Looking for React UI & WebRTC engineer for real-time sign practice feedback',
          'https://github.com/buildx-svce/multimodal-sign-tutor',
          'verified',
          interval '4 days'
        ),
        (
          'iot',
          'IoT & Embedded Systems',
          'LoRaWAN Hostel Water Tank Telemetry',
          'AquaSense Hardware Crew',
          'Manual overhead tank checks lead to unexpected water shortages and pump overflows across hostel blocks.',
          'ESP32 + ultrasonic sensors stream tank fill levels over LoRaWAN. Seeking a cloud developer to build predictive refill charts and automated alerting.',
          'Need Cloud Dashboard & Alerting developer for ultrasonic sensor nodes',
          'https://github.com/buildx-svce/lorawan-water-telemetry',
          'verified',
          interval '3 days'
        ),
        (
          'healthcare',
          'Healthcare & MedTech',
          'Campus Infirmary Triage & ECG Screening',
          'VitalPulse MedTech Team',
          'Campus infirmaries lack rapid digital ECG screening before referring symptomatic students off-site.',
          'Built the digital intake app and Bluetooth pulse-ox/ECG capture workflow. Need a healthcare ML partner to validate arrhythmia scoring.',
          'Need ML engineer for 1D ECG arrhythmia pre-screening model',
          'https://github.com/buildx-svce/vitalpulse-triage',
          'verified',
          interval '3 days'
        ),
        (
          'cybersecurity',
          'Cybersecurity & Privacy',
          'Campus Phishing & URL Sandbox Analyzer',
          'ZeroTrust Guardians',
          'Students frequently click lookalike internship and scholarship URLs without automated threat checks.',
          'Static domain heuristics and SSL cert inspection APIs are live. Need a developer to package a lightweight browser extension warning students on suspicious links.',
          'Looking for browser extension & sandbox automation contributor',
          'https://github.com/buildx-svce/campus-phishing-shield',
          'verified',
          interval '2 days'
        ),
        (
          'sustainability',
          'Sustainability & CleanTech',
          'Solar Microgrid Load Balancer',
          'GreenWatt Engineers',
          'Campus rooftop solar inverters lack real-time demand forecasting to minimize peak grid draw.',
          'Collecting 15-minute inverter telemetry across Block A & B solar arrays. Looking for a data/ML teammate to forecast cloudy-day generation.',
          'Need time-series forecasting specialist for rooftop solar output',
          'https://github.com/buildx-svce/solar-microgrid-balancer',
          'verified',
          interval '2 days'
        ),
        (
          'robotics',
          'Robotics & Automation',
          'Autonomous Library Book Return Rover',
          'MechaNav Squad',
          'High return volume creates cart bottlenecks across multi-aisle engineering library shelves.',
          'Differential-drive chassis and barcode tray scanner are assembled. Seeking a ROS2 Nav2 developer for corridor SLAM obstacle avoidance.',
          'Need ROS2 SLAM & LiDAR obstacle avoidance contributor',
          'https://github.com/buildx-svce/library-return-rover',
          'verified',
          interval '1 day'
        ),
        (
          'mobile-apps',
          'Mobile Applications',
          'SVCE Shuttle Live ETA App',
          'CampusCommute Mobile',
          'Commuters lack live bus route ETAs across early morning and late lab shifts.',
          'Flutter passenger UI and map markers are built. Need a backend collaborator to handle GPS WebSocket broadcasts and push notifications.',
          'Looking for backend Geo-fence & push notification developer',
          'https://github.com/buildx-svce/svce-shuttle-eta',
          'verified',
          interval '1 day'
        ),
        (
          'fintech-blockchain',
          'FinTech & Web3',
          'Verifiable Club Hackathon Certificates',
          'TrustLedger Collective',
          'External recruiters need one-click cryptographic proof of student hackathon placements.',
          'Designed JSON-LD credential metadata and QR verification layout. Seeking a Web3 developer to help sign issuance hashes cleanly.',
          'Need Solidity / EIP-712 verification UI integration help',
          'https://github.com/buildx-svce/verifiable-hack-certs',
          'pending_verification',
          interval '12 hours'
        ),
        (
          'ar-vr',
          'AR / VR & Simulation',
          'Interactive Digital Logic Gate AR Lab',
          'SpatialCircuits Studio',
          'First-year students need visual debugging aid when wiring multi-chip breadboard logic gates.',
          'Core truth-table simulator works in TypeScript. Looking for an AR/VR teammate to overlay virtual ICs on camera feeds.',
          'Looking for Three.js / WebXR shader and breadboard physics help',
          'https://github.com/buildx-svce/logic-gate-ar-lab',
          'pending_verification',
          interval '6 hours'
        )
    ) AS s(
      domain_slug,
      domain_name,
      project_title,
      team_name,
      problem_statement,
      abstract,
      subject,
      repo_url,
      status,
      age_offset
    )
  LOOP
    v_idx := v_idx + 1;
    v_pick := ((v_idx - 1) % v_student_count) + 1;

    v_author_id := v_student_ids[v_pick];
    v_author_name := v_student_names[v_pick];
    v_author_roll := v_student_rolls[v_pick];
    v_author_dept := COALESCE(v_student_depts[v_pick], v_fallback_dept);
    v_author_phone := v_student_phones[v_pick];
    v_team_id := NULL;

    -- Create team ONLY for admin-verified Guild posts
    IF v_sample.status = 'verified' THEN
      v_team_slug := 'guild-team-' || v_sample.domain_slug;

      INSERT INTO public.teams (id, name, slug, description, department_code, created_by, created_at)
      VALUES (
        gen_random_uuid(),
        v_sample.team_name,
        v_team_slug,
        v_sample.domain_name || ' Guild · ' || v_sample.project_title,
        v_author_dept,
        v_author_id,
        now() - v_sample.age_offset
      )
      ON CONFLICT (slug) DO UPDATE
        SET name = EXCLUDED.name,
            description = EXCLUDED.description
      RETURNING id INTO v_team_id;

      INSERT INTO public.team_members (team_id, user_id, name, roll_number, role, role_label)
      VALUES (v_team_id, v_author_id, v_author_name, v_author_roll, 'lead', 'Team Lead')
      ON CONFLICT (team_id, user_id) DO NOTHING;
    END IF;

    IF NOT EXISTS (
      SELECT 1
      FROM public.guild_posts gp
      WHERE gp.domain_slug = v_sample.domain_slug
        AND gp.project_title = v_sample.project_title
    ) THEN
      INSERT INTO public.guild_posts (
        domain_slug,
        domain_name,
        author_id,
        department_code,
        team_id,
        team_name,
        contact_phone,
        project_title,
        problem_statement,
        subject,
        abstract,
        repo_url,
        status,
        verified_at,
        created_at,
        updated_at
      )
      VALUES (
        v_sample.domain_slug,
        v_sample.domain_name,
        v_author_id,
        v_author_dept,
        v_team_id,
        v_sample.team_name,
        v_author_phone,
        v_sample.project_title,
        v_sample.problem_statement,
        v_sample.subject,
        v_sample.abstract,
        v_sample.repo_url,
        v_sample.status,
        CASE WHEN v_sample.status = 'verified' THEN now() - v_sample.age_offset ELSE NULL END,
        now() - v_sample.age_offset,
        now() - v_sample.age_offset
      );
    END IF;
  END LOOP;
END $$;

COMMIT;
