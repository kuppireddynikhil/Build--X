import type {
  Organization,
  OrganizationEvent,
  OrganizationTeamMember,
} from "@/lib/types";

function buildRoster(
  prefix: string,
  lead: { name: string; roleTitle: string; email: string; linkedinUrl: string },
  domainLeads: { name: string; roleTitle: string; email: string; linkedinUrl: string }[],
  techSupport: { name: string; roleTitle: string; email: string; linkedinUrl: string },
  members: { name: string; roleTitle?: string; email: string; linkedinUrl: string }[],
): OrganizationTeamMember[] {
  return [
    { id: `${prefix}-lead-1`, role: "lead", ...lead },
    ...domainLeads.map((d, idx) => ({
      id: `${prefix}-domain-${idx + 1}`,
      role: "domain_lead" as const,
      ...d,
    })),
    { id: `${prefix}-tech-1`, role: "tech_support", ...techSupport },
    ...members.map((m, idx) => ({
      id: `${prefix}-member-${idx + 1}`,
      role: "member" as const,
      roleTitle: m.roleTitle ?? "Club Member",
      name: m.name,
      email: m.email,
      linkedinUrl: m.linkedinUrl,
    })),
  ];
}

export const MOCK_ORGANIZATIONS: Organization[] = [
  {
    id: "org-robotics",
    name: "SVCE Robotics Club",
    slug: "svce-robotics-club",
    logo: "/images/covers/drone.svg",
    coverImage: "/images/campus-hero.png",
    category: "Technical",
    shortDescription: "Build autonomous robots, compete, and innovate across interdisciplinary teams.",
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
    head: {
      name: "Arjun Ramesh",
      email: "arjun.ramesh@svce.edu.in",
      linkedinUrl: "https://www.linkedin.com/in/arjun-ramesh",
    },
    teamMembers: buildRoster(
      "robotics",
      {
        name: "Arjun Ramesh",
        roleTitle: "Club Lead",
        email: "arjun.ramesh@svce.edu.in",
        linkedinUrl: "https://www.linkedin.com/in/arjun-ramesh",
      },
      [
        {
          name: "Karthikeya Reddy",
          roleTitle: "Embedded & Firmware Domain Lead",
          email: "karthikeya.reddy@svce.edu.in",
          linkedinUrl: "https://www.linkedin.com/in/karthikeya-reddy",
        },
        {
          name: "Sneha Varma",
          roleTitle: "AI & Computer Vision Domain Lead",
          email: "sneha.varma@svce.edu.in",
          linkedinUrl: "https://www.linkedin.com/in/sneha-varma",
        },
        {
          name: "Pranav Kulkarni",
          roleTitle: "Mechanical & CAD Domain Lead",
          email: "pranav.kulkarni@svce.edu.in",
          linkedinUrl: "https://www.linkedin.com/in/pranav-kulkarni",
        },
      ],
      {
        name: "Divya Krishnan",
        roleTitle: "Technical Support Lead",
        email: "divya.krishnan@svce.edu.in",
        linkedinUrl: "https://www.linkedin.com/in/divya-krishnan",
      },
      [
        {
          name: "Harsha Vardhan",
          roleTitle: "ROS2 Navigation Member",
          email: "harsha.vardhan@svce.edu.in",
          linkedinUrl: "https://www.linkedin.com/in/harsha-vardhan",
        },
        {
          name: "Ananya Sharma",
          roleTitle: "Sensor Fusion Member",
          email: "ananya.sharma@svce.edu.in",
          linkedinUrl: "https://www.linkedin.com/in/ananya-sharma",
        },
        {
          name: "Siddharth Rao",
          roleTitle: "PCB Prototyping Member",
          email: "siddharth.rao@svce.edu.in",
          linkedinUrl: "https://www.linkedin.com/in/siddharth-rao",
        },
        {
          name: "Keerthana Iyer",
          roleTitle: "Drone Telemetry Member",
          email: "keerthana.iyer@svce.edu.in",
          linkedinUrl: "https://www.linkedin.com/in/keerthana-iyer",
        },
        {
          name: "Vikram Aditya",
          roleTitle: "Control Systems Member",
          email: "vikram.aditya@svce.edu.in",
          linkedinUrl: "https://www.linkedin.com/in/vikram-aditya",
        },
      ],
    ),
    memberCount: 86,
    status: "approved",
    createdAt: "2024-06-12T09:00:00.000Z",
  },
  {
    id: "org-cultural",
    name: "Aarambh Cultural Society",
    slug: "aarambh-cultural-society",
    logo: "/images/covers/health.svg",
    coverImage: "/images/campus-hero.png",
    category: "Cultural",
    shortDescription: "A home for music, theatre, dance, festivals, and campus celebrations.",
    description:
      "Aarambh celebrates the rich cultural diversity of the campus through performances, festivals, workshops, and community events.",
    objectives: [
      "Promote inclusive cultural expression",
      "Organize annual cultural festivals",
      "Support emerging student artists",
    ],
    activities: [
      "Music and dance rehearsals",
      "Street theatre",
      "Festival production",
      "Open mic nights",
    ],
    head: {
      name: "Meera Nair",
      email: "meera.nair@svce.edu.in",
      linkedinUrl: "https://www.linkedin.com/in/meera-nair",
    },
    teamMembers: buildRoster(
      "cultural",
      {
        name: "Meera Nair",
        roleTitle: "Society Lead",
        email: "meera.nair@svce.edu.in",
        linkedinUrl: "https://www.linkedin.com/in/meera-nair",
      },
      [
        {
          name: "Riya Menon",
          roleTitle: "Music & Vocals Domain Lead",
          email: "riya.menon@svce.edu.in",
          linkedinUrl: "https://www.linkedin.com/in/riya-menon",
        },
        {
          name: "Aditya Joshi",
          roleTitle: "Theatre & Drama Domain Lead",
          email: "aditya.joshi@svce.edu.in",
          linkedinUrl: "https://www.linkedin.com/in/aditya-joshi",
        },
        {
          name: "Tanvi Deshmukh",
          roleTitle: "Dance & Choreography Domain Lead",
          email: "tanvi.deshmukh@svce.edu.in",
          linkedinUrl: "https://www.linkedin.com/in/tanvi-deshmukh",
        },
      ],
      {
        name: "Nikhil Varma",
        roleTitle: "Stage & Audio Technical Support Lead",
        email: "nikhil.varma@svce.edu.in",
        linkedinUrl: "https://www.linkedin.com/in/nikhil-varma",
      },
      [
        {
          name: "Pooja Hegde",
          email: "pooja.hegde@svce.edu.in",
          linkedinUrl: "https://www.linkedin.com/in/pooja-hegde",
        },
        {
          name: "Saurabh Mishra",
          email: "saurabh.mishra@svce.edu.in",
          linkedinUrl: "https://www.linkedin.com/in/saurabh-mishra",
        },
        {
          name: "Lakshmi Priya",
          email: "lakshmi.priya@svce.edu.in",
          linkedinUrl: "https://www.linkedin.com/in/lakshmi-priya",
        },
        {
          name: "VarunTeja K",
          email: "varunteja.k@svce.edu.in",
          linkedinUrl: "https://www.linkedin.com/in/varunteja-k",
        },
        {
          name: "Neha Kulkarni",
          email: "neha.kulkarni@svce.edu.in",
          linkedinUrl: "https://www.linkedin.com/in/neha-kulkarni",
        },
      ],
    ),
    memberCount: 124,
    status: "approved",
    createdAt: "2024-04-18T09:00:00.000Z",
  },
  {
    id: "org-enterprise",
    name: "Entrepreneurship Cell",
    slug: "entrepreneurship-cell",
    logo: "/images/covers/ai.svg",
    coverImage: "/images/campus-hero.png",
    category: "Entrepreneurship",
    shortDescription: "Turn student ideas into validated startups with mentorship and pitch practice.",
    description:
      "The Entrepreneurship Cell helps students explore founding, validate customer problems, and communicate investable ideas.",
    objectives: [
      "Develop founder skills",
      "Connect ideas with mentors",
      "Create an inclusive campus startup network",
    ],
    activities: ["Startup Saturdays", "Pitch decks", "Founder talks", "Prototype showcases"],
    head: {
      name: "Rohan Das",
      email: "rohan.das@svce.edu.in",
      linkedinUrl: "https://www.linkedin.com/in/rohan-das",
    },
    teamMembers: buildRoster(
      "ecell",
      {
        name: "Rohan Das",
        roleTitle: "E-Cell Lead",
        email: "rohan.das@svce.edu.in",
        linkedinUrl: "https://www.linkedin.com/in/rohan-das",
      },
      [
        {
          name: "Shruti Agarwal",
          roleTitle: "Incubation & Mentorship Domain Lead",
          email: "shruti.agarwal@svce.edu.in",
          linkedinUrl: "https://www.linkedin.com/in/shruti-agarwal",
        },
        {
          name: "Manish Tiwari",
          roleTitle: "Product & Pitch Domain Lead",
          email: "manish.tiwari@svce.edu.in",
          linkedinUrl: "https://www.linkedin.com/in/manish-tiwari",
        },
        {
          name: "Kavya Subramanian",
          roleTitle: "Corporate Relations Domain Lead",
          email: "kavya.subramanian@svce.edu.in",
          linkedinUrl: "https://www.linkedin.com/in/kavya-subramanian",
        },
      ],
      {
        name: "Tarun Balaji",
        roleTitle: "Portal & Web Technical Support Lead",
        email: "tarun.balaji@svce.edu.in",
        linkedinUrl: "https://www.linkedin.com/in/tarun-balaji",
      },
      [
        {
          name: "Aishwarya N",
          email: "aishwarya.n@svce.edu.in",
          linkedinUrl: "https://www.linkedin.com/in/aishwarya-n",
        },
        {
          name: "Deepak Kumar",
          email: "deepak.kumar@svce.edu.in",
          linkedinUrl: "https://www.linkedin.com/in/deepak-kumar",
        },
        {
          name: "Nandini Bose",
          email: "nandini.bose@svce.edu.in",
          linkedinUrl: "https://www.linkedin.com/in/nandini-bose",
        },
        {
          name: "Gaurav Shetty",
          email: "gaurav.shetty@svce.edu.in",
          linkedinUrl: "https://www.linkedin.com/in/gaurav-shetty",
        },
        {
          name: "Ritika Sen",
          email: "ritika.sen@svce.edu.in",
          linkedinUrl: "https://www.linkedin.com/in/ritika-sen",
        },
      ],
    ),
    memberCount: 72,
    status: "approved",
    createdAt: "2024-02-20T09:00:00.000Z",
  },
  {
    id: "org-photo",
    name: "Shutter Society",
    slug: "shutter-society",
    logo: "/images/covers/code.svg",
    coverImage: "/images/campus-hero.png",
    category: "Arts and Photography",
    shortDescription: "Explore visual storytelling through photography, film, and design.",
    description:
      "Shutter Society is a creative community for photography walks, editorial projects, short films, and visual art exhibitions.",
    objectives: ["Build visual literacy", "Document campus life", "Host public exhibitions"],
    activities: ["Photo walks", "Editing labs", "Documentary projects", "Art exhibitions"],
    head: {
      name: "Ishita Rao",
      email: "ishita.rao@svce.edu.in",
      linkedinUrl: "https://www.linkedin.com/in/ishita-rao",
    },
    teamMembers: buildRoster(
      "photo",
      {
        name: "Ishita Rao",
        roleTitle: "Club Lead",
        email: "ishita.rao@svce.edu.in",
        linkedinUrl: "https://www.linkedin.com/in/ishita-rao",
      },
      [
        {
          name: "Akash Patel",
          roleTitle: "Portrait & Street Domain Lead",
          email: "akash.patel@svce.edu.in",
          linkedinUrl: "https://www.linkedin.com/in/akash-patel",
        },
        {
          name: "Diya Kapoor",
          roleTitle: "Cinematography Domain Lead",
          email: "diya.kapoor@svce.edu.in",
          linkedinUrl: "https://www.linkedin.com/in/diya-kapoor",
        },
        {
          name: "Yashwant Sai",
          roleTitle: "Post-Processing Domain Lead",
          email: "yashwant.sai@svce.edu.in",
          linkedinUrl: "https://www.linkedin.com/in/yashwant-sai",
        },
      ],
      {
        name: "Kiran Babu",
        roleTitle: "Camera Gear Technical Support Lead",
        email: "kiran.babu@svce.edu.in",
        linkedinUrl: "https://www.linkedin.com/in/kiran-babu",
      },
      [
        {
          name: "Bhavana S",
          email: "bhavana.s@svce.edu.in",
          linkedinUrl: "https://www.linkedin.com/in/bhavana-s",
        },
        {
          name: "Chetan Verma",
          email: "chetan.verma@svce.edu.in",
          linkedinUrl: "https://www.linkedin.com/in/chetan-verma",
        },
        {
          name: "Mounika Devi",
          email: "mounika.devi@svce.edu.in",
          linkedinUrl: "https://www.linkedin.com/in/mounika-devi",
        },
        {
          name: "Pavan Kalyan",
          email: "pavan.kalyan@svce.edu.in",
          linkedinUrl: "https://www.linkedin.com/in/pavan-kalyan",
        },
        {
          name: "Simran Kaur",
          email: "simran.kaur@svce.edu.in",
          linkedinUrl: "https://www.linkedin.com/in/simran-kaur",
        },
      ],
    ),
    memberCount: 58,
    status: "approved",
    createdAt: "2024-07-09T09:00:00.000Z",
  },
  {
    id: "org-service",
    name: "Nirmaan Social Service",
    slug: "nirmaan-social-service",
    logo: "/images/covers/security.svg",
    coverImage: "/images/campus-hero.png",
    category: "Social Service",
    shortDescription:
      "Student-led service initiatives for education, sustainability, and the community.",
    description:
      "Nirmaan organizes sustained outreach projects with local communities, NGOs, and campus sustainability teams.",
    objectives: [
      "Create measurable social impact",
      "Build civic responsibility",
      "Partner with community organizations",
    ],
    activities: [
      "Learning drives",
      "Clean-campus campaigns",
      "Blood donation support",
      "Community technology clinics",
    ],
    head: {
      name: "Aarav Sharma",
      email: "aarav.sharma@svce.edu.in",
      linkedinUrl: "https://www.linkedin.com/in/aarav-sharma",
    },
    teamMembers: buildRoster(
      "service",
      {
        name: "Aarav Sharma",
        roleTitle: "Organization Lead",
        email: "aarav.sharma@svce.edu.in",
        linkedinUrl: "https://www.linkedin.com/in/aarav-sharma",
      },
      [
        {
          name: "Niharika Prasad",
          roleTitle: "Education Outreach Domain Lead",
          email: "niharika.prasad@svce.edu.in",
          linkedinUrl: "https://www.linkedin.com/in/niharika-prasad",
        },
        {
          name: "Vivek Chaitanya",
          roleTitle: "Sustainability Domain Lead",
          email: "vivek.chaitanya@svce.edu.in",
          linkedinUrl: "https://www.linkedin.com/in/vivek-chaitanya",
        },
        {
          name: "Swathi Reddy",
          roleTitle: "Community Health Domain Lead",
          email: "swathi.reddy@svce.edu.in",
          linkedinUrl: "https://www.linkedin.com/in/swathi-reddy",
        },
      ],
      {
        name: "Suresh Goud",
        roleTitle: "Operations Technical Support Lead",
        email: "suresh.goud@svce.edu.in",
        linkedinUrl: "https://www.linkedin.com/in/suresh-goud",
      },
      [
        {
          name: "Harika N",
          email: "harika.n@svce.edu.in",
          linkedinUrl: "https://www.linkedin.com/in/harika-n",
        },
        {
          name: "Lokesh Naidu",
          email: "lokesh.naidu@svce.edu.in",
          linkedinUrl: "https://www.linkedin.com/in/lokesh-naidu",
        },
        {
          name: "Pallavi Joshi",
          email: "pallavi.joshi@svce.edu.in",
          linkedinUrl: "https://www.linkedin.com/in/pallavi-joshi",
        },
        {
          name: "Rakesh Varma",
          email: "rakesh.varma@svce.edu.in",
          linkedinUrl: "https://www.linkedin.com/in/rakesh-varma",
        },
        {
          name: "Tejaswini M",
          email: "tejaswini.m@svce.edu.in",
          linkedinUrl: "https://www.linkedin.com/in/tejaswini-m",
        },
      ],
    ),
    memberCount: 103,
    status: "approved",
    createdAt: "2023-11-14T09:00:00.000Z",
  },
  {
    id: "org-sports",
    name: "SVCE Sports Collective",
    slug: "svce-sports-collective",
    logo: "/images/covers/health.svg",
    coverImage: "/images/campus-hero.png",
    category: "Sports",
    shortDescription: "Competitive and recreational sport for every SVCE student.",
    description:
      "The Sports Collective coordinates training, tournaments, wellness sessions, and interdepartmental competitions.",
    objectives: ["Encourage participation", "Develop competitive teams", "Promote well-being"],
    activities: [
      "Interdepartment tournaments",
      "Fitness clinics",
      "Cricket and football leagues",
      "Marathons",
    ],
    head: {
      name: "Meera Nair",
      email: "meera.nair@svce.edu.in",
      linkedinUrl: "https://www.linkedin.com/in/meera-nair",
    },
    teamMembers: buildRoster(
      "sports",
      {
        name: "Meera Nair",
        roleTitle: "Sports Collective Lead",
        email: "meera.nair@svce.edu.in",
        linkedinUrl: "https://www.linkedin.com/in/meera-nair",
      },
      [
        {
          name: "Rohit Yadav",
          roleTitle: "Cricket & Athletics Domain Lead",
          email: "rohit.yadav@svce.edu.in",
          linkedinUrl: "https://www.linkedin.com/in/rohit-yadav",
        },
        {
          name: "Sanya Mirza",
          roleTitle: "Badminton & Tennis Domain Lead",
          email: "sanya.mirza@svce.edu.in",
          linkedinUrl: "https://www.linkedin.com/in/sanya-mirza",
        },
        {
          name: "Naveen Chandra",
          roleTitle: "Football & Basketball Domain Lead",
          email: "naveen.chandra@svce.edu.in",
          linkedinUrl: "https://www.linkedin.com/in/naveen-chandra",
        },
      ],
      {
        name: "Ajay Krishna",
        roleTitle: "Scheduling Technical Support Lead",
        email: "ajay.krishna@svce.edu.in",
        linkedinUrl: "https://www.linkedin.com/in/ajay-krishna",
      },
      [
        {
          name: "Charan Teja",
          email: "charan.teja@svce.edu.in",
          linkedinUrl: "https://www.linkedin.com/in/charan-teja",
        },
        {
          name: "Geethika R",
          email: "geethika.r@svce.edu.in",
          linkedinUrl: "https://www.linkedin.com/in/geethika-r",
        },
        {
          name: "Koushik V",
          email: "koushik.v@svce.edu.in",
          linkedinUrl: "https://www.linkedin.com/in/koushik-v",
        },
        {
          name: "Madhuri L",
          email: "madhuri.l@svce.edu.in",
          linkedinUrl: "https://www.linkedin.com/in/madhuri-l",
        },
        {
          name: "Srinivas Rao",
          email: "srinivas.rao@svce.edu.in",
          linkedinUrl: "https://www.linkedin.com/in/srinivas-rao",
        },
      ],
    ),
    memberCount: 141,
    status: "approved",
    createdAt: "2024-01-05T09:00:00.000Z",
  },
];

