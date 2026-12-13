-- =============================================================================
-- Build-X Full Demo Portfolio Seed (Idempotent Additive Seed)
-- =============================================================================
-- Run AFTER all migrations (up through 20261213000002) and help-support-demo.sql.
-- Populates:
--   * Exact 20 projects for Demo Student One (0101):
--       4 Drafts + 4 In Review + 4 Revision Required + 4 Unverified + 4 Verified
--   * Admin review feedback & status history for Revision Required projects
--   * Minimum 3 teams for Demo Student One (4 total teams)
--   * Minimum 5 verified projects for each of the 6 organizations (30 org projects)
--   * Priority-ordered Upcoming, Ongoing & Completed events for every organization
-- =============================================================================

BEGIN;

-- Link Demo Student One's existing published project (0201) to SVCE Robotics Club
UPDATE public.projects
SET organization_id = 'org-robotics'
WHERE id = '00000000-0000-4000-8000-000000000201';

-- -----------------------------------------------------------------------------
-- 1. Additional Projects for Demo Student One (brings Student One total to 20)
--    Already seeded in help-support-demo.sql:
--      - 0201 (published -> Verified #1, org-robotics)
--      - 0202 (draft -> Draft #1)
-- -----------------------------------------------------------------------------
INSERT INTO public.projects (
  id, slug, title, tagline, problem, solution, impact, kind, status,
  owner_id, department_code, organization_id, academic_year_label, repo_url, demo_url,
  cover_url, images, techs, tags, upvote_count, readiness_score, verified_by,
  submitted_at, published_at, created_at, updated_at
)
VALUES
  -- === DRAFTS (#2, #3, #4) ===
  (
    '00000000-0000-4000-8000-000000000206',
    'svce-exam-seating-planner',
    'Exam Seating & Invigilation Planner',
    'Automated classroom seat allocation and invigilator roster generator.',
    'Exam coordinators manually assign 1,200+ roll numbers across 40 halls every semester.',
    'Constraint solver balancing branch mixing and faculty duty quotas with PDF exports.',
    'Estimated to save 12 hours of manual coordination per exam cycle.',
    'solo', 'draft', '00000000-0000-4000-8000-000000000101', 'CSE', NULL, '2026–27',
    'https://github.com/buildx-svce/exam-seating-planner', NULL,
    '/images/covers/code.svg',
    '[{"url":"/images/covers/code.svg","alt":"Seating matrix preview"},{"url":"/images/covers/ai.svg","alt":"Solver dashboard"}]'::jsonb,
    ARRAY['Next.js', 'TypeScript', 'Python'],
    '[{"name":"Web & Cloud","slug":"web-cloud","kind":"category"}]'::jsonb,
    0, NULL, NULL, NULL, NULL, NOW() - interval '6 days', NOW() - interval '2 days'
  ),
  (
    '00000000-0000-4000-8000-000000000207',
    'hostel-laundry-slot-tracker',
    'Hostel Laundry Slot Tracker',
    'Real-time washer availability and student queue reservation tracker.',
    'Students walk across hostel blocks only to find machines occupied.',
    'Vibration sensor ESP8266 node streaming cycle timers into a PWA queue.',
    'Prototype tested in Block B laundry bay.',
    'team', 'draft', '00000000-0000-4000-8000-000000000101', 'CSE', NULL, '2026–27',
    'https://github.com/buildx-svce/hostel-laundry-tracker', NULL,
    '/images/covers/drone.svg',
    '[{"url":"/images/covers/drone.svg","alt":"Sensor enclosure"},{"url":"/images/covers/code.svg","alt":"PWA timer screen"}]'::jsonb,
    ARRAY['ESP32', 'React', 'Postgres'],
    '[{"name":"IoT","slug":"iot","kind":"category"}]'::jsonb,
    0, NULL, NULL, NULL, NULL, NOW() - interval '5 days', NOW() - interval '1 day'
  ),
  (
    '00000000-0000-4000-8000-000000000208',
    'syllabus-flashcard-generator',
    'R23 Syllabus Flashcard Studio',
    'Spaced-repetition study deck builder tuned to JNTUA/SVCE regulation units.',
    'Students struggle to condense dense 5-unit textbooks before midterms.',
    'Structured unit-wise flashcard generator exporting Anki-compatible decks.',
    'In early UI prototyping.',
    'solo', 'draft', '00000000-0000-4000-8000-000000000101', 'CSE', NULL, '2026–27',
    'https://github.com/buildx-svce/syllabus-flashcards', NULL,
    '/images/covers/ai.svg',
    '[{"url":"/images/covers/ai.svg","alt":"Flashcard study view"},{"url":"/images/covers/health.svg","alt":"Progress tracker"}]'::jsonb,
    ARRAY['Next.js', 'TypeScript'],
    '[{"name":"EdTech","slug":"edtech","kind":"category"}]'::jsonb,
    0, NULL, NULL, NULL, NULL, NOW() - interval '4 days', NOW() - interval '12 hours'
  ),

  -- === IN REVIEW (#1 - #4) ===
  (
    '00000000-0000-4000-8000-000000000209',
    'lab-equipment-checkout-ledger',
    'Lab Equipment Checkout Ledger',
    'QR-based oscilloscope, microcontroller, and sensor borrowing ledger.',
    'Paper lab registers lose track of borrowed kits across project teams.',
    'Supabase-backed QR scan checkout with overdue reminders and calibration logs.',
    'Piloted across ECE & CSE IoT labs.',
    'team', 'in_progress', '00000000-0000-4000-8000-000000000101', 'CSE', NULL, '2026–27',
    'https://github.com/buildx-svce/lab-checkout-ledger', 'https://lableder.buildxsvce.me',
    '/images/covers/code.svg',
    '[{"url":"/images/covers/code.svg","alt":"QR Scanner screen"},{"url":"/images/covers/drone.svg","alt":"Kit inventory"}]'::jsonb,
    ARRAY['Next.js', 'Postgres', 'TypeScript'],
    '[{"name":"Web & Cloud","slug":"web-cloud","kind":"category"}]'::jsonb,
    14, NULL, 'In Admin Review', NOW() - interval '3 days', NULL, NOW() - interval '9 days', NOW() - interval '1 day'
  ),
  (
    '00000000-0000-4000-8000-000000000210',
    'campus-power-fault-detector',
    'Substation Harmonic Fault Monitor',
    'Three-phase voltage sag and harmonic distortion detector for campus generators.',
    'Sudden feeder surges trip CNC and server rack UPS units without warning.',
    'STM32 FFT harmonic analyzer streaming live waveforms and SMS trip alerts.',
    'Benchmarked on 3-phase lab testbench.',
    'team', 'under_review', '00000000-0000-4000-8000-000000000101', 'EEE', NULL, '2026–27',
    'https://github.com/buildx-svce/harmonic-fault-monitor', NULL,
    '/images/covers/security.svg',
    '[{"url":"/images/covers/security.svg","alt":"FFT waveform alert"},{"url":"/images/covers/drone.svg","alt":"Hardware rig"}]'::jsonb,
    ARRAY['C++', 'Python', 'FastAPI'],
    '[{"name":"IoT","slug":"iot","kind":"category"}]'::jsonb,
    11, NULL, 'In Admin Review', NOW() - interval '2 days', NULL, NOW() - interval '8 days', NOW() - interval '18 hours'
  ),
  (
    '00000000-0000-4000-8000-000000000211',
    'peer-code-review-arena',
    'PeerCode Walkthrough Arena',
    'Structured asynchronous code review rubric and walkthrough annotations for clubs.',
    'First-year hackathon teams struggle to receive actionable PR feedback.',
    'Line-annotated walkthrough cards integrated with GitHub OAuth.',
    'Used during SVCE Coding Sprint.',
    'solo', 'in_progress', '00000000-0000-4000-8000-000000000101', 'CSE', NULL, '2026–27',
    'https://github.com/buildx-svce/peercode-arena', NULL,
    '/images/covers/code.svg',
    '[{"url":"/images/covers/code.svg","alt":"Diff annotation view"},{"url":"/images/covers/ai.svg","alt":"Checklist drawer"}]'::jsonb,
    ARRAY['React', 'TypeScript', 'Node.js'],
    '[{"name":"DevTools","slug":"devtools","kind":"category"}]'::jsonb,
    9, NULL, 'In Admin Review', NOW() - interval '30 hours', NULL, NOW() - interval '7 days', NOW() - interval '10 hours'
  ),
  (
    '00000000-0000-4000-8000-000000000212',
    'library-seat-occupancy-map',
    'Central Library Seat Heatmap',
    'Privacy-safe desk availability map for reading halls and quiet study bays.',
    'Students circle multiple floors searching for power-outlet seats during exams.',
    'IR table occupancy beacons publishing anonymized seat counts every 30 seconds.',
    'Tested in Ground Floor Reference Wing.',
    'team', 'under_review', '00000000-0000-4000-8000-000000000101', 'CSE', NULL, '2026–27',
    'https://github.com/buildx-svce/library-seat-map', NULL,
    '/images/covers/health.svg',
    '[{"url":"/images/covers/health.svg","alt":"Floor heatmap"},{"url":"/images/covers/code.svg","alt":"Occupancy timeline"}]'::jsonb,
    ARRAY['ESP32', 'Next.js', 'Tailwind'],
    '[{"name":"IoT","slug":"iot","kind":"category"}]'::jsonb,
    17, NULL, 'In Admin Review', NOW() - interval '20 hours', NULL, NOW() - interval '6 days', NOW() - interval '8 hours'
  ),

  -- === REVISION REQUIRED (#1 - #4) ===
  (
    '00000000-0000-4000-8000-000000000213',
    'edgeface-kiosk-check',
    'EdgeFace Lab Check-In',
    'Offline Raspberry Pi classroom attendance kiosk with anti-spoofing.',
    'Manual roll calls in 90-student labs take up to 10 minutes per session.',
    'MobileFaceNet ONNX model running locally on edge TPU with liveness detection.',
    'Benchmarked at 120ms per verification.',
    'solo', 'revision_required', '00000000-0000-4000-8000-000000000101', 'CSM', NULL, '2026–27',
    'https://github.com/buildx-svce/edgeface-kiosk', NULL,
    '/images/covers/security.svg',
    '[{"url":"/images/covers/security.svg","alt":"Kiosk interface"},{"url":"/images/covers/ai.svg","alt":"Liveness ROC chart"}]'::jsonb,
    ARRAY['Python', 'PyTorch'],
    '[{"name":"AI/ML","slug":"ai-ml","kind":"category"}]'::jsonb,
    6, 78, 'Demo Support Admin', NOW() - interval '5 days', NULL, NOW() - interval '12 days', NOW() - interval '1 day'
  ),
  (
    '00000000-0000-4000-8000-000000000214',
    'canteen-pre-order-queue',
    'Campus Canteen Pre-Order Queue',
    'Slot-based lunch pre-ordering and token pickup display for SVCE food court.',
    'Recess queues exceed 25 minutes causing students to miss afternoon labs.',
    'Order batching kitchen board with live UPI reconciliation webhook.',
    'Tested with 40 mock orders.',
    'team', 'revision_required', '00000000-0000-4000-8000-000000000101', 'CSE', NULL, '2026–27',
    'https://github.com/buildx-svce/canteen-queue', NULL,
    '/images/covers/code.svg',
    '[{"url":"/images/covers/code.svg","alt":"Kitchen display"},{"url":"/images/covers/health.svg","alt":"Menu UI"}]'::jsonb,
    ARRAY['Next.js', 'Postgres'],
    '[{"name":"Web & Cloud","slug":"web-cloud","kind":"category"}]'::jsonb,
    4, 74, 'Demo Support Admin', NOW() - interval '6 days', NULL, NOW() - interval '11 days', NOW() - interval '2 days'
  ),
  (
    '00000000-0000-4000-8000-000000000215',
    'solar-water-pump-scheduler',
    'Solar Irrigation Telemetry Node',
    'LoRaWAN soil-moisture & solar inverter scheduler for campus botanical gardens.',
    'Fixed sprinkler timers waste water during monsoon weeks.',
    'Soil moisture feedback loop modulating DC pump runtime automatically.',
    'Reduced irrigation pump hours by 31% in trial plot.',
    'team', 'revision_required', '00000000-0000-4000-8000-000000000101', 'ECE', NULL, '2026–27',
    'https://github.com/buildx-svce/solar-irrigation', NULL,
    '/images/covers/drone.svg',
    '[{"url":"/images/covers/drone.svg","alt":"LoRa sensor probe"},{"url":"/images/covers/code.svg","alt":"Moisture chart"}]'::jsonb,
    ARRAY['ESP32', 'Python'],
    '[{"name":"Sustainability","slug":"sustainability","kind":"category"}]'::jsonb,
    5, 76, 'Demo Support Admin', NOW() - interval '7 days', NULL, NOW() - interval '13 days', NOW() - interval '3 days'
  ),
  (
    '00000000-0000-4000-8000-000000000216',
    'zero-trust-lab-vpn',
    'Zero-Trust Campus GPU Cluster Tunnel',
    'Short-lived WireGuard session broker for ML lab workstations.',
    'Shared SSH passwords expose campus GPU nodes to credential reuse.',
    'OIDC-issued 4-hour ephemeral WireGuard keys tied to college emails.',
    'Deployed on 2 research servers.',
    'solo', 'revision_required', '00000000-0000-4000-8000-000000000101', 'CSE', NULL, '2026–27',
    'https://github.com/buildx-svce/zerotrust-gpu-tunnel', NULL,
    '/images/covers/security.svg',
    '[{"url":"/images/covers/security.svg","alt":"Key lease flow"},{"url":"/images/covers/code.svg","alt":"CLI output"}]'::jsonb,
    ARRAY['Go', 'TypeScript', 'Docker'],
    '[{"name":"Cybersecurity","slug":"cybersecurity","kind":"category"}]'::jsonb,
    8, 80, 'Demo Support Admin', NOW() - interval '8 days', NULL, NOW() - interval '15 days', NOW() - interval '4 days'
  ),

  -- === UNVERIFIED (#1 - #4) ===
  (
    '00000000-0000-4000-8000-000000000217',
    'campus-lost-and-found-hub',
    'SVCE Lost & Found Vision Hub',
    'Photo-matched lost ID card and gadget recovery board for security desks.',
    'Lost badges pile up across departments with no searchable visual catalog.',
    'CLIP image similarity matcher pairing found-item uploads with student reports.',
    'Ready for security desk verification.',
    'solo', 'unverified', '00000000-0000-4000-8000-000000000101', 'CSE', NULL, '2026–27',
    'https://github.com/buildx-svce/lost-found-vision', 'https://lostfound.buildxsvce.me',
    '/images/covers/ai.svg',
    '[{"url":"/images/covers/ai.svg","alt":"Visual search screen"},{"url":"/images/covers/code.svg","alt":"Claim verification"}]'::jsonb,
    ARRAY['Next.js', 'Python', 'Postgres'],
    '[{"name":"AI/ML","slug":"ai-ml","kind":"category"}]'::jsonb,
    0, NULL, 'Unverified', NOW() - interval '6 hours', NULL, NOW() - interval '2 days', NOW() - interval '6 hours'
  ),
  (
    '00000000-0000-4000-8000-000000000218',
    'autonomous-rover-slam-nav',
    'Campus Delivery Rover SLAM Stack',
    'ROS2 LiDAR mapping and waypoint obstacle avoidance for courtyard parcels.',
    'Inter-block document transport relies on manual runners throughout the day.',
    'RPLiDAR + Nav2 stack running on Jetson Orin Nano with geofenced speed caps.',
    'Completed indoor corridor autonomous loop.',
    'team', 'unverified', '00000000-0000-4000-8000-000000000101', 'CSE', NULL, '2026–27',
    'https://github.com/buildx-svce/rover-slam-nav', NULL,
    '/images/covers/drone.svg',
    '[{"url":"/images/covers/drone.svg","alt":"Rover chassis"},{"url":"/images/covers/code.svg","alt":"RViz SLAM map"}]'::jsonb,
    ARRAY['ROS2', 'C++', 'Python'],
    '[{"name":"Robotics","slug":"robotics","kind":"category"}]'::jsonb,
    0, NULL, 'Unverified', NOW() - interval '5 hours', NULL, NOW() - interval '3 days', NOW() - interval '5 hours'
  ),
  (
    '00000000-0000-4000-8000-000000000219',
    'placement-mock-interview-coach',
    'Placement Mock Interview Analyzer',
    'Audio fluency, STAR-method rubric, and DSA complexity walkthrough evaluator.',
    'Final-year students lack structured feedback before campus placement drives.',
    'Browser WebRTC recorder paired with rubric scoring and improvement checklist.',
    'Uploaded for initial Build-X verification.',
    'solo', 'unverified', '00000000-0000-4000-8000-000000000101', 'CSE', NULL, '2026–27',
    'https://github.com/buildx-svce/placement-coach', NULL,
    '/images/covers/health.svg',
    '[{"url":"/images/covers/health.svg","alt":"Interview score card"},{"url":"/images/covers/ai.svg","alt":"Rubric breakdown"}]'::jsonb,
    ARRAY['React', 'TypeScript', 'FastAPI'],
    '[{"name":"EdTech","slug":"edtech","kind":"category"}]'::jsonb,
    0, NULL, 'Unverified', NOW() - interval '3 hours', NULL, NOW() - interval '1 day', NOW() - interval '3 hours'
  ),
  (
    '00000000-0000-4000-8000-000000000220',
    'rainwater-tank-telemetry',
    'Rainwater Harvesting Tank Telemetry',
    'Ultrasonic reservoir level & turbidity alert dashboard for hostel blocks.',
    'Overflow during heavy rains and dry filters go unnoticed for days.',
    'LoRa ultrasonic depth probes with automatic sump pump valve alerts.',
    'Installed on Block A rooftop tank.',
    'team', 'unverified', '00000000-0000-4000-8000-000000000101', 'ECE', NULL, '2026–27',
    'https://github.com/buildx-svce/rainwater-telemetry', NULL,
    '/images/covers/code.svg',
    '[{"url":"/images/covers/code.svg","alt":"Tank depth trend"},{"url":"/images/covers/drone.svg","alt":"Ultrasonic probe"}]'::jsonb,
    ARRAY['ESP32', 'Next.js'],
    '[{"name":"Sustainability","slug":"sustainability","kind":"category"}]'::jsonb,
    0, NULL, 'Unverified', NOW() - interval '1 hour', NULL, NOW() - interval '1 day', NOW() - interval '1 hour'
  ),

  -- === VERIFIED (#2, #3, #4 for Demo Student One — also linked to organizations!) ===
  (
    '00000000-0000-4000-8000-000000000221',
    'stagecue-auditorium-lighting',
    'StageCue DMX Lighting & Cue Sync',
    'Browser-synchronized audio & DMX stage lighting controller for Aarambh fest.',
    'Manual stage cue sheets cause missed transitions during live cultural shows.',
    'WebMIDI + Art-Net controller syncing backstage script cues with spotlight presets.',
    'Operated across 14 live performances at Aarambh Annual Fest.',
    'team', 'published', '00000000-0000-4000-8000-000000000101', 'CSE', 'org-cultural', '2026–27',
    'https://github.com/buildx-svce/stagecue-dmx', 'https://stagecue.buildxsvce.me',
    '/images/covers/health.svg',
    '[{"url":"/images/covers/health.svg","alt":"Stage cue timeline"},{"url":"/images/covers/code.svg","alt":"DMX channel matrix"}]'::jsonb,
    ARRAY['TypeScript', 'React', 'WebMIDI'],
    '[{"name":"MediaTech","slug":"mediatech","kind":"category"}]'::jsonb,
    73, 94, 'Demo Support Admin', NOW() - interval '18 days', NOW() - interval '15 days', NOW() - interval '25 days', NOW() - interval '15 days'
  ),
  (
    '00000000-0000-4000-8000-000000000222',
    'pitchdeck-unit-economics-sim',
    'Startup Runway & Unit Economics Lab',
    'Interactive CAC/LTV and sensitivity modeler for SVCE E-Cell student founders.',
    'Early-stage student teams enter demo day without coherent financial projections.',
    'Scenario stress-tester generating investor-ready cohort charts and break-even tables.',
    'Used by 22 campus incubator teams.',
    'solo', 'featured', '00000000-0000-4000-8000-000000000101', 'CSE', 'org-enterprise', '2026–27',
    'https://github.com/buildx-svce/unit-economics-lab', 'https://ecellsim.buildxsvce.me',
    '/images/covers/ai.svg',
    '[{"url":"/images/covers/ai.svg","alt":"Cohort sensitivity graph"},{"url":"/images/covers/code.svg","alt":"Runway calculator"}]'::jsonb,
    ARRAY['Next.js', 'TypeScript', 'Tailwind'],
    '[{"name":"FinTech","slug":"fintech","kind":"category"}]'::jsonb,
    91, 96, 'Demo Support Admin', NOW() - interval '20 days', NOW() - interval '17 days', NOW() - interval '28 days', NOW() - interval '17 days'
  ),
  (
    '00000000-0000-4000-8000-000000000223',
    'campus-exhibition-raw-archiver',
    'ShutterVault RAW Photo Indexer',
    'EXIF-indexed campus event photo archive with face-blur privacy filter.',
    'Club photographers lose thousands of uncatalogued RAW images after fests.',
    'Automated EXIF & tag pipeline compressing web previews into Cloudflare R2.',
    'Indexed 6,400+ exhibition frames.',
    'team', 'approved', '00000000-0000-4000-8000-000000000101', 'CSE', 'org-photo', '2026–27',
    'https://github.com/buildx-svce/shuttervault-indexer', NULL,
    '/images/covers/code.svg',
    '[{"url":"/images/covers/code.svg","alt":"EXIF tag gallery"},{"url":"/images/covers/drone.svg","alt":"Exhibition contact sheet"}]'::jsonb,
    ARRAY['Python', 'Next.js', 'R2'],
    '[{"name":"MediaTech","slug":"mediatech","kind":"category"}]'::jsonb,
    58, 92, 'Demo Support Admin', NOW() - interval '22 days', NOW() - interval '19 days', NOW() - interval '30 days', NOW() - interval '19 days'
  )
ON CONFLICT (id) DO UPDATE SET
  status = EXCLUDED.status,
  organization_id = EXCLUDED.organization_id,
  images = EXCLUDED.images,
  verified_by = EXCLUDED.verified_by;

-- -----------------------------------------------------------------------------
-- 2. Verified Organization Projects (5 verified projects per organization across
--    all 6 organizations, owned by Demo Student Two (0102) & Three (0103)
--    alongside Student One's 4 linked org projects above -> 30 total!)
-- -----------------------------------------------------------------------------
INSERT INTO public.projects (
  id, slug, title, tagline, problem, solution, impact, kind, status,
  owner_id, department_code, organization_id, academic_year_label, repo_url, demo_url,
  cover_url, images, techs, tags, upvote_count, readiness_score, verified_by,
  submitted_at, published_at, created_at, updated_at
)
VALUES
  -- === SVCE Robotics Club (4 more + 0201 = 5 verified) ===
  ('00000000-0000-4000-8000-000000000301', 'org-bot-line-follower-pid', 'High-Speed PID Line Follower', 'Sub-10-second loop track bot with adaptive curve PID tuning.', 'Fixed PWM loops overshoot tight hairpin bends.', 'STM32 8-sensor array with live Bluetooth PID telemetry tuning.', 'Won 1st place at Regional Robocon.', 'team', 'published', '00000000-0000-4000-8000-000000000103', 'ECE', 'org-robotics', '2026–27', 'https://github.com/buildx-svce/pid-line-follower', NULL, '/images/covers/drone.svg', '[{"url":"/images/covers/drone.svg","alt":"PID Bot"},{"url":"/images/covers/code.svg","alt":"Telemetry"}]'::jsonb, ARRAY['C++', 'STM32'], '[{"name":"Robotics","slug":"robotics","kind":"category"}]'::jsonb, 48, 92, 'Demo Support Admin', NOW() - interval '25 days', NOW() - interval '20 days', NOW() - interval '30 days', NOW() - interval '20 days'),
  ('00000000-0000-4000-8000-000000000302', 'org-bot-hexapod-gait', '6-DOF Terrain Hexapod Walker', 'Inverse-kinematics walking spider bot for uneven rubble paths.', 'Wheeled rovers stall over campus steps and gravel.', '18-servo tripod gait controller with IMU balance stabilization.', 'Demonstrated at Robotics Open Lab.', 'team', 'published', '00000000-0000-4000-8000-000000000103', 'MECH', 'org-robotics', '2026–27', 'https://github.com/buildx-svce/hexapod-gait', NULL, '/images/covers/drone.svg', '[{"url":"/images/covers/drone.svg","alt":"Hexapod frame"}]'::jsonb, ARRAY['Python', 'ROS2'], '[{"name":"Robotics","slug":"robotics","kind":"category"}]'::jsonb, 55, 93, 'Demo Support Admin', NOW() - interval '24 days', NOW() - interval '19 days', NOW() - interval '29 days', NOW() - interval '19 days'),
  ('00000000-0000-4000-8000-000000000303', 'org-bot-agv-pallet', 'Warehouse AGV QR Navigator', 'Vision-guided mini forklift following floor AprilTags.', 'Manual material shuttle tests lack repeatability.', 'OpenCV AprilTag pose estimator driving differential stepper axles.', '0.8cm docking repeatability.', 'team', 'featured', '00000000-0000-4000-8000-000000000102', 'CSM', 'org-robotics', '2026–27', 'https://github.com/buildx-svce/agv-qr-nav', NULL, '/images/covers/ai.svg', '[{"url":"/images/covers/ai.svg","alt":"AprilTag tracking"}]'::jsonb, ARRAY['Python', 'OpenCV', 'ROS2'], '[{"name":"Robotics","slug":"robotics","kind":"category"}]'::jsonb, 67, 96, 'Demo Support Admin', NOW() - interval '23 days', NOW() - interval '18 days', NOW() - interval '28 days', NOW() - interval '18 days'),
  ('00000000-0000-4000-8000-000000000304', 'org-bot-drone-gimbal', 'Stabilized Inspection Drone Rig', 'Brushless 2-axis optical inspection quadcopter for solar rooftops.', 'Manual roof panel checks require scaffolding.', 'Pixhawk flight stack with thermal camera mount and waypoint planner.', 'Inspected Block 2 solar array.', 'team', 'published', '00000000-0000-4000-8000-000000000103', 'ECE', 'org-robotics', '2026–27', 'https://github.com/buildx-svce/solar-drone-rig', NULL, '/images/covers/drone.svg', '[{"url":"/images/covers/drone.svg","alt":"Quadcopter gimbal"}]'::jsonb, ARRAY['PX4', 'Python'], '[{"name":"Robotics","slug":"robotics","kind":"category"}]'::jsonb, 61, 94, 'Demo Support Admin', NOW() - interval '21 days', NOW() - interval '16 days', NOW() - interval '26 days', NOW() - interval '16 days'),

  -- === Aarambh Cultural Society (4 more + 0221 = 5 verified) ===
  ('00000000-0000-4000-8000-000000000305', 'org-cult-raga-tuner', 'Carnatic & Folk Raga Pitch Coach', 'Real-time tanpura drone and swara pitch accuracy visualizer.', 'Beginners practicing solo struggle to verify microtonal gamakas.', 'WebAudio YIN pitch detector mapped against reference raga scales.', 'Adopted by 45 society vocalists.', 'solo', 'published', '00000000-0000-4000-8000-000000000102', 'CSM', 'org-cultural', '2026–27', 'https://github.com/buildx-svce/raga-pitch-coach', NULL, '/images/covers/health.svg', '[{"url":"/images/covers/health.svg","alt":"Swara pitch graph"}]'::jsonb, ARRAY['TypeScript', 'WebAudio'], '[{"name":"MediaTech","slug":"mediatech","kind":"category"}]'::jsonb, 39, 90, 'Demo Support Admin', NOW() - interval '20 days', NOW() - interval '15 days', NOW() - interval '25 days', NOW() - interval '15 days'),
  ('00000000-0000-4000-8000-000000000306', 'org-cult-fest-schedule', 'Aarambh Fest Pass & Stage Guide', 'Live multi-stage fest schedule, performer bios, and auditorium seat map.', 'Printed fest brochures become outdated whenever slots shift.', 'Mobile-first Next.js timetable with push stage callouts.', 'Served 1,800+ fest attendees.', 'team', 'published', '00000000-0000-4000-8000-000000000102', 'CSM', 'org-cultural', '2026–27', 'https://github.com/buildx-svce/aarambh-stage-guide', NULL, '/images/covers/code.svg', '[{"url":"/images/covers/code.svg","alt":"Stage guide"}]'::jsonb, ARRAY['Next.js', 'Tailwind'], '[{"name":"Web & Cloud","slug":"web-cloud","kind":"category"}]'::jsonb, 52, 92, 'Demo Support Admin', NOW() - interval '19 days', NOW() - interval '14 days', NOW() - interval '24 days', NOW() - interval '14 days'),
  ('00000000-0000-4000-8000-000000000307', 'org-cult-script-prompter', 'Theatre Rehearsal Cue & Script App', 'Shared synchronized drama script highlighter for actors and sound crew.', 'Stage rehearsals lose sync between dialogue cues and SFX playback.', 'WebSocket-synced script scroll board for director, lighting, and sound desk.', 'Used for Annual Street Play.', 'team', 'approved', '00000000-0000-4000-8000-000000000103', 'ECE', 'org-cultural', '2026–27', 'https://github.com/buildx-svce/script-prompter', NULL, '/images/covers/ai.svg', '[{"url":"/images/covers/ai.svg","alt":"Script board"}]'::jsonb, ARRAY['React', 'Supabase'], '[{"name":"MediaTech","slug":"mediatech","kind":"category"}]'::jsonb, 33, 89, 'Demo Support Admin', NOW() - interval '18 days', NOW() - interval '13 days', NOW() - interval '22 days', NOW() - interval '13 days'),
  ('00000000-0000-4000-8000-000000000308', 'org-cult-costume-inventory', 'Cultural Props & Costume Registry', 'QR inventory tracker for classical costumes, instruments, and stage props.', 'Club gear goes missing between inter-college competitions.', 'Deposit & return log per student event coordinator.', 'Zero lost props in 2026.', 'solo', 'published', '00000000-0000-4000-8000-000000000102', 'CSM', 'org-cultural', '2026–27', 'https://github.com/buildx-svce/costume-registry', NULL, '/images/covers/code.svg', '[{"url":"/images/covers/code.svg","alt":"Inventory cards"}]'::jsonb, ARRAY['Next.js', 'Postgres'], '[{"name":"Web & Cloud","slug":"web-cloud","kind":"category"}]'::jsonb, 27, 88, 'Demo Support Admin', NOW() - interval '17 days', NOW() - interval '12 days', NOW() - interval '20 days', NOW() - interval '12 days'),

  -- === Entrepreneurship Cell (4 more + 0222 = 5 verified) ===
  ('00000000-0000-4000-8000-000000000309', 'org-ecell-founder-match', 'Campus Co-Founder Matchmaker', 'Skill-complementarity directory matching tech builders with product leads.', 'Student founders struggle to find hardware or design co-founders.', 'Structured venture-stage profiles with direct team invite workflows.', 'Formed 9 hackathon startups.', 'team', 'published', '00000000-0000-4000-8000-000000000102', 'CSM', 'org-enterprise', '2026–27', 'https://github.com/buildx-svce/cofounder-match', NULL, '/images/covers/ai.svg', '[{"url":"/images/covers/ai.svg","alt":"Matchmaker grid"}]'::jsonb, ARRAY['Next.js', 'Postgres'], '[{"name":"Web & Cloud","slug":"web-cloud","kind":"category"}]'::jsonb, 64, 94, 'Demo Support Admin', NOW() - interval '20 days', NOW() - interval '15 days', NOW() - interval '25 days', NOW() - interval '15 days'),
  ('00000000-0000-4000-8000-000000000310', 'org-ecell-pitch-timer', 'Demo Day Pitch Deck & Q&A Timer', 'Stage countdown buzzer and judge scorecard aggregator for Startup Saturdays.', 'Live founder pitches routinely overrun 5-minute demo windows.', 'Synced projector countdown bar and instant jury rubric scoring sheet.', 'Powers every SVCE Pitch Night.', 'team', 'featured', '00000000-0000-4000-8000-000000000103', 'ECE', 'org-enterprise', '2026–27', 'https://github.com/buildx-svce/pitch-timer', NULL, '/images/covers/code.svg', '[{"url":"/images/covers/code.svg","alt":"Scorecard timer"}]'::jsonb, ARRAY['React', 'TypeScript'], '[{"name":"FinTech","slug":"fintech","kind":"category"}]'::jsonb, 51, 93, 'Demo Support Admin', NOW() - interval '18 days', NOW() - interval '14 days', NOW() - interval '24 days', NOW() - interval '14 days'),
  ('00000000-0000-4000-8000-000000000311', 'org-ecell-grant-tracker', 'MSME & Student Grant Deadline Radar', 'Curated Indian startup grant, DST NIDHI, and hackathon equity-free tracker.', 'Student founders miss regional BIRAC and MSME submission deadlines.', 'Calendar-synced eligibility checklist and proposal template library.', 'Helped 3 teams apply for MSME Idea.', 'solo', 'published', '00000000-0000-4000-8000-000000000102', 'CSM', 'org-enterprise', '2026–27', 'https://github.com/buildx-svce/grant-radar', NULL, '/images/covers/security.svg', '[{"url":"/images/covers/security.svg","alt":"Grant checklist"}]'::jsonb, ARRAY['Next.js', 'Tailwind'], '[{"name":"FinTech","slug":"fintech","kind":"category"}]'::jsonb, 44, 91, 'Demo Support Admin', NOW() - interval '16 days', NOW() - interval '11 days', NOW() - interval '22 days', NOW() - interval '11 days'),
  ('00000000-0000-4000-8000-000000000312', 'org-ecell-customer-interview', 'Validation Interview Insights Board', 'Structured customer discovery synthesis repository for E-Cell cohorts.', 'Student teams rely on assumptions instead of logged user interviews.', 'Pain-point tagging matrix ranking validated campus problems by frequency.', 'Adopted by Startup Bootcamp.', 'team', 'published', '00000000-0000-4000-8000-000000000103', 'ECE', 'org-enterprise', '2026–27', 'https://github.com/buildx-svce/discovery-board', NULL, '/images/covers/ai.svg', '[{"url":"/images/covers/ai.svg","alt":"Insights board"}]'::jsonb, ARRAY['React', 'Postgres'], '[{"name":"EdTech","slug":"edtech","kind":"category"}]'::jsonb, 38, 90, 'Demo Support Admin', NOW() - interval '14 days', NOW() - interval '10 days', NOW() - interval '20 days', NOW() - interval '10 days'),

  -- === Shutter Society (4 more + 0223 = 5 verified) ===
  ('00000000-0000-4000-8000-000000000313', 'org-photo-lut-preset-lab', 'Campus Golden-Hour LUT Color Studio', 'In-browser WebGL film emulation and 3D LUT previewer for club reels.', 'Freshers lack color-grading workstation licenses on campus laptops.', 'Canvas WebGL LUT shader supporting instant before/after split comparisons.', 'Used across 12 documentary reels.', 'solo', 'published', '00000000-0000-4000-8000-000000000102', 'CSM', 'org-photo', '2026–27', 'https://github.com/buildx-svce/lut-color-studio', NULL, '/images/covers/code.svg', '[{"url":"/images/covers/code.svg","alt":"LUT previewer"}]'::jsonb, ARRAY['TypeScript', 'WebGL'], '[{"name":"MediaTech","slug":"mediatech","kind":"category"}]'::jsonb, 46, 92, 'Demo Support Admin', NOW() - interval '21 days', NOW() - interval '16 days', NOW() - interval '26 days', NOW() - interval '16 days'),
  ('00000000-0000-4000-8000-000000000314', 'org-photo-gear-booking', 'DSLR & Gimbal Checkout Calendar', 'Conflict-free camera lens, tripod, and DJI gimbal reservation schedule.', 'Overlapping event shoots cause double-booked club camera bodies.', 'Calendar slot lock with condition checklist on return.', '100% on-time returns this term.', 'team', 'published', '00000000-0000-4000-8000-000000000103', 'ECE', 'org-photo', '2026–27', 'https://github.com/buildx-svce/camera-gear-booking', NULL, '/images/covers/drone.svg', '[{"url":"/images/covers/drone.svg","alt":"Gear booking"}]'::jsonb, ARRAY['Next.js', 'Postgres'], '[{"name":"Web & Cloud","slug":"web-cloud","kind":"category"}]'::jsonb, 35, 90, 'Demo Support Admin', NOW() - interval '19 days', NOW() - interval '14 days', NOW() - interval '23 days', NOW() - interval '14 days'),
  ('00000000-0000-4000-8000-000000000315', 'org-photo-ar-gallery', 'Annual Art Exhibition QR Wall Guide', 'Mobile audio-caption companion for physical photography gallery frames.', 'Printed plaques cannot fit behind-the-shot stories and EXIF settings.', 'Scan frame QR codes for photographer audio notes and lens metadata.', 'Featured at Arts Week showcase.', 'team', 'featured', '00000000-0000-4000-8000-000000000102', 'CSM', 'org-photo', '2026–27', 'https://github.com/buildx-svce/exhibition-qr-guide', NULL, '/images/covers/health.svg', '[{"url":"/images/covers/health.svg","alt":"Exhibition companion"}]'::jsonb, ARRAY['React', 'TypeScript'], '[{"name":"MediaTech","slug":"mediatech","kind":"category"}]'::jsonb, 62, 95, 'Demo Support Admin', NOW() - interval '17 days', NOW() - interval '12 days', NOW() - interval '22 days', NOW() - interval '12 days'),
  ('00000000-0000-4000-8000-000000000316', 'org-photo-storyboard-sync', 'Short Film Shot-List & Call Sheet Hub', 'Collaborative scene storyboard and cast call-time coordinator.', 'Student film shoots lose daylight waiting on uncoordinated scene lists.', 'Scene checklist with prop status and downloadable call sheet.', 'Produced 4 short films.', 'team', 'published', '00000000-0000-4000-8000-000000000103', 'ECE', 'org-photo', '2026–27', 'https://github.com/buildx-svce/shotlist-hub', NULL, '/images/covers/ai.svg', '[{"url":"/images/covers/ai.svg","alt":"Storyboard grid"}]'::jsonb, ARRAY['Next.js', 'Tailwind'], '[{"name":"MediaTech","slug":"mediatech","kind":"category"}]'::jsonb, 29, 89, 'Demo Support Admin', NOW() - interval '15 days', NOW() - interval '10 days', NOW() - interval '19 days', NOW() - interval '10 days'),

  -- === Nirmaan Social Service (5 verified) ===
  ('00000000-0000-4000-8000-000000000317', 'org-nirmaan-blood-donor-registry', 'Verified Campus Blood Donor Network', 'Consent-based emergency blood group volunteer alert directory.', 'Urgent hospital requests rely on scattered WhatsApp forwards.', 'Verified college opt-in registry with cooldown tracking since last donation.', 'Fulfilled 19 urgent matches.', 'team', 'featured', '00000000-0000-4000-8000-000000000102', 'CSM', 'org-service', '2026–27', 'https://github.com/buildx-svce/donor-network', NULL, '/images/covers/health.svg', '[{"url":"/images/covers/health.svg","alt":"Donor alert portal"}]'::jsonb, ARRAY['Next.js', 'Postgres'], '[{"name":"HealthTech","slug":"healthtech","kind":"category"}]'::jsonb, 89, 97, 'Demo Support Admin', NOW() - interval '24 days', NOW() - interval '19 days', NOW() - interval '29 days', NOW() - interval '19 days'),
  ('00000000-0000-4000-8000-000000000318', 'org-nirmaan-village-literacy', 'Rural School Bilingual Worksheet Kit', 'Offline Telugu-English foundational math & phonics printable generator.', 'Partner government schools lack graded practice sheets per reading level.', 'One-click PDF booklet builder tuned for low-cost monochrome printing.', 'Distributed 1,200+ booklets.', 'team', 'published', '00000000-0000-4000-8000-000000000102', 'CSM', 'org-service', '2026–27', 'https://github.com/buildx-svce/bilingual-worksheets', NULL, '/images/covers/ai.svg', '[{"url":"/images/covers/ai.svg","alt":"Worksheet generator"}]'::jsonb, ARRAY['React', 'Python'], '[{"name":"EdTech","slug":"edtech","kind":"category"}]'::jsonb, 57, 93, 'Demo Support Admin', NOW() - interval '22 days', NOW() - interval '17 days', NOW() - interval '26 days', NOW() - interval '17 days'),
  ('00000000-0000-4000-8000-000000000319', 'org-nirmaan-ewaste-bins', 'Campus E-Waste Collection Heatboard', 'Volunteer-verified drop-box fill monitor and safe battery recycling tracker.', 'Dead lab Li-Po cells and cables end up in general landfill bins.', 'Map of e-waste drop points with certified recycler pickup weight logs.', 'Diverted 140 kg of e-waste.', 'team', 'published', '00000000-0000-4000-8000-000000000103', 'ECE', 'org-service', '2026–27', 'https://github.com/buildx-svce/ewaste-heatboard', NULL, '/images/covers/drone.svg', '[{"url":"/images/covers/drone.svg","alt":"Collection map"}]'::jsonb, ARRAY['Next.js', 'Tailwind'], '[{"name":"Sustainability","slug":"sustainability","kind":"category"}]'::jsonb, 47, 91, 'Demo Support Admin', NOW() - interval '20 days', NOW() - interval '15 days', NOW() - interval '24 days', NOW() - interval '15 days'),
  ('00000000-0000-4000-8000-000000000320', 'org-nirmaan-food-surplus', 'Hostel Mess Surplus Redistribution Alert', 'Hygienic untouched surplus meal dispatch alert for local NGO vans.', 'Daily mess leftovers spoil before partner shelters can arrange pickup.', '15-minute post-meal dispatch notification with temperature check log.', 'Delivered 900+ meals safely.', 'team', 'published', '00000000-0000-4000-8000-000000000102', 'CSM', 'org-service', '2026–27', 'https://github.com/buildx-svce/surplus-dispatch', NULL, '/images/covers/health.svg', '[{"url":"/images/covers/health.svg","alt":"Surplus alert board"}]'::jsonb, ARRAY['React', 'Supabase'], '[{"name":"Social Impact","slug":"social-impact","kind":"category"}]'::jsonb, 71, 95, 'Demo Support Admin', NOW() - interval '18 days', NOW() - interval '13 days', NOW() - interval '23 days', NOW() - interval '13 days'),
  ('00000000-0000-4000-8000-000000000321', 'org-nirmaan-accessible-campus', 'SVCE Ramp & Accessibility Audit Map', 'Crowdsourced wheelchair ramp, tactile path, and elevator status audit.', 'Students with temporary mobility injuries struggle to route between labs.', 'Verified accessible entrance map with maintenance ticket escalation.', 'Mapped all 8 academic blocks.', 'solo', 'approved', '00000000-0000-4000-8000-000000000103', 'ECE', 'org-service', '2026–27', 'https://github.com/buildx-svce/accessible-campus-map', NULL, '/images/covers/security.svg', '[{"url":"/images/covers/security.svg","alt":"Accessibility map"}]'::jsonb, ARRAY['Next.js', 'TypeScript'], '[{"name":"Social Impact","slug":"social-impact","kind":"category"}]'::jsonb, 53, 92, 'Demo Support Admin', NOW() - interval '16 days', NOW() - interval '11 days', NOW() - interval '21 days', NOW() - interval '11 days'),

  -- === SVCE Sports Collective (5 verified) ===
  ('00000000-0000-4000-8000-000000000322', 'org-sports-cricket-live', 'Inter-Dept Cricket Ball-by-Ball Scorer', 'Live campus scoreboard & NRR calculator for department tournaments.', 'Spectators miss live match scores and net run rate standings.', 'PWA scorer pushing instant over summaries and bowler stats.', 'Scored 28 tournament fixtures.', 'team', 'featured', '00000000-0000-4000-8000-000000000102', 'CSM', 'org-sports', '2026–27', 'https://github.com/buildx-svce/campus-cricket-scorer', NULL, '/images/covers/code.svg', '[{"url":"/images/covers/code.svg","alt":"Live scorecard"}]'::jsonb, ARRAY['Next.js', 'Supabase'], '[{"name":"Web & Cloud","slug":"web-cloud","kind":"category"}]'::jsonb, 79, 96, 'Demo Support Admin', NOW() - interval '22 days', NOW() - interval '17 days', NOW() - interval '28 days', NOW() - interval '17 days'),
  ('00000000-0000-4000-8000-000000000323', 'org-sports-court-slots', 'Badminton & Basketball Court Booking', 'Floodlight evening slot reservation system for SVCE courts.', 'First-come court queues lead to disputes during peak evening hours.', 'Fair daily slot tokens tied to student roll numbers with auto-no-show release.', 'Adopted across 4 indoor courts.', 'team', 'published', '00000000-0000-4000-8000-000000000103', 'ECE', 'org-sports', '2026–27', 'https://github.com/buildx-svce/court-slot-booking', NULL, '/images/covers/ai.svg', '[{"url":"/images/covers/ai.svg","alt":"Court calendar"}]'::jsonb, ARRAY['React', 'Postgres'], '[{"name":"Web & Cloud","slug":"web-cloud","kind":"category"}]'::jsonb, 43, 91, 'Demo Support Admin', NOW() - interval '20 days', NOW() - interval '15 days', NOW() - interval '25 days', NOW() - interval '15 days'),
  ('00000000-0000-4000-8000-000000000324', 'org-sports-sprint-gate', 'Optical 100m Sprint Timing Gate', 'ESP32 laser break-beam stopwatch with sub-5ms finish precision.', 'Manual hand stopwatches introduce reaction bias during athletics trials.', 'Synchronized start-gun trigger and infrared finish gate logging rankings.', 'Used in Annual Sports Meet.', 'team', 'published', '00000000-0000-4000-8000-000000000103', 'ECE', 'org-sports', '2026–27', 'https://github.com/buildx-svce/sprint-timing-gate', NULL, '/images/covers/drone.svg', '[{"url":"/images/covers/drone.svg","alt":"Laser timing gate"}]'::jsonb, ARRAY['ESP32', 'C++'], '[{"name":"IoT","slug":"iot","kind":"category"}]'::jsonb, 59, 94, 'Demo Support Admin', NOW() - interval '18 days', NOW() - interval '13 days', NOW() - interval '24 days', NOW() - interval '13 days'),
  ('00000000-0000-4000-8000-000000000325', 'org-sports-hydration-log', 'Athlete Workload & Recovery Tracker', 'Pre-season training load and hydration readiness journal for squads.', 'Captains lack visibility into overtraining injuries before meets.', 'Quick daily RPE check-in flagging fatigue spikes to coaches.', 'Tracked 65 varsity athletes.', 'solo', 'published', '00000000-0000-4000-8000-000000000102', 'CSM', 'org-sports', '2026–27', 'https://github.com/buildx-svce/athlete-readiness-log', NULL, '/images/covers/health.svg', '[{"url":"/images/covers/health.svg","alt":"Readiness trend"}]'::jsonb, ARRAY['Next.js', 'TypeScript'], '[{"name":"HealthTech","slug":"healthtech","kind":"category"}]'::jsonb, 34, 89, 'Demo Support Admin', NOW() - interval '16 days', NOW() - interval '11 days', NOW() - interval '21 days', NOW() - interval '11 days'),
  ('00000000-0000-4000-8000-000000000326', 'org-sports-5k-bib-tracker', 'SVCE Campus 5K Bib & Split Check-In', 'RFID/QR checkpoint scanner generating finisher certificates automatically.', 'Manual marathon timing tables take days to publish after race morning.', 'Instant split capture at 2.5km turn and finish chute.', 'Timed 320 runners cleanly.', 'team', 'approved', '00000000-0000-4000-8000-000000000103', 'ECE', 'org-sports', '2026–27', 'https://github.com/buildx-svce/campus-5k-timing', NULL, '/images/covers/code.svg', '[{"url":"/images/covers/code.svg","alt":"Race splits table"}]'::jsonb, ARRAY['React', 'Python'], '[{"name":"Web & Cloud","slug":"web-cloud","kind":"category"}]'::jsonb, 41, 91, 'Demo Support Admin', NOW() - interval '14 days', NOW() - interval '9 days', NOW() - interval '19 days', NOW() - interval '9 days')
ON CONFLICT (id) DO UPDATE SET
  status = EXCLUDED.status,
  organization_id = EXCLUDED.organization_id,
  images = EXCLUDED.images,
  verified_by = EXCLUDED.verified_by;

-- -----------------------------------------------------------------------------
-- 3. Admin Revision Reviews & Status History (for Revision Required projects)
-- -----------------------------------------------------------------------------
INSERT INTO public.project_reviews (
  id, project_id, reviewer_id, decision, feedback, required_changes, total_score, created_at
)
VALUES
  (
    '00000000-0000-4000-8000-000000006001',
    '00000000-0000-4000-8000-000000000213',
    '00000000-0000-4000-8000-000000000901',
    'request_revision',
    'Strong edge inference latency! Before approval, attach print-attack spoofing accuracy metrics and include the classroom consent banner screenshot.',
    ARRAY['Add spoofing ROC accuracy table in README', 'Upload classroom consent screen photo in showcase gallery'],
    78,
    NOW() - interval '1 day'
  ),
  (
    '00000000-0000-4000-8000-000000006002',
    '00000000-0000-4000-8000-000000000214',
    '00000000-0000-4000-8000-000000000901',
    'request_revision',
    'Queue UX is very clear, but webhook signature validation error handling needs verification against duplicate UPI callbacks.',
    ARRAY['Verify idempotency key on UPI webhook endpoint', 'Attach Google Drive demo clip showing token pickup flow'],
    74,
    NOW() - interval '2 days'
  ),
  (
    '00000000-0000-4000-8000-000000006003',
    '00000000-0000-4000-8000-000000000215',
    '00000000-0000-4000-8000-000000000901',
    'request_revision',
    'Field savings look promising. Please upload the PCB wiring schematic and 7-day moisture sensor calibration log.',
    ARRAY['Add calibrated soil moisture threshold table', 'Upload hardware enclosure close-up showcase image'],
    76,
    NOW() - interval '3 days'
  ),
  (
    '00000000-0000-4000-8000-000000006004',
    '00000000-0000-4000-8000-000000000216',
    '00000000-0000-4000-8000-000000000901',
    'request_revision',
    'Ephemeral key lease architecture is solid; please document automated key revocation when an auth session expires.',
    ARRAY['Document automatic WireGuard peer cleanup cron', 'Include sample OIDC audit log excerpt'],
    80,
    NOW() - interval '4 days'
  )
ON CONFLICT (id) DO UPDATE SET
  feedback = EXCLUDED.feedback,
  required_changes = EXCLUDED.required_changes;

INSERT INTO public.project_status_history (id, project_id, changed_by, to_status, note, created_at)
VALUES
  ('00000000-0000-4000-8000-000000006101', '00000000-0000-4000-8000-000000000213', '00000000-0000-4000-8000-000000000101', 'unverified', 'Uploaded by student', NOW() - interval '5 days'),
  ('00000000-0000-4000-8000-000000006102', '00000000-0000-4000-8000-000000000213', '00000000-0000-4000-8000-000000000901', 'in_progress', 'Moved to In Review by Admin', NOW() - interval '3 days'),
  ('00000000-0000-4000-8000-000000006103', '00000000-0000-4000-8000-000000000213', '00000000-0000-4000-8000-000000000901', 'revision_required', 'Attach liveness ROC curve and consent screenshot', NOW() - interval '1 day')
ON CONFLICT (id) DO NOTHING;

-- -----------------------------------------------------------------------------
-- 4. Teams (Minimum 3 teams for Demo Student One)
-- -----------------------------------------------------------------------------
INSERT INTO public.teams (id, name, slug, description, department_code, created_by)
VALUES
  (
    '00000000-0000-4000-8000-000000004003',
    'SVCE Robotics & CV Squad',
    'svce-robotics-cv-squad',
    'Autonomous rover SLAM, LiDAR perception, and edge computer vision team.',
    'CSE',
    '00000000-0000-4000-8000-000000000101'
  ),
  (
    '00000000-0000-4000-8000-000000004004',
    'Smart Campus Cloud Pod',
    'smart-campus-cloud-pod',
    'Full-stack Next.js, Supabase, and Cloudflare R2 campus utility builders.',
    'CSE',
    '00000000-0000-4000-8000-000000000101'
  )
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.team_members (id, team_id, user_id, name, roll_number, role, role_label)
VALUES
  ('00000000-0000-4000-8000-000000004104', '00000000-0000-4000-8000-000000004002', '00000000-0000-4000-8000-000000000101', 'Demo Student One', 'DEMO001', 'member', 'Cloud Telemetry Engineer'),
  ('00000000-0000-4000-8000-000000004105', '00000000-0000-4000-8000-000000004003', '00000000-0000-4000-8000-000000000101', 'Demo Student One', 'DEMO001', 'lead', 'Perception Lead'),
  ('00000000-0000-4000-8000-000000004106', '00000000-0000-4000-8000-000000004003', '00000000-0000-4000-8000-000000000103', 'Demo Student Three', 'DEMO003', 'member', 'Embedded Firmware'),
  ('00000000-0000-4000-8000-000000004107', '00000000-0000-4000-8000-000000004004', '00000000-0000-4000-8000-000000000101', 'Demo Student One', 'DEMO001', 'lead', 'Full-Stack Architect'),
  ('00000000-0000-4000-8000-000000004108', '00000000-0000-4000-8000-000000004004', '00000000-0000-4000-8000-000000000102', 'Demo Student Two', 'DEMO002', 'member', 'Frontend Engineer')
ON CONFLICT (id) DO NOTHING;

-- -----------------------------------------------------------------------------
--    Priority 3 = Completed x1 -> Minimum 4 events per organization)
-- -----------------------------------------------------------------------------
INSERT INTO public.organization_events (
  id, organization_id, title, description, image, event_date, event_time, venue, status
)
VALUES
  -- Robotics (ev-robot-1 & ev-robot-4 upcoming, ev-robot-3 ongoing, ev-robot-2 completed)
  -- Cultural (ev-cultural-1 in help-support-demo.sql + ev-cultural-4 upcoming, ev-cultural-2 ongoing, ev-cultural-3 completed)
  ('ev-cultural-4', 'org-cultural', 'Spring Theatre & Mime Workshop', 'Expression, stage blocking, and live ensemble storytelling.', '/images/covers/health.svg', CURRENT_DATE + 14, '5:00 PM', 'Central Auditorium', 'upcoming'),
  ('ev-cultural-3', 'org-cultural', 'Classical Dance Orientation', 'Introductory workshop on rhythm, expressions, and ensemble blocking.', '/images/covers/health.svg', CURRENT_DATE - 18, '4:00 PM', 'Seminar Hall 1', 'completed'),
  -- Entrepreneurship Cell (2 upcoming, 1 ongoing, 1 completed)
  ('ev-ecell-1', 'org-enterprise', 'Seed Pitch Demo Day', 'Top 8 student startups pitch live prototypes to alumni angel mentors.', '/images/covers/ai.svg', CURRENT_DATE + 5, '10:30 AM', 'Central Auditorium', 'upcoming'),
  ('ev-ecell-4', 'org-enterprise', 'Founder Fireside & IP Clinic', 'Startup patent filing, equity splits, and campus grant Q&A.', '/images/covers/code.svg', CURRENT_DATE + 12, '3:30 PM', 'Incubation Center', 'upcoming'),
  ('ev-ecell-3', 'org-enterprise', 'Zero-to-One MVP Bootcamp', 'Two-day customer discovery and rapid landing-page sprint.', '/images/covers/ai.svg', CURRENT_DATE - 14, '9:30 AM', 'Block 2 Seminar Hall', 'completed'),
  -- Shutter Society (2 upcoming, 1 ongoing, 1 completed)
  ('ev-photo-1', 'org-photo', 'Golden Hour Architecture Walk', 'Guided composition & manual exposure walk across campus landmarks.', '/images/covers/code.svg', CURRENT_DATE + 7, '4:45 PM', 'Library Steps', 'upcoming'),
  ('ev-photo-4', 'org-photo', 'Astrophotography Night Sky Camp', 'Long-exposure star-trail & tripod stacking workshop on campus oval.', '/images/covers/drone.svg', CURRENT_DATE + 16, '8:00 PM', 'Sports Oval', 'upcoming'),
  ('ev-photo-2', 'org-photo', 'Campus Documentary Editing Week', 'Open Lightroom & DaVinci Resolve grading lab for member reels.', '/images/covers/drone.svg', CURRENT_DATE, '2:00 PM - 5:00 PM', 'Media Lab 2', 'ongoing'),
  -- Nirmaan Social Service (2 upcoming, 1 ongoing, 1 completed)
  ('ev-service-1', 'org-service', 'Annual Campus Blood Donation Camp', 'Voluntary blood drive organized with SVIMS Tirupati medical team.', '/images/covers/health.svg', CURRENT_DATE + 4, '9:00 AM', 'Health Center Quadrangle', 'upcoming'),
  ('ev-service-4', 'org-service', 'Green Campus Tree Plantation Drive', 'Native sapling planting and drip-line tagging along Block 4.', '/images/covers/drone.svg', CURRENT_DATE + 11, '7:30 AM', 'Academic Block 4 Lawn', 'upcoming'),
  ('ev-service-2', 'org-service', 'E-Waste Awareness & Drop Drive', 'Week-long collection of damaged lab electronics and lithium cells.', '/images/covers/security.svg', CURRENT_DATE, '9:30 AM - 4:30 PM', 'Block 1 Atrium', 'ongoing'),
  ('ev-service-3', 'org-service', 'Saturday STEM Mentorship Visit', 'Hands-on science experiments with ZPHS Tirupati students.', '/images/covers/ai.svg', CURRENT_DATE - 12, '10:00 AM', 'Tirupati Partner School', 'completed'),
  ('ev-sports-1', 'org-sports', 'Inter-Department Cricket Finals', 'Championship finals with live ball-by-ball campus scoring.', '/images/covers/code.svg', CURRENT_DATE + 6, '2:00 PM', 'SVCE Cricket Ground', 'upcoming'),
  ('ev-sports-4', 'org-sports', 'SVCE Floodlight Football Cup', 'Knockout evening football tournament across 8 department squads.', '/images/covers/ai.svg', CURRENT_DATE + 15, '6:00 PM', 'Main Football Turf', 'upcoming'),
  ('ev-sports-2', 'org-sports', 'SVCE Badminton Open Ladder', 'Ongoing round-robin singles and doubles ranking matches.', '/images/covers/health.svg', CURRENT_DATE, '4:00 PM - 7:30 PM', 'Indoor Sports Complex', 'ongoing'),
  ('ev-sports-3', 'org-sports', 'Freshers 5K Sunrise Run', 'Timed campus endurance run inaugurating the 2026 athletic calendar.', '/images/covers/drone.svg', CURRENT_DATE - 25, '6:00 AM', 'Main Gate Start Line', 'completed')
ON CONFLICT (id) DO NOTHING;
-- -----------------------------------------------------------------------------
-- 6. Ensure Every Seeded Project Has Its Lead Contributor in project_members
-- -----------------------------------------------------------------------------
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
ON CONFLICT (project_id, user_id) DO NOTHING;

COMMIT;
