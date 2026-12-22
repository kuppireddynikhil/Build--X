export type ProjectStatus =
  | "draft"
  | "submitted"
  | "under_review"
  | "in_progress"
  | "revision_required"
  | "approved"
  | "published"
  | "featured"
  | "rejected"
  | "unverified";

export type ProjectKind = "solo" | "team";

export type DepartmentOption = {
  id: string;
  code: string;
  name: string;
};

export type TagOption = {
  slug: string;
  name: string;
  kind: "category" | "domain" | "award";
};

export type GuildDomainOption = {
  slug: string;
  name: string;
  description: string;
};

export type GuildMemberItem = {
  id: string;
  fullName: string;
  rollNumber: string;
  handle: string;
  email: string;
  departmentCode: string;
  avatarUrl: string | null;
  isFollowing: boolean;
  followsYou: boolean;
};

export type GuildInvitedMemberInput = {
  id: string;
  name: string;
  email: string;
  rollNumber?: string;
};

export type GuildPostStatus = "pending_verification" | "verified" | "rejected" | "closed";

export type GuildPostItem = {
  id: string;
  domainSlug: string;
  domainName: string;
  authorId: string;
  authorName: string;
  authorRollNumber: string;
  authorEmail: string;
  authorPhone: string | null;
  departmentCode: string;
  teamId: string | null;
  teamName: string;
  contactPhone: string;
  projectId: string | null;
  projectTitle: string;
  problemStatement: string;
  subject: string;
  abstract: string;
  repoUrl: string | null;
  status: GuildPostStatus;
  adminNote: string | null;
  verifiedAt: string | null;
  createdAt: string;
  updatedAt: string;
  inviteCount: number;
  hasSentInvite: boolean;
  myInviteSentAt?: string | null;
};

export type GuildEmailTemplate = {
  subjectTemplate: string;
  bodyTemplate: string;
};

export type EducationLevel = "SSC" | "Inter" | "BTech";

export type EducationEntry = {
  id: string;
  level: EducationLevel;
  institutionName: string;
  startYear?: number | null;
  endYear: number;
  percentage?: number | null;
  cgpa?: number | null;
};

export type LegacyEducation = {
  institutionName: string;
  passOutYear: number;
  cgpa: number;
};

export type Education = EducationEntry;

export type Skill = {
  id: string;
  name: string;
  category?: string;
};

export type TechOption = {
  slug: string;
  name: string;
};

export type StudentProfile = {
  id: string;
  firstName?: string | null;
  lastName?: string | null;
  fullName: string;
  handle: string;
  email: string;
  rollNumber: string;
  departmentCode: string;
  graduationYear: number;
  studyYear?: number;
  phone?: string | null;
  bio: string;
  avatarUrl: string | null;
  githubUrl: string;
  linkedinUrl: string;
  portfolioUrl: string;
  visibility: "campus" | "private";
  openToCollab: boolean;
  skills: string[];
  education?: EducationEntry[] | null;
};

export type ProjectMemberItem = {
  id: string;
  name: string;
  rollNumber: string | null;
  handle: string | null;
  avatarUrl: string | null;
  departmentCode: string | null;
  role: "lead" | "member";
  roleLabel: string;
  email?: string | null;
  linkedinUrl?: string | null;
  githubUrl?: string | null;
};

export type ProjectReviewFeedback = {
  id: string;
  decision: "approve" | "request_revision" | "reject";
  feedback: string;
  requiredChanges: string[];
  totalScore: number | null;
  createdAt: string;
};

export type ProjectHistoryItem = {
  id: string;
  toStatus: ProjectStatus;
  note: string | null;
  createdAt: string;
};

export type ProjectAchievement = {
  id: string;
  title: string;
  description: string;
  receivedAt: string;
  awardedBy?: string | null;
};

