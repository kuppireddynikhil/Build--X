import type {
  FaqItem,
  GuildDomainOption,
  NotificationPreferenceItem,
  TagOption,
  TechOption,
} from "./types";

/**
 * UI taxonomy options and preference keys (no hardcoded user, project, organization,
 * or ticket entity records). All entity data is fetched exclusively from Supabase.
 */
export const CATEGORY_TAGS: TagOption[] = [
  { slug: "ai-ml", name: "AI/ML", kind: "category" },
  { slug: "iot", name: "IoT", kind: "category" },
  { slug: "web-cloud", name: "Web & Cloud", kind: "category" },
  { slug: "cybersecurity", name: "Cybersecurity", kind: "category" },
  { slug: "healthtech", name: "HealthTech", kind: "category" },
  { slug: "robotics", name: "Robotics", kind: "category" },
  { slug: "sustainability", name: "Sustainability", kind: "category" },
];

export const GUILD_DOMAINS: GuildDomainOption[] = [
  {
    slug: "ai-ml",
    name: "AI & Machine Learning",
    description:
      "LLMs, RAG chatbots, computer vision, predictive modeling, and intelligent agent integrations.",
  },
  {
    slug: "iot",
    name: "IoT & Embedded Systems",
    description:
      "ESP32, Arduino, LoRaWAN telemetry, edge sensors, and real-time hardware monitoring builds.",
  },
  {
    slug: "healthcare",
    name: "Healthcare & MedTech",
    description:
      "Clinical workflows, diagnostic imaging, wearable vitals, and patient-care software.",
  },
  {
    slug: "web-cloud",
    name: "Web & Cloud",
    description:
      "Full-stack web apps, SaaS dashboards, scalable APIs, serverless backends, and cloud infra.",
  },
  {
    slug: "cybersecurity",
    name: "Cybersecurity & Privacy",
    description:
      "Application security, threat detection, zero-trust auth, and encrypted data pipelines.",
  },
  {
    slug: "sustainability",
    name: "Sustainability & CleanTech",
    description:
      "Smart energy grids, water conservation, EV systems, and environmental analytics.",
  },
  {
    slug: "robotics",
    name: "Robotics & Automation",
    description:
      "Autonomous rovers, drones, ROS navigation, computer-controlled actuators, and mechatronics.",
  },
  {
    slug: "mobile-apps",
    name: "Mobile Applications",
    description:
      "Cross-platform Flutter, React Native, Android, and iOS campus utility applications.",
  },
  {
    slug: "fintech-blockchain",
    name: "FinTech & Web3",
    description:
      "Payment tools, verifiable credentials, transparent ledgers, and campus commerce solutions.",
  },
  {
    slug: "ar-vr",
    name: "AR / VR & Simulation",
    description:
      "Interactive 3D visualization, digital twins, virtual labs, and spatial computing tools.",
  },
];

export const DEFAULT_GUILD_INVITE_TEMPLATE = {
  subjectTemplate:
    "[Build-X Guild Collaboration] Interest in {{project_title}} — {{applicant_name}} ({{applicant_roll_number}})",
  bodyTemplate: `Hello {{owner_name}},

I am {{applicant_name}} (Roll Number: {{applicant_roll_number}}, Department: {{applicant_department}}) from Build-X.

I reviewed your verified project "{{project_title}}" (Team: {{team_name}}) in the {{domain_name}} Guild and I am very interested in collaborating with your team to help build and integrate the required features.

Applicant Details:
- Name: {{applicant_name}}
- Roll Number: {{applicant_roll_number}}
- Email: {{applicant_email}}
- Contact Number: {{applicant_phone}}

Please let me know when we can connect and coordinate next steps on Build-X Teams.

Regards,
{{applicant_name}} ({{applicant_roll_number}})`,
};

export const TECH_STACKS: TechOption[] = [
  { slug: "react", name: "React" },
  { slug: "next-js", name: "Next.js" },
  { slug: "typescript", name: "TypeScript" },
  { slug: "python", name: "Python" },
  { slug: "fastapi", name: "FastAPI" },
  { slug: "langchain", name: "LangChain" },
  { slug: "pytorch", name: "PyTorch" },
  { slug: "vectordb", name: "VectorDB" },
  { slug: "esp32", name: "ESP32" },
  { slug: "arduino", name: "Arduino" },
  { slug: "flutter", name: "Flutter" },
  { slug: "postgres", name: "Postgres" },
  { slug: "docker", name: "Docker" },
];

export const PROFILE_SKILLS: string[] = [
  "React",
  "Next.js",
  "TypeScript",
  "Python",
  "Flutter",
  "Machine Learning",
  "IoT",
  "Embedded C",
  "UI/UX",
  "Postgres",
  "Cloud",
  "Computer Vision",
  "Blockchain",
  "Robotics",
  "Android",
];

export const DEFAULT_NOTIFICATION_PREFS: NotificationPreferenceItem[] = [
  {
    eventType: "project.status_changed",
    label: "Project verification updates",
    description: "Status changes when admins review, request revisions, or publish your build.",
    inApp: true,
    email: true,
    digest: false,
  },
  {
    eventType: "guidance.response",
    label: "Mentor guidance replies",
    description: "Instant updates when a mentor or faculty advisor responds to your request.",
    inApp: true,
    email: true,
    digest: false,
  },
  {
    eventType: "team.invite",
    label: "Team invitations & responses",
    description: "Alerts when teammates accept, decline, or invite you to a project team.",
    inApp: true,
    email: true,
    digest: false,
  },
  {
    eventType: "network.activity",
    label: "Peer followers & project comments",
    description: "Notifications when classmates follow you or leave constructive comments.",
    inApp: true,
    email: false,
    digest: true,
  },
];

export const PORTAL_FAQS: FaqItem[] = [
  {
    id: "faq-1",
    question: "How does Admin Verification work on Build-X?",
    answer:
      "Uploaded projects start in Unverified until reviewed by a Build-X administrator, moving to In Review and Verified upon approval.",
  },
  {
    id: "faq-2",
    question: "How can I request guidance for an in-progress build?",
    answer:
      "Open Upload Project and switch to the Request Guidance tab to submit your problem abstract and repository link.",
  },
  {
    id: "faq-3",
    question: "How are student identities displayed in discussions?",
    answer:
      "Discussions show your registered full name paired with your institutional roll number from your Build-X profile.",
  },
];