export const MOCK_EVENTS: OrganizationEvent[] = [
  {
    id: "ev-robot-1",
    organizationId: "org-robotics",
    title: "Autonomous Line-Follower Challenge",
    description: "Design and tune a self-navigating robot in a timed campus challenge.",
    image: "/images/covers/drone.svg",
    date: "2026-12-19",
    time: "10:00 AM",
    venue: "Innovation Lab",
    status: "upcoming",
  },
  {
    id: "ev-robot-2",
    organizationId: "org-robotics",
    title: "ROS2 for Beginners",
    description: "A guided introduction to robot middleware and simulation.",
    image: "/images/covers/ai.svg",
    date: "2026-11-21",
    time: "2:30 PM",
    venue: "Seminar Hall 3",
    status: "completed",
  },
  {
    id: "ev-robot-3",
    organizationId: "org-robotics",
    title: "Robotics Open Lab",
    description: "Drop in to see current student robotics projects and live demonstrations.",
    image: "/images/covers/drone.svg",
    date: "2026-12-12",
    time: "10:00 AM - 4:00 PM",
    venue: "Innovation Lab",
    status: "ongoing",
  },
  {
    id: "ev-cultural-1",
    organizationId: "org-cultural",
    title: "Aarambh Open Stage",
    description: "An evening of music, poetry, and short performance pieces.",
    image: null,
    date: "2026-12-24",
    time: "5:30 PM",
    venue: "Central Auditorium",
    status: "upcoming",
  },
];