export type ProjectInviteItem = {
  id: string;
  teamId: string;
  teamName: string;
  projectId: string | null;
  projectTitle: string | null;
  email: string;
  inviteeName: string | null;
  roleLabel: string | null;
  invitedByName: string;
  senderUserId?: string | null;
  recipientUserId?: string | null;
  direction?: "sent" | "received";
  source?: "team_invite" | "guild_collab";
  guildPostId?: string | null;
  applicantRollNumber?: string | null;
  createdAt?: string;
  status: "pending" | "accepted" | "declined" | "expired" | "removed";
  expiresAt: string;
};

export type StudentProject = {
  id: string;
  slug: string;
  title: string;
  tagline: string;
  problem: string;
  solution: string;
  impact: string;
  kind: ProjectKind;
  status: ProjectStatus;
  ownerId: string;
  departmentCode: string;
  organizationId?: string | null;
  academicYearLabel: string;
  repoUrl: string | null;
  demoUrl: string | null;
  videoUrl: string | null;
  coverUrl: string | null;
  images: { url: string; alt: string | null }[];
  links: { id: string; label: string; url: string }[];
  tags: { name: string; slug: string; kind: string }[];
  techs: string[];
  members: ProjectMemberItem[];
  achievements?: ProjectAchievement[];
  upvoteCount: number;
  upvotedByMe: boolean;
  readinessScore: number | null;
  verifiedBy: string | null;
  submittedAt: string | null;
  publishedAt: string | null;
  featuredAt: string | null;
  createdAt: string;
  updatedAt: string;
  history: ProjectHistoryItem[];
  latestReview: ProjectReviewFeedback | null;
};

export type StudentComment = {
  id: string;
  projectId: string;
  parentId: string | null;
  body: string;
  createdAt: string;
  author: {
    id: string;
    name: string;
    rollNumber: string | null;
    handle: string | null;
    avatarUrl: string | null;
    departmentCode: string | null;
  };
  likeCount: number;
  likedByMe: boolean;
  replies: StudentComment[];
};

export type NetworkPeer = {
  id: string;
  fullName: string;
  rollNumber: string;
  handle: string;
  avatarUrl: string | null;
  bio: string;
  departmentCode: string;
  departmentName: string;
  graduationYear: number;
  skills: string[];
  openToCollab: boolean;
  isFollowing: boolean;
  followsYou: boolean;
};

export type StudentTeam = {
  id: string;
  name: string;
  slug: string;
  description: string;
  departmentCode: string | null;
  contactNumber?: string | null;
  myRole: "lead" | "member";
  members: {
    id: string;
    name: string;
    email?: string | null;
    phone?: string | null;
    rollNumber: string;
    role: "lead" | "member";
    roleLabel: string;
  }[];
};

export type GuidanceReply = {
  id: string;
  authorName: string;
  authorRole: "Mentor" | "Admin" | "Student";
  body: string;
  createdAt: string;
};

export type GuidanceRequest = {
  id: string;
  number: number;
  subject: string;
  departmentCode: string;
  projectId: string | null;
  projectTitle: string | null;
  abstract: string;
  contactPhone: string | null;
  repoUrl: string | null;
  status: "open" | "pending" | "resolved" | "closed";
  createdAt: string;
  updatedAt: string;
  messages: GuidanceReply[];
};

export type CampusEvent = {
  id: string;
  slug: string;
  title: string;
  type: "hackathon" | "workshop" | "demo_day" | "seminar";
  summary: string;
  startsAt: string;
  endsAt: string;
  venue: string | null;
  isOnline: boolean;
  capacity: number;
  registeredCount: number;
  registrationUrl: string | null;
  myRegistration: {
    status: "registered" | "waitlisted" | "cancelled";
    ticketCode: string;
  } | null;
};

export type StudentCertificate = {
  id: string;
  code: string;
  title: string;
  recipientName: string;
  status: "valid" | "revoked";
  issuedAt: string;
  eventTitle: string | null;
  projectTitle: string | null;
  hash: string;
};

export type PortalNotification = {
  id: string;
  type: string;
  title: string;
  body: string | null;
  href: string | null;
  readAt: string | null;
  createdAt: string;
};

