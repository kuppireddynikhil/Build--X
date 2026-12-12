import { createClient } from "@supabase/supabase-js";
import fs from "node:fs";
import path from "node:path";

function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return;
  const content = fs.readFileSync(filePath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIdx = line.indexOf("=");
    if (eqIdx === -1) continue;
    const key = line.slice(0, eqIdx).trim();
    let val = line.slice(eqIdx + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

const rootDir = process.cwd();
loadEnvFile(path.join(rootDir, ".env.local"));
loadEnvFile(path.join(rootDir, ".env"));

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !serviceRoleKey) {
  console.error(
    "Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local / .env.",
  );
  process.exit(1);
}

const admin = createClient(supabaseUrl, serviceRoleKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const hoursAgo = (h) => new Date(Date.now() - h * 3_600_000).toISOString();
const daysAgo = (d) => new Date(Date.now() - d * 86_400_000).toISOString();
const daysFromNow = (d) => new Date(Date.now() + d * 86_400_000).toISOString();

const SEED_USERS = [
  {
    id: "00000000-0000-4000-8000-000000000101",
    email: "demo.student.one@svce.edu.in",
    password: "BuildX2026",
    username: "demo_student_one",
    full_name: "Demo Student One",
    roll_number: "DEMO001",
    department_code: "CSE",
    study_year: 3,
    graduation_year: 2027,
    phone: "+91 9000000101",
    bio: "Full-stack builder working on Smart Campus Assistant and RAG systems.",
    skills: ["React", "Next.js", "TypeScript", "Python"],
    role: "student",
  },
  {
    id: "00000000-0000-4000-8000-000000000102",
    email: "demo.student.two@svce.edu.in",
    password: "BuildX2026",
    username: "demo_student_two",
    full_name: "Demo Student Two",
    roll_number: "DEMO002",
    department_code: "CSM",
    study_year: 2,
    graduation_year: 2028,
    phone: "+91 9000000102",
    bio: "AI & ML student building campus mobility and smart scheduling tools.",
    skills: ["Python", "Machine Learning", "Flutter"],
    role: "student",
  },
  {
    id: "00000000-0000-4000-8000-000000000103",
    email: "demo.student.three@svce.edu.in",
    password: "BuildX2026",
    username: "demo_student_three",
    full_name: "Demo Student Three",
    roll_number: "DEMO003",
    department_code: "ECE",
    study_year: 4,
    graduation_year: 2026,
    phone: "+91 9000000103",
    bio: "Embedded systems & IoT engineer focused on campus energy telemetry.",
    skills: ["IoT", "Embedded C", "Postgres"],
    role: "student",
  },
  {
    id: "00000000-0000-4000-8000-000000000901",
    email: "demo.support.admin@svce.edu.in",
    password: "BuildX2026",
    username: "demo_support_admin",
    full_name: "Demo Support Admin",
    roll_number: null,
    department_code: "CSE",
    study_year: null,
    graduation_year: null,
    phone: "+91 9000000901",
    bio: "Build-X Campus Support Team reviewer.",
    skills: ["Support"],
    role: "support_staff",
  },
];

async function ensureAuthUser(u) {
  const { data: existing } = await admin.auth.admin.getUserById(u.id);
  if (existing?.user) return existing.user;

  const { data: listData } = await admin.auth.admin.listUsers({ perPage: 200 });
  const foundByEmail = listData?.users?.find(
    (item) => item.email?.toLowerCase() === u.email.toLowerCase(),
  );
  if (foundByEmail) return foundByEmail;

  const { data, error } = await admin.auth.admin.createUser({
    id: u.id,
    email: u.email,
    password: u.password,
    email_confirm: true,
    user_metadata: {
      full_name: u.full_name,
      username: u.username,
      roll_number: u.roll_number,
      department_code: u.department_code,
      study_year: u.study_year,
    },
  });
  if (error) throw new Error(`Failed creating auth user ${u.email}: ${error.message}`);
  return data.user;
}

async function main() {
  console.log("Seeding Build-X Supabase database...");

  // 1. Departments
  const { error: deptErr } = await admin.from("departments").upsert(
    [
      { code: "CSE", name: "Computer Science and Engineering" },
      { code: "CSM", name: "Computer Science and Engineering (AI & ML)" },
      { code: "IT", name: "Information Technology" },
      { code: "ECE", name: "Electronics and Communication Engineering" },
      { code: "AIDS", name: "Artificial Intelligence and Data Science" },
      { code: "EEE", name: "Electrical and Electronics Engineering" },
      { code: "MECH", name: "Mechanical Engineering" },
    ],
    { onConflict: "code" },
  );
  if (deptErr) throw deptErr;

  // 2. Auth Users + Profiles
  const resolvedUsers = {};
  for (const u of SEED_USERS) {
    const authUser = await ensureAuthUser(u);
    resolvedUsers[u.username] = authUser.id;

    const { error: profErr } = await admin.from("profiles").upsert(
      {
        id: authUser.id,
        full_name: u.full_name,
        username: u.username,
        roll_number: u.roll_number,
        email: u.email,
        department_code: u.department_code,
        study_year: u.study_year,
        graduation_year: u.graduation_year,
        phone: u.phone,
        bio: u.bio,
        skills: u.skills,
        role: u.role,
      },
      { onConflict: "id" },
    );
    if (profErr) throw profErr;
  }

  const u1 = resolvedUsers.demo_student_one;
  const u2 = resolvedUsers.demo_student_two;
  const u3 = resolvedUsers.demo_student_three;
  const staff = resolvedUsers.demo_support_admin;

  // 3. Projects
  const { error: projErr } = await admin.from("projects").upsert(
    [
      {
        id: "00000000-0000-4000-8000-000000000201",
        slug: "smart-campus-assistant",
        title: "Smart Campus Assistant",
        tagline: "AI-powered academic and campus navigation assistant for SVCE students.",
        problem: "Students spend hours looking up lab schedules and syllabus updates.",
        solution: "Citation-grounded conversational search built with Next.js and FastAPI.",
        impact: "Adopted by 300+ first-year students.",
        kind: "team",
        status: "published",
        owner_id: u1,
        department_code: "CSE",
        academic_year_label: "2026–27",
        cover_url: "/images/covers/ai.svg",
        techs: ["Next.js", "Python", "FastAPI"],
        tags: [{ name: "AI/ML", slug: "ai-ml", kind: "category" }],
        upvote_count: 84,
        readiness_score: 95,
        verified_by: "Demo Support Admin",
        published_at: daysAgo(10),
      },
      {
        id: "00000000-0000-4000-8000-000000000202",
        slug: "ai-attendance-system",
        title: "AI Attendance System",
        tagline: "Computer-vision classroom attendance verification prototype (draft).",
        problem: "Manual roll calls consume lecture time.",
        solution: "Privacy-preserving edge inference dashboard.",
        impact: "In active development.",
        kind: "solo",
        status: "draft",
        owner_id: u1,
        department_code: "CSM",
        academic_year_label: "2026–27",
        cover_url: "/images/covers/code.svg",
        techs: ["PyTorch", "FastAPI"],
        tags: [{ name: "AI/ML", slug: "ai-ml", kind: "category" }],
        upvote_count: 0,
      },
      {
        id: "00000000-0000-4000-8000-000000000203",
        slug: "iot-energy-monitor",
        title: "IoT Energy Monitor",
        tagline: "Campus laboratory power telemetry node with threshold alerts.",
        problem: "Lab equipment idle power draw lacks visibility.",
        solution: "ESP32 telemetry nodes reporting watt-hour usage in real time.",
        impact: "Cut overnight lab standby consumption by 18%.",
        kind: "team",
        status: "published",
        owner_id: u3,
        department_code: "ECE",
        academic_year_label: "2026–27",
        cover_url: "/images/covers/drone.svg",
        techs: ["ESP32", "Postgres"],
        tags: [{ name: "IoT", slug: "iot", kind: "category" }],
        upvote_count: 62,
        readiness_score: 91,
        verified_by: "Demo Support Admin",
        published_at: daysAgo(14),
      },
      {
        id: "00000000-0000-4000-8000-000000000204",
        slug: "campus-bus-tracker",
        title: "Campus Shuttle & Bus Tracker",
        tagline: "Live GPS bus arrival estimator across Tirupati & SVCE campus stops.",
        problem: "Students miss morning shuttles without live ETA updates.",
        solution: "Flutter commuter app backed by lightweight MQTT telemetry.",
        impact: "Serves 500+ daily commuters.",
        kind: "team",
        status: "featured",
        owner_id: u2,
        department_code: "CSM",
        academic_year_label: "2026–27",
        cover_url: "/images/covers/code.svg",
        techs: ["Flutter", "Python", "Postgres"],
        tags: [{ name: "Web & Cloud", slug: "web-cloud", kind: "category" }],
        upvote_count: 112,
        readiness_score: 97,
        verified_by: "Demo Support Admin",
        published_at: daysAgo(6),
      },
    ],
    { onConflict: "id" },
  );
  if (projErr) throw projErr;

  // 4. Events & Registrations
  const { error: evErr } = await admin.from("events").upsert(
    [
      {
        id: "00000000-0000-4000-8000-000000000301",
        slug: "svce-winter-hackathon-2026",
        title: "SVCE Winter Innovation Hackathon",
        type: "hackathon",
        summary: "36-hour campus build sprint focused on AI, IoT, and Sustainable Campus tooling.",
        starts_at: daysFromNow(7),
        ends_at: daysFromNow(9),
        venue: "Innovation Center, Room 3112",
        is_online: false,
        capacity: 120,
        registered_count: 84,
      },
      {
        id: "00000000-0000-4000-8000-000000000302",
        slug: "rag-systems-workshop",
        title: "Production RAG & Vector Search Workshop",
        type: "workshop",
        summary: "Hands-on session on indexing campus knowledge bases with Postgres pgvector.",
        starts_at: daysFromNow(12),
        ends_at: daysFromNow(12),
        venue: "Online (Build-X Live Stream)",
        is_online: true,
        capacity: 200,
        registered_count: 140,
      },
      {
        id: "00000000-0000-4000-8000-000000000303",
        slug: "embedded-iot-demo-day",
        title: "Hardware & Edge IoT Demo Day",
        type: "demo_day",
        summary: "Live hardware showcase for ECE & EEE student prototypes.",
        starts_at: daysFromNow(20),
        ends_at: daysFromNow(20),
        venue: "Main Auditorium, SVCE",
        is_online: false,
        capacity: 150,
        registered_count: 65,
      },
    ],
    { onConflict: "id" },
  );
  if (evErr) throw evErr;

  const { error: regErr } = await admin.from("event_registrations").upsert(
    [
      {
        id: "00000000-0000-4000-8000-000000000401",
        event_id: "00000000-0000-4000-8000-000000000301",
        user_id: u1,
        status: "registered",
        ticket_code: "BX-EVT-DEMO1-01",
      },
      {
        id: "00000000-0000-4000-8000-000000000402",
        event_id: "00000000-0000-4000-8000-000000000302",
        user_id: u1,
        status: "registered",
        ticket_code: "BX-EVT-DEMO1-02",
      },
      {
        id: "00000000-0000-4000-8000-000000000403",
        event_id: "00000000-0000-4000-8000-000000000301",
        user_id: u2,
        status: "registered",
        ticket_code: "BX-EVT-DEMO2-01",
      },
      {
        id: "00000000-0000-4000-8000-000000000404",
        event_id: "00000000-0000-4000-8000-000000000303",
        user_id: u3,
        status: "registered",
        ticket_code: "BX-EVT-DEMO3-01",
      },
    ],
    { onConflict: "id" },
  );
  if (regErr) throw regErr;

  // 5. Certificates
  const { error: certErr } = await admin.from("certificates").upsert(
    [
      {
        id: "00000000-0000-4000-8000-000000000501",
        user_id: u1,
        code: "BX-2026-DEMO1A",
        title: "Verified Campus Builder — AI Track",
        recipient_name: "Demo Student One",
        status: "valid",
        issued_at: daysAgo(15),
        event_title: "SVCE Innovation Showcase",
        project_title: "Smart Campus Assistant",
        hash: "sha256:9f8a12c4d0e1a4b2c89d1122aabbccdd0011223344556677",
      },
      {
        id: "00000000-0000-4000-8000-000000000502",
        user_id: u2,
        code: "BX-2026-DEMO2A",
        title: "Best Mobile Innovation Award",
        recipient_name: "Demo Student Two",
        status: "valid",
        issued_at: daysAgo(8),
        event_title: "SVCE Mobility Challenge",
        project_title: "Campus Shuttle & Bus Tracker",
        hash: "sha256:7b31e9a01f229c45d89e4433ccddeeff9988776655443322",
      },
      {
        id: "00000000-0000-4000-8000-000000000503",
        user_id: u3,
        code: "BX-2026-DEMO3A",
        title: "Excellence in Embedded Hardware",
        recipient_name: "Demo Student Three",
        status: "valid",
        issued_at: daysAgo(20),
        event_title: "Hardware & Edge IoT Demo Day",
        project_title: "IoT Energy Monitor",
        hash: "sha256:3c44b2f801a94e12b77c556611223344aabbccddeeff0011",
      },
    ],
    { onConflict: "id" },
  );
  if (certErr) throw certErr;

  // 6. Support Tickets (ignoreDuplicates so repeated runs preserve timestamps)
  const { error: tErr } = await admin.from("support_tickets").upsert(
    [
      {
        id: "00000000-0000-4000-8000-000000001001",
        reference_number: "BX-DEMO-001",
        student_id: u1,
        support_channel: "help_support",
        ticket_type: "student_support",
        category: "project_uploading_failure",
        priority: "high",
        department_code: "CSE",
        contact_number: "+91 9000000101",
        project_id: "00000000-0000-4000-8000-000000000201",
        subject: "Unable to upload project documentation",
        description:
          "I am unable to upload my project documentation. The upload fails after selecting the file.",
        status: "in_progress",
        assigned_to: staff,
        is_verified: true,
        unread_admin_reply_count: 1,
        created_at: hoursAgo(12),
        updated_at: hoursAgo(4),
      },
      {
        id: "00000000-0000-4000-8000-000000001002",
        reference_number: "BX-DEMO-002",
        student_id: u1,
        support_channel: "help_support",
        ticket_type: "team_request",
        category: "team_membership_issue",
        priority: "normal",
        department_code: "CSE",
        contact_number: "+91 9000000101",
        subject: "Request to add a new team member",
        description: "Please assist with adding a newly joined CSE teammate to our project team.",
        status: "resolved",
        assigned_to: staff,
        is_verified: true,
        unread_admin_reply_count: 0,
        created_at: daysAgo(4),
        updated_at: hoursAgo(84),
      },
      {
        id: "00000000-0000-4000-8000-000000001003",
        reference_number: "BX-DEMO-003",
        student_id: u1,
        support_channel: "help_support",
        ticket_type: "student_support",
        category: "incorrect_project_information",
        priority: "low",
        department_code: "CSE",
        contact_number: "+91 9000000101",
        subject: "Incorrect project information",
        description: "The academic year label on our archived project page displays the wrong term.",
        status: "closed",
        assigned_to: staff,
        is_verified: true,
        unread_admin_reply_count: 0,
        created_at: daysAgo(8),
        updated_at: daysAgo(7),
      },
      {
        id: "00000000-0000-4000-8000-000000001004",
        reference_number: "BX-DEMO-004",
        student_id: u2,
        support_channel: "help_support",
        ticket_type: "student_support",
        category: "approval_question",
        priority: "normal",
        department_code: "CSM",
        contact_number: "+91 9000000102",
        subject: "Project approval status clarification",
        description: "Could you confirm the timeline for faculty review on our latest submission?",
        status: "under_verification",
        assigned_to: staff,
        is_verified: true,
        unread_admin_reply_count: 1,
        created_at: daysAgo(3),
        updated_at: hoursAgo(60),
      },
      {
        id: "00000000-0000-4000-8000-000000001005",
        reference_number: "BX-DEMO-005",
        student_id: u2,
        support_channel: "help_support",
        ticket_type: "student_support",
        category: "profile_problem",
        priority: "high",
        department_code: "CSM",
        contact_number: "+91 9000000102",
        subject: "Profile details not updating",
        description: "My skills tags were not saving when updating my student profile.",
        status: "resolved",
        assigned_to: staff,
        is_verified: true,
        unread_admin_reply_count: 0,
        created_at: daysAgo(7),
        updated_at: daysAgo(6),
      },
      {
        id: "00000000-0000-4000-8000-000000001006",
        reference_number: "BX-DEMO-006",
        student_id: u3,
        support_channel: "help_support",
        ticket_type: "team_request",
        category: "team_membership_issue",
        priority: "normal",
        department_code: "ECE",
        contact_number: "+91 9000000103",
        project_id: "00000000-0000-4000-8000-000000000203",
        subject: "Team invitation not received",
        description:
          "My teammate sent an invite for IoT Energy Monitor, but it does not appear in my Teams inbox.",
        status: "unassigned",
        assigned_to: null,
        is_verified: false,
        unread_admin_reply_count: 0,
        created_at: hoursAgo(6),
        updated_at: hoursAgo(6),
      },
      {
        id: "00000000-0000-4000-8000-000000001007",
        reference_number: "BX-DEMO-007",
        student_id: u3,
        support_channel: "help_support",
        ticket_type: "student_support",
        category: "file_upload_error",
        priority: "urgent",
        department_code: "ECE",
        contact_number: "+91 9000000103",
        subject: "File upload error",
        description: "Receiving a timeout when attaching PNG circuit diagrams.",
        status: "resolved",
        assigned_to: staff,
        is_verified: true,
        unread_admin_reply_count: 0,
        created_at: daysAgo(4),
        updated_at: hoursAgo(80),
      },
      {
        id: "00000000-0000-4000-8000-000000001008",
        reference_number: "BX-DEMO-008",
        student_id: u3,
        support_channel: "help_support",
        ticket_type: "student_support",
        category: "technical_problem",
        priority: "normal",
        department_code: "ECE",
        contact_number: "+91 9000000103",
        project_id: "00000000-0000-4000-8000-000000000203",
        subject: "Unable to access project details",
        description: "Opening the IoT Energy Monitor detail view showed an authorization warning.",
        status: "closed",
        assigned_to: staff,
        is_verified: true,
        unread_admin_reply_count: 0,
        created_at: daysAgo(9),
        updated_at: daysAgo(8),
      },
    ],
    { onConflict: "id", ignoreDuplicates: true },
  );
  if (tErr) throw tErr;

  // 7. Ticket Messages
  const { error: msgErr } = await admin.from("ticket_messages").upsert(
    [
      {
        id: "00000000-0000-4000-8000-000000002001",
        ticket_id: "00000000-0000-4000-8000-000000001001",
        author_id: u1,
        author_name: "Demo Student One",
        author_role: "student",
        body: "I am unable to upload my project documentation. The upload fails after selecting the file.",
        is_internal: false,
        created_at: hoursAgo(12),
      },
      {
        id: "00000000-0000-4000-8000-000000002002",
        ticket_id: "00000000-0000-4000-8000-000000001001",
        author_id: staff,
        author_name: "Demo Support Admin",
        author_role: "support",
        body: "Please confirm the file format and size of your document.",
        is_internal: false,
        created_at: hoursAgo(10),
      },
      {
        id: "00000000-0000-4000-8000-000000002003",
        ticket_id: "00000000-0000-4000-8000-000000001001",
        author_id: u1,
        author_name: "Demo Student One",
        author_role: "student",
        body: "The document is a PDF file and its size is approximately 2 MB.",
        is_internal: false,
        created_at: hoursAgo(8),
      },
      {
        id: "00000000-0000-4000-8000-000000002004",
        ticket_id: "00000000-0000-4000-8000-000000001001",
        author_id: staff,
        author_name: "Demo Support Admin",
        author_role: "support",
        body: "Thank you. Our technical team is investigating the issue.",
        is_internal: false,
        created_at: hoursAgo(4),
      },
      {
        id: "00000000-0000-4000-8000-000000002005",
        ticket_id: "00000000-0000-4000-8000-000000001001",
        author_id: staff,
        author_name: "Demo Support Admin",
        author_role: "admin",
        body: "[INTERNAL STAFF NOTE] Check R2 presigned MIME policy on student-docs bucket.",
        is_internal: true,
        created_at: hoursAgo(3),
      },
      {
        id: "00000000-0000-4000-8000-000000002007",
        ticket_id: "00000000-0000-4000-8000-000000001002",
        author_id: staff,
        author_name: "Demo Support Admin",
        author_role: "support",
        body: "Your team membership request has been processed successfully.",
        is_internal: false,
        created_at: hoursAgo(84),
      },
      {
        id: "00000000-0000-4000-8000-000000002009",
        ticket_id: "00000000-0000-4000-8000-000000001003",
        author_id: staff,
        author_name: "Demo Support Admin",
        author_role: "support",
        body: "The project information has been corrected.",
        is_internal: false,
        created_at: daysAgo(7),
      },
      {
        id: "00000000-0000-4000-8000-000000002011",
        ticket_id: "00000000-0000-4000-8000-000000001004",
        author_id: staff,
        author_name: "Demo Support Admin",
        author_role: "support",
        body: "Your project is currently being reviewed.",
        is_internal: false,
        created_at: hoursAgo(60),
      },
      {
        id: "00000000-0000-4000-8000-000000002013",
        ticket_id: "00000000-0000-4000-8000-000000001005",
        author_id: staff,
        author_name: "Demo Support Admin",
        author_role: "support",
        body: "Please refresh your profile. The issue has been resolved.",
        is_internal: false,
        created_at: daysAgo(6),
      },
      {
        id: "00000000-0000-4000-8000-000000002016",
        ticket_id: "00000000-0000-4000-8000-000000001007",
        author_id: staff,
        author_name: "Demo Support Admin",
        author_role: "support",
        body: "The upload service is now functioning normally.",
        is_internal: false,
        created_at: hoursAgo(80),
      },
      {
        id: "00000000-0000-4000-8000-000000002018",
        ticket_id: "00000000-0000-4000-8000-000000001008",
        author_id: staff,
        author_name: "Demo Support Admin",
        author_role: "support",
        body: "Your project access has been restored.",
        is_internal: false,
        created_at: daysAgo(8),
      },
    ],
    { onConflict: "id", ignoreDuplicates: true },
  );
  if (msgErr) throw msgErr;

  // 8. Campus Organizations, Roster & Events
  const orgSeeds = [
    {
      id: "org-robotics",
      slug: "svce-robotics-club",
      name: "SVCE Robotics Club",
      logo: "/images/covers/drone.svg",
      cover_image: "/images/campus-hero.png",
      category: "Technical",
      short_description: "Build autonomous robots, compete, and innovate across interdisciplinary teams.",
      description:
        "SVCE Robotics Club brings students together to design, prototype, and demonstrate practical robotics systems. Members work with embedded systems, computer vision, CAD, and machine learning.",
      objectives: [
        "Create hands-on learning opportunities",
        "Represent SVCE in national robotics competitions",
        "Build responsible, accessible automation",
      ],
      activities: [
        "Robot design sprints",
        "Arduino and ROS workshops",
        "Drone demonstrations",
        "Inter-college competitions",
      ],
      head_name: "Arjun Ramesh",
      head_email: "arjun.ramesh@svce.edu.in",
      head_linkedin_url: "https://www.linkedin.com/in/arjun-ramesh",
      member_count: 86,
      status: "approved",
      members: [
        ["robotics-lead-1", "Arjun Ramesh", "lead", "Club Lead", "arjun.ramesh@svce.edu.in", "https://www.linkedin.com/in/arjun-ramesh"],
        ["robotics-domain-1", "Karthikeya Reddy", "domain_lead", "Embedded & Firmware Domain Lead", "karthikeya.reddy@svce.edu.in", "https://www.linkedin.com/in/karthikeya-reddy"],
        ["robotics-domain-2", "Sneha Varma", "domain_lead", "AI & Computer Vision Domain Lead", "sneha.varma@svce.edu.in", "https://www.linkedin.com/in/sneha-varma"],
        ["robotics-domain-3", "Pranav Kulkarni", "domain_lead", "Mechanical & CAD Domain Lead", "pranav.kulkarni@svce.edu.in", "https://www.linkedin.com/in/pranav-kulkarni"],
        ["robotics-tech-1", "Divya Krishnan", "tech_support", "Technical Support Lead", "divya.krishnan@svce.edu.in", "https://www.linkedin.com/in/divya-krishnan"],
        ["robotics-member-1", "Harsha Vardhan", "member", "ROS2 Navigation Member", "harsha.vardhan@svce.edu.in", "https://www.linkedin.com/in/harsha-vardhan"],
        ["robotics-member-2", "Ananya Sharma", "member", "Sensor Fusion Member", "ananya.sharma@svce.edu.in", "https://www.linkedin.com/in/ananya-sharma"],
        ["robotics-member-3", "Siddharth Rao", "member", "PCB Prototyping Member", "siddharth.rao@svce.edu.in", "https://www.linkedin.com/in/siddharth-rao"],
        ["robotics-member-4", "Keerthana Iyer", "member", "Drone Telemetry Member", "keerthana.iyer@svce.edu.in", "https://www.linkedin.com/in/keerthana-iyer"],
        ["robotics-member-5", "Vikram Aditya", "member", "Control Systems Member", "vikram.aditya@svce.edu.in", "https://www.linkedin.com/in/vikram-aditya"],
      ],
    },
    {
      id: "org-cultural",
      slug: "aarambh-cultural-society",
      name: "Aarambh Cultural Society",
      logo: "/images/covers/health.svg",
      cover_image: "/images/campus-hero.png",
      category: "Cultural",
      short_description: "A home for music, theatre, dance, festivals, and campus celebrations.",
      description:
        "Aarambh celebrates the rich cultural diversity of the campus through performances, festivals, workshops, and community events.",
      objectives: [
        "Promote inclusive cultural expression",
        "Organize annual cultural festivals",
        "Support emerging student artists",
      ],
      activities: ["Music and dance rehearsals", "Street theatre", "Festival production", "Open mic nights"],
      head_name: "Meera Nair",
      head_email: "meera.nair@svce.edu.in",
      head_linkedin_url: "https://www.linkedin.com/in/meera-nair",
      member_count: 124,
      status: "approved",
      members: [
        ["cultural-lead-1", "Meera Nair", "lead", "Society Lead", "meera.nair@svce.edu.in", "https://www.linkedin.com/in/meera-nair"],
        ["cultural-domain-1", "Riya Menon", "domain_lead", "Music & Vocals Domain Lead", "riya.menon@svce.edu.in", "https://www.linkedin.com/in/riya-menon"],
        ["cultural-domain-2", "Aditya Joshi", "domain_lead", "Theatre & Drama Domain Lead", "aditya.joshi@svce.edu.in", "https://www.linkedin.com/in/aditya-joshi"],
        ["cultural-domain-3", "Tanvi Deshmukh", "domain_lead", "Dance & Choreography Domain Lead", "tanvi.deshmukh@svce.edu.in", "https://www.linkedin.com/in/tanvi-deshmukh"],
        ["cultural-tech-1", "Nikhil Varma", "tech_support", "Stage & Audio Technical Support Lead", "nikhil.varma@svce.edu.in", "https://www.linkedin.com/in/nikhil-varma"],
        ["cultural-member-1", "Pooja Hegde", "member", "Club Member", "pooja.hegde@svce.edu.in", "https://www.linkedin.com/in/pooja-hegde"],
        ["cultural-member-2", "Saurabh Mishra", "member", "Club Member", "saurabh.mishra@svce.edu.in", "https://www.linkedin.com/in/saurabh-mishra"],
        ["cultural-member-3", "Lakshmi Priya", "member", "Club Member", "lakshmi.priya@svce.edu.in", "https://www.linkedin.com/in/lakshmi-priya"],
        ["cultural-member-4", "VarunTeja K", "member", "Club Member", "varunteja.k@svce.edu.in", "https://www.linkedin.com/in/varunteja-k"],
        ["cultural-member-5", "Neha Kulkarni", "member", "Club Member", "neha.kulkarni@svce.edu.in", "https://www.linkedin.com/in/neha-kulkarni"],
      ],
    },
    {
      id: "org-enterprise",
      slug: "entrepreneurship-cell",
      name: "Entrepreneurship Cell",
      logo: "/images/covers/ai.svg",
      cover_image: "/images/campus-hero.png",
      category: "Entrepreneurship",
      short_description: "Turn student ideas into validated startups with mentorship and pitch practice.",
      description:
        "The Entrepreneurship Cell helps students explore founding, validate customer problems, and communicate investable ideas.",
      objectives: ["Develop founder skills", "Connect ideas with mentors", "Create an inclusive campus startup network"],
      activities: ["Startup Saturdays", "Pitch decks", "Founder talks", "Prototype showcases"],
      head_name: "Rohan Das",
      head_email: "rohan.das@svce.edu.in",
      head_linkedin_url: "https://www.linkedin.com/in/rohan-das",
      member_count: 72,
      status: "approved",
      members: [
        ["ecell-lead-1", "Rohan Das", "lead", "E-Cell Lead", "rohan.das@svce.edu.in", "https://www.linkedin.com/in/rohan-das"],
        ["ecell-domain-1", "Shruti Agarwal", "domain_lead", "Incubation & Mentorship Domain Lead", "shruti.agarwal@svce.edu.in", "https://www.linkedin.com/in/shruti-agarwal"],
        ["ecell-domain-2", "Manish Tiwari", "domain_lead", "Product & Pitch Domain Lead", "manish.tiwari@svce.edu.in", "https://www.linkedin.com/in/manish-tiwari"],
        ["ecell-domain-3", "Kavya Subramanian", "domain_lead", "Corporate Relations Domain Lead", "kavya.subramanian@svce.edu.in", "https://www.linkedin.com/in/kavya-subramanian"],
        ["ecell-tech-1", "Tarun Balaji", "tech_support", "Portal & Web Technical Support Lead", "tarun.balaji@svce.edu.in", "https://www.linkedin.com/in/tarun-balaji"],
        ["ecell-member-1", "Aishwarya N", "member", "Club Member", "aishwarya.n@svce.edu.in", "https://www.linkedin.com/in/aishwarya-n"],
        ["ecell-member-2", "Deepak Kumar", "member", "Club Member", "deepak.kumar@svce.edu.in", "https://www.linkedin.com/in/deepak-kumar"],
        ["ecell-member-3", "Nandini Bose", "member", "Club Member", "nandini.bose@svce.edu.in", "https://www.linkedin.com/in/nandini-bose"],
        ["ecell-member-4", "Gaurav Shetty", "member", "Club Member", "gaurav.shetty@svce.edu.in", "https://www.linkedin.com/in/gaurav-shetty"],
        ["ecell-member-5", "Ritika Sen", "member", "Club Member", "ritika.sen@svce.edu.in", "https://www.linkedin.com/in/ritika-sen"],
      ],
    },
    {
      id: "org-photo",
      slug: "shutter-society",
      name: "Shutter Society",
      logo: "/images/covers/code.svg",
      cover_image: "/images/campus-hero.png",
      category: "Arts and Photography",
      short_description: "Explore visual storytelling through photography, film, and design.",
      description:
        "Shutter Society is a creative community for photography walks, editorial projects, short films, and visual art exhibitions.",
      objectives: ["Build visual literacy", "Document campus life", "Host public exhibitions"],
      activities: ["Photo walks", "Editing labs", "Documentary projects", "Art exhibitions"],
      head_name: "Ishita Rao",
      head_email: "ishita.rao@svce.edu.in",
      head_linkedin_url: "https://www.linkedin.com/in/ishita-rao",
      member_count: 58,
      status: "approved",
      members: [
        ["photo-lead-1", "Ishita Rao", "lead", "Club Lead", "ishita.rao@svce.edu.in", "https://www.linkedin.com/in/ishita-rao"],
        ["photo-domain-1", "Akash Patel", "domain_lead", "Portrait & Street Domain Lead", "akash.patel@svce.edu.in", "https://www.linkedin.com/in/akash-patel"],
        ["photo-domain-2", "Diya Kapoor", "domain_lead", "Cinematography Domain Lead", "diya.kapoor@svce.edu.in", "https://www.linkedin.com/in/diya-kapoor"],
        ["photo-domain-3", "Yashwant Sai", "domain_lead", "Post-Processing Domain Lead", "yashwant.sai@svce.edu.in", "https://www.linkedin.com/in/yashwant-sai"],
        ["photo-tech-1", "Kiran Babu", "tech_support", "Camera Gear Technical Support Lead", "kiran.babu@svce.edu.in", "https://www.linkedin.com/in/kiran-babu"],
        ["photo-member-1", "Bhavana S", "member", "Club Member", "bhavana.s@svce.edu.in", "https://www.linkedin.com/in/bhavana-s"],
        ["photo-member-2", "Chetan Verma", "member", "Club Member", "chetan.verma@svce.edu.in", "https://www.linkedin.com/in/chetan-verma"],
        ["photo-member-3", "Mounika Devi", "member", "Club Member", "mounika.devi@svce.edu.in", "https://www.linkedin.com/in/mounika-devi"],
        ["photo-member-4", "Pavan Kalyan", "member", "Club Member", "pavan.kalyan@svce.edu.in", "https://www.linkedin.com/in/pavan-kalyan"],
        ["photo-member-5", "Simran Kaur", "member", "Club Member", "simran.kaur@svce.edu.in", "https://www.linkedin.com/in/simran-kaur"],
      ],
    },
    {
      id: "org-service",
      slug: "nirmaan-social-service",
      name: "Nirmaan Social Service",
      logo: "/images/covers/security.svg",
      cover_image: "/images/campus-hero.png",
      category: "Social Service",
      short_description: "Student-led service initiatives for education, sustainability, and the community.",
      description:
        "Nirmaan organizes sustained outreach projects with local communities, NGOs, and campus sustainability teams.",
      objectives: ["Create measurable social impact", "Build civic responsibility", "Partner with community organizations"],
      activities: ["Learning drives", "Clean-campus campaigns", "Blood donation support", "Community technology clinics"],
      head_name: "Aarav Sharma",
      head_email: "aarav.sharma@svce.edu.in",
      head_linkedin_url: "https://www.linkedin.com/in/aarav-sharma",
      member_count: 103,
      status: "approved",
      members: [
        ["service-lead-1", "Aarav Sharma", "lead", "Organization Lead", "aarav.sharma@svce.edu.in", "https://www.linkedin.com/in/aarav-sharma"],
        ["service-domain-1", "Niharika Prasad", "domain_lead", "Education Outreach Domain Lead", "niharika.prasad@svce.edu.in", "https://www.linkedin.com/in/niharika-prasad"],
        ["service-domain-2", "Vivek Chaitanya", "domain_lead", "Sustainability Domain Lead", "vivek.chaitanya@svce.edu.in", "https://www.linkedin.com/in/vivek-chaitanya"],
        ["service-domain-3", "Swathi Reddy", "domain_lead", "Community Health Domain Lead", "swathi.reddy@svce.edu.in", "https://www.linkedin.com/in/swathi-reddy"],
        ["service-tech-1", "Suresh Goud", "tech_support", "Operations Technical Support Lead", "suresh.goud@svce.edu.in", "https://www.linkedin.com/in/suresh-goud"],
        ["service-member-1", "Harika N", "member", "Club Member", "harika.n@svce.edu.in", "https://www.linkedin.com/in/harika-n"],
        ["service-member-2", "Lokesh Naidu", "member", "Club Member", "lokesh.naidu@svce.edu.in", "https://www.linkedin.com/in/lokesh-naidu"],
        ["service-member-3", "Pallavi Joshi", "member", "Club Member", "pallavi.joshi@svce.edu.in", "https://www.linkedin.com/in/pallavi-joshi"],
        ["service-member-4", "Rakesh Varma", "member", "Club Member", "rakesh.varma@svce.edu.in", "https://www.linkedin.com/in/rakesh-varma"],
        ["service-member-5", "Tejaswini M", "member", "Club Member", "tejaswini.m@svce.edu.in", "https://www.linkedin.com/in/tejaswini-m"],
      ],
    },
    {
      id: "org-sports",
      slug: "svce-sports-collective",
      name: "SVCE Sports Collective",
      logo: "/images/covers/health.svg",
      cover_image: "/images/campus-hero.png",
      category: "Sports",
      short_description: "Competitive and recreational sport for every SVCE student.",
      description:
        "The Sports Collective coordinates training, tournaments, wellness sessions, and interdepartmental competitions.",
      objectives: ["Encourage participation", "Develop competitive teams", "Promote well-being"],
      activities: ["Interdepartment tournaments", "Fitness clinics", "Cricket and football leagues", "Marathons"],
      head_name: "Meera Nair",
      head_email: "meera.nair@svce.edu.in",
      head_linkedin_url: "https://www.linkedin.com/in/meera-nair",
      member_count: 141,
      status: "approved",
      members: [
        ["sports-lead-1", "Meera Nair", "lead", "Sports Collective Lead", "meera.nair@svce.edu.in", "https://www.linkedin.com/in/meera-nair"],
        ["sports-domain-1", "Rohit Yadav", "domain_lead", "Cricket & Athletics Domain Lead", "rohit.yadav@svce.edu.in", "https://www.linkedin.com/in/rohit-yadav"],
        ["sports-domain-2", "Sanya Mirza", "domain_lead", "Badminton & Tennis Domain Lead", "sanya.mirza@svce.edu.in", "https://www.linkedin.com/in/sanya-mirza"],
        ["sports-domain-3", "Naveen Chandra", "domain_lead", "Football & Basketball Domain Lead", "naveen.chandra@svce.edu.in", "https://www.linkedin.com/in/naveen-chandra"],
        ["sports-tech-1", "Ajay Krishna", "tech_support", "Scheduling Technical Support Lead", "ajay.krishna@svce.edu.in", "https://www.linkedin.com/in/ajay-krishna"],
        ["sports-member-1", "Charan Teja", "member", "Club Member", "charan.teja@svce.edu.in", "https://www.linkedin.com/in/charan-teja"],
        ["sports-member-2", "Geethika R", "member", "Club Member", "geethika.r@svce.edu.in", "https://www.linkedin.com/in/geethika-r"],
        ["sports-member-3", "Koushik V", "member", "Club Member", "koushik.v@svce.edu.in", "https://www.linkedin.com/in/koushik-v"],
        ["sports-member-4", "Madhuri L", "member", "Club Member", "madhuri.l@svce.edu.in", "https://www.linkedin.com/in/madhuri-l"],
        ["sports-member-5", "Srinivas Rao", "member", "Club Member", "srinivas.rao@svce.edu.in", "https://www.linkedin.com/in/srinivas-rao"],
      ],
    },
  ];

  const orgRows = orgSeeds.map(({ members: _m, ...org }) => org);
  const { error: orgErr } = await admin.from("organizations").upsert(orgRows, { onConflict: "id" });
  if (orgErr) throw orgErr;

  const orgMemberRows = orgSeeds.flatMap((org) =>
    org.members.map(([id, name, role, role_title, email, linkedin_url], idx) => ({
      id,
      organization_id: org.id,
      name,
      role,
      role_title,
      email,
      linkedin_url,
      display_order: idx + 1,
    })),
  );
  const { error: orgMemberErr } = await admin
    .from("organization_members")
    .upsert(orgMemberRows, { onConflict: "id" });
  if (orgMemberErr) throw orgMemberErr;

  const { error: orgEvErr } = await admin.from("organization_events").upsert(
    [
      {
        id: "ev-robot-1",
        organization_id: "org-robotics",
        title: "Autonomous Line-Follower Challenge",
        description: "Design and tune a self-navigating robot in a timed campus challenge.",
        image: "/images/covers/drone.svg",
        event_date: "2026-12-19",
        event_time: "10:00 AM",
        venue: "Innovation Lab",
        status: "upcoming",
      },
      {
        id: "ev-robot-2",
        organization_id: "org-robotics",
        title: "ROS2 for Beginners",
        description: "A guided introduction to robot middleware and simulation.",
        image: "/images/covers/ai.svg",
        event_date: "2026-11-21",
        event_time: "2:30 PM",
        venue: "Seminar Hall 3",
        status: "completed",
      },
      {
        id: "ev-cultural-1",
        organization_id: "org-cultural",
        title: "Aarambh Open Stage",
        description: "An evening of music, poetry, and short performance pieces.",
        image: null,
        event_date: "2026-12-24",
        event_time: "5:30 PM",
        venue: "Central Auditorium",
        status: "upcoming",
      },
    ],
    { onConflict: "id" },
  );
  if (orgEvErr) throw orgEvErr;

  // 9. Dynamic Portal Data: Comments, Follows, Teams, Invites & Guidance
  await admin.from("project_comments").upsert(
    [
      {
        id: "00000000-0000-4000-8000-000000003001",
        project_id: "00000000-0000-4000-8000-000000000201",
        parent_id: null,
        author_id: u2,
        author_name: "Demo Student Two",
        author_roll_number: "DEMO002",
        author_handle: "demo_student_two",
        author_department_code: "CSM",
        body: "Citation latency on timetable queries feels super snappy!",
        created_at: daysAgo(2),
      },
      {
        id: "00000000-0000-4000-8000-000000003002",
        project_id: "00000000-0000-4000-8000-000000000201",
        parent_id: "00000000-0000-4000-8000-000000003001",
        author_id: u1,
        author_name: "Demo Student One",
        author_roll_number: "DEMO001",
        author_handle: "demo_student_one",
        author_department_code: "CSE",
        body: "Thanks! Next release adds exam hall lookups too.",
        created_at: daysAgo(1),
      },
    ],
    { onConflict: "id" },
  );

  await admin.from("peer_follows").upsert(
    [
      { follower_id: u1, following_id: u2 },
      { follower_id: u2, following_id: u1 },
      { follower_id: u3, following_id: u1 },
    ],
    { onConflict: "follower_id,following_id" },
  );

  await admin.from("teams").upsert(
    [
      {
        id: "00000000-0000-4000-8000-000000004001",
        name: "Campus RAG Builders",
        slug: "campus-rag-builders",
        description: "Interdisciplinary student team shipping Smart Campus Assistant.",
        department_code: "CSE",
        created_by: u1,
      },
      {
        id: "00000000-0000-4000-8000-000000004002",
        name: "Edge Telemetry Lab",
        slug: "edge-telemetry-lab",
        description: "Hardware and embedded firmware team for campus energy telemetry.",
        department_code: "ECE",
        created_by: u3,
      },
    ],
    { onConflict: "id" },
  );

  await admin.from("team_members").upsert(
    [
      {
        id: "00000000-0000-4000-8000-000000004101",
        team_id: "00000000-0000-4000-8000-000000004001",
        user_id: u1,
        name: "Demo Student One",
        roll_number: "DEMO001",
        role: "lead",
        role_label: "Team Lead",
      },
      {
        id: "00000000-0000-4000-8000-000000004102",
        team_id: "00000000-0000-4000-8000-000000004001",
        user_id: u2,
        name: "Demo Student Two",
        roll_number: "DEMO002",
        role: "member",
        role_label: "ML Engineer",
      },
      {
        id: "00000000-0000-4000-8000-000000004103",
        team_id: "00000000-0000-4000-8000-000000004002",
        user_id: u3,
        name: "Demo Student Three",
        roll_number: "DEMO003",
        role: "lead",
        role_label: "Hardware Lead",
      },
    ],
    { onConflict: "id" },
  );

  await admin.from("team_invites").upsert(
    [
      {
        id: "00000000-0000-4000-8000-000000004201",
        team_id: "00000000-0000-4000-8000-000000004002",
        team_name: "Edge Telemetry Lab",
        project_id: "00000000-0000-4000-8000-000000000203",
        project_title: "IoT Energy Monitor",
        email: "demo.student.one@svce.edu.in",
        invitee_name: "Demo Student One",
        role_label: "Dashboard Engineer",
        invited_by: u3,
        invited_by_name: "Demo Student Three",
        status: "pending",
      },
    ],
    { onConflict: "id" },
  );

  await admin.from("guidance_requests").upsert(
    [
      {
        id: "00000000-0000-4000-8000-000000005001",
        number: 101,
        student_id: u1,
        subject: "Chunking strategy for multi-column syllabus PDFs",
        department_code: "CSE",
        project_id: "00000000-0000-4000-8000-000000000201",
        project_title: "Smart Campus Assistant",
        abstract:
          "Seeking mentor advice on preserving credit tables when chunking SVCE regulation PDFs for RAG retrieval.",
        repo_url: "https://github.com/buildx-svce/smart-campus-assistant",
        status: "open",
        created_at: daysAgo(2),
        updated_at: daysAgo(1),
      },
    ],
    { onConflict: "id" },
  );

  await admin.from("guidance_messages").upsert(
    [
      {
        id: "00000000-0000-4000-8000-000000005101",
        guidance_id: "00000000-0000-4000-8000-000000005001",
        author_id: u1,
        author_name: "Demo Student One",
        author_role: "Student",
        body: "Seeking mentor advice on preserving credit tables when chunking SVCE regulation PDFs for RAG retrieval.",
        created_at: daysAgo(2),
      },
      {
        id: "00000000-0000-4000-8000-000000005102",
        guidance_id: "00000000-0000-4000-8000-000000005001",
        author_id: staff,
        author_name: "Dr. Priya Venkat",
        author_role: "Mentor",
        body: "Convert PDF tables to Markdown first with pdfplumber, then keep each table as an atomic chunk with parent heading metadata.",
        created_at: daysAgo(1),
      },
    ],
    { onConflict: "id" },
  );

  console.log("Seed completed successfully! Test login credentials:");
  for (const u of SEED_USERS) {
    console.log(`  - ${u.role.padEnd(13)} | username: ${u.username.padEnd(18)} | password: ${u.password}`);
  }
}

main().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