export type NotificationPreferenceItem = {
  eventType: string;
  label: string;
  description: string;
  inApp: boolean;
  email: boolean;
  digest: boolean;
};

export type FaqItem = {
  id: string;
  question: string;
  answer: string;
};

export type SupportSubmission = {
  id: string;
  number: number;
  name: string;
  email: string;
  role: string;
  message: string;
  createdAt: string;
};

export type SupportTicketType = "student_support" | "team_request";

export type SupportTicketCategory =
  | "login_problem"
  | "registration_problem"
  | "project_uploading_failure"
  | "file_upload_error"
  | "technical_problem"
  | "profile_problem"
  | "incorrect_project_information"
  | "approval_question"
  | "team_membership_issue"
  | "other";

export type SupportTicketPriority = "low" | "normal" | "high" | "urgent";

export type SupportTicketStatus =
  | "unchecked"
  | "unassigned"
  | "under_verification"
  | "in_progress"
  | "resolved"
  | "closed";

export type SupportTicketAttachment = {
  id: string;
  fileName: string;
  mimeType: "image/png" | "image/jpeg" | "image/webp";
  sizeBytes: number;
  previewUrl: string;
  storageKey?: string;
  uploadedAt: string;
};

export type SupportTicketMessage = {
  id: string;
  ticketId: string;
  authorId: string;
  authorName: string;
  authorRole: "student" | "support" | "admin";
  body: string;
  attachments?: SupportTicketAttachment[];
  isInternal?: boolean;
  createdAt: string;
};

export type SupportTicket = {
  id: string;
  referenceNumber: string;
  studentId: string;
  studentName: string;
  studentUsername: string;
  studentEmail: string;
  studentRollNumber: string;
  type: SupportTicketType;
  category: SupportTicketCategory;
  priority: SupportTicketPriority;
  departmentCode: string;
  contactNumber: string;
  isProjectRelated: boolean;
  projectId: string | null;
  projectTitle: string | null;
  subject: string;
  description: string;
  attachments: SupportTicketAttachment[];
  assignedTo: string | null;
  isVerified: boolean;
  status: SupportTicketStatus;
  unreadAdminReplyCount: number;
  createdAt: string;
  updatedAt: string;
  messages: SupportTicketMessage[];
};

export type DemoAccountPreset = {
  id: string;
  label: string;
  description: string;
  profile: StudentProfile;
};

export type OrganizationCategory =
  | "Technical"
  | "Cultural"
  | "Sports"
  | "Entrepreneurship"
  | "Social Service"
  | "Arts and Photography"
  | "Others";

export type OrganizationStatus = "approved" | "pending" | "draft";

export type OrganizationHeadContact = {
  name: string;
  email?: string;
  linkedinUrl?: string;
};

export type OrganizationMemberRole = "lead" | "domain_lead" | "tech_support" | "member";

export type OrganizationTeamMember = {
  id: string;
  name: string;
  role: OrganizationMemberRole;
  roleTitle: string;
  email?: string;
  linkedinUrl?: string;
  profileId?: string;
  profileHandle?: string;
  avatarUrl?: string | null;
  branchName?: string;
  studyYear?: number;
};

export type Organization = {
  id: string;
  name: string;
  slug: string;
  logo: string;
  coverImage: string;
  category: OrganizationCategory;
  shortDescription: string;
  description: string;
  objectives: string[];
  activities: string[];
  head: OrganizationHeadContact;
  teamMembers: OrganizationTeamMember[];
  memberCount: number;
  status: OrganizationStatus;
  createdAt: string;
};

export type OrganizationEvent = {
  id: string;
  organizationId: string;
  title: string;
  description: string;
  image: string | null;
  date: string;
  time: string;
  venue: string;
  status: "upcoming" | "ongoing" | "completed";
  myRegistration: {
    status: "registered";
    ticketCode: string;
  } | null;
};

