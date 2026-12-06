import type { Database } from "@buildx/db";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  listMyGuidanceRequests,
  listPortalEvents,
  listPortalTaxonomy,
  listProjectComments,
  getNetworkingSnapshot,
} from "@buildx/db/queries/portal";
import {
  getProjectById,
  listMyProjects,
  listShowcaseProjects,
  type ShowcaseSort,
} from "@buildx/db/queries/projects";
import {
  SAMPLE_CATEGORIES,
  SAMPLE_CERTIFICATES,
  SAMPLE_COMMENTS,
  SAMPLE_DEPARTMENTS,
  SAMPLE_EVENTS,
  SAMPLE_GUIDANCE_TICKETS,
  SAMPLE_MY_PROJECTS,
  SAMPLE_NETWORKING,
  SAMPLE_NOTIFICATIONS,
  SAMPLE_PROFILE_SETTINGS,
  SAMPLE_PROJECT_DETAIL,
  SAMPLE_SHOWCASE_PROJECTS,
  SAMPLE_STUDENT,
  SAMPLE_TECH_STACKS,
} from "./sample-data";

type Client = SupabaseClient<Database>;

export type StudentQuerySpec = {
  feature: string;
  route: string;
  tables: string[];
  queryDescription: string;
  sampleCount: number;
};

/**
 * Live Supabase student-view queries per feature.
 * Every query executes strictly under the authenticated student's RLS session.
 */
export const studentViewDbQueries = {
  async homeDashboard(supabase: Client, userId: string) {
    const [myProjects, certs, following, events, notifications, profile, taxonomy, showcase] =
      await Promise.all([
        listMyProjects(supabase, userId),
        supabase
          .from("certificates")
          .select("id, code, title, issued_at", { count: "exact" })
          .eq("recipient_id", userId)
          .eq("status", "valid")
          .order("issued_at", { ascending: false })
          .limit(1),
        supabase
          .from("connections")
          .select("id", { count: "exact", head: true })
          .eq("follower_id", userId)
          .eq("kind", "follow")
          .eq("status", "accepted"),
        supabase
          .from("events")
          .select("id, slug, title, starts_at, venue, is_online")
          .eq("status", "published")
          .is("deleted_at", null)
          .gte("starts_at", new Date().toISOString())
          .order("starts_at")
          .limit(3),
        supabase
          .from("notifications")
          .select("id, type, title, body, href, read_at, created_at")
          .eq("user_id", userId)
          .order("created_at", { ascending: false })
          .limit(5),
        supabase
          .from("profiles")
          .select("full_name, handle, avatar_url, department_id, last_portal_visit_at")
          .eq("id", userId)
          .maybeSingle(),
        listPortalTaxonomy(supabase),
        listShowcaseProjects(supabase, { sort: "newest", perPage: 6 }),
      ]);

    return {
      profile: profile.data,
      myProjects,
      certCount: certs.count ?? 0,
      recentCertificate: certs.data?.[0] ?? null,
      followingCount: following.count ?? 0,
      upcomingEvents: events.data ?? [],
      latestNotifications: notifications.data ?? [],
      taxonomy,
      showcase,
    };
  },

  exploreProjects(
    supabase: Client,
    filters: {
      q?: string;
      departmentCodes?: string[];
      categorySlugs?: string[];
      techSlugs?: string[];
      kind?: "solo" | "team";
      sort?: ShowcaseSort;
      page?: number;
      perPage?: number;
    } = {},
  ) {
    return listShowcaseProjects(supabase, filters);
  },

  async projectDetails(supabase: Client, projectId: string, viewerId: string) {
    const [project, comments] = await Promise.all([
      getProjectById(supabase, projectId),
      listProjectComments(supabase, projectId, viewerId),
    ]);
    return { project, comments };
  },

  yourProjects(supabase: Client, userId: string) {
    return listMyProjects(supabase, userId);
  },

  async teamsAndInvites(supabase: Client, userId: string, email: string) {
    const [{ data: pendingInvites }, { data: memberships }] = await Promise.all([
      supabase
        .from("team_invites")
        .select("id, token, team_id, project_id, invitee_name, role_label, expires_at, status")
        .eq("email", email.toLowerCase())
        .eq("status", "pending"),
      supabase.from("team_members").select("team_id, role, role_label").eq("profile_id", userId),
    ]);
    return { pendingInvites: pendingInvites ?? [], memberships: memberships ?? [] };
  },

  networking(supabase: Client, userId: string) {
    return getNetworkingSnapshot(supabase, userId);
  },

  async profileSettings(supabase: Client, userId: string) {
    const [{ data: profile }, { data: skills }, { data: mySkills }] = await Promise.all([
      supabase.from("profiles").select("*").eq("id", userId).maybeSingle(),
      supabase.from("skills").select("id, name, slug").order("name"),
      supabase.from("profile_skills").select("skill_id").eq("profile_id", userId),
    ]);
    return {
      profile,
      availableSkills: skills ?? [],
      mySkillIds: (mySkills ?? []).map((s) => s.skill_id),
    };
  },

  async certificates(supabase: Client, userId: string) {
    const { data, error } = await supabase
      .from("certificates")
      .select(
        "id, code, title, recipient_name, issued_at, status, revoked_reason, pdf_key, event_id, project_id",
      )
      .eq("recipient_id", userId)
      .order("issued_at", { ascending: false });
    if (error) throw error;
    return data ?? [];
  },

  events(supabase: Client, userId: string) {
    return listPortalEvents(supabase, userId);
  },

  guidance(supabase: Client, userId: string) {
    return listMyGuidanceRequests(supabase, userId);
  },

  async notifications(supabase: Client, userId: string) {
    const [{ data: items }, { data: preferences }] = await Promise.all([
      supabase
        .from("notifications")
        .select("id, type, title, body, href, read_at, created_at")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(100),
      supabase
        .from("notification_preferences")
        .select("event_type, in_app, email, digest")
        .eq("user_id", userId),
    ]);
    return { items: items ?? [], preferences: preferences ?? [] };
  },
};

/**
 * Sample-data query helpers mirroring the exact return shapes of the live portal queries.
 */
export function getSampleDatabaseSnapshot() {
  return {
    student: SAMPLE_STUDENT,
    taxonomy: {
      departments: SAMPLE_DEPARTMENTS,
      categories: SAMPLE_CATEGORIES,
      techStacks: SAMPLE_TECH_STACKS,
    },
    homeDashboard: {
      firstVisitGreeting: `Welcome, ${SAMPLE_STUDENT.name.split(" ")[0]}!`,
      returningGreeting: `Welcome back, ${SAMPLE_STUDENT.name.split(" ")[0]}!`,
      stats: {
        myProjects: SAMPLE_MY_PROJECTS.length,
        verifiedPublished: SAMPLE_MY_PROJECTS.filter(
          (p) => p.status === "published" || p.status === "featured",
        ).length,
        underReview: SAMPLE_MY_PROJECTS.filter((p) =>
          ["submitted", "under_review"].includes(p.status),
        ).length,
        following: SAMPLE_NETWORKING.following.length,
        certificates: SAMPLE_CERTIFICATES.filter((c) => c.status === "valid").length,
      },
      savedDraft: SAMPLE_MY_PROJECTS.find((p) => p.status === "draft") ?? null,
    },
    exploreProjects: SAMPLE_SHOWCASE_PROJECTS,
    projectDetail: SAMPLE_PROJECT_DETAIL,
    projectComments: SAMPLE_COMMENTS,
    yourProjects: SAMPLE_MY_PROJECTS,
    networking: SAMPLE_NETWORKING,
    profileSettings: SAMPLE_PROFILE_SETTINGS,
    certificates: SAMPLE_CERTIFICATES,
    events: SAMPLE_EVENTS,
    guidanceTickets: SAMPLE_GUIDANCE_TICKETS,
    notifications: SAMPLE_NOTIFICATIONS,
  };
}

export const STUDENT_QUERY_SPECS: StudentQuerySpec[] = [
  {
    feature: "Home Dashboard",
    route: "/",
    tables: [
      "profiles",
      "projects",
      "project_members",
      "certificates",
      "connections",
      "events",
      "notifications",
    ],
    queryDescription:
      "Loads student identity & persisted first-visit timestamp (`last_portal_visit_at`), unique owned/member project counts, valid certificate count, following count, upcoming events, latest notifications, and filtered verified showcase cards.",
    sampleCount: SAMPLE_SHOWCASE_PROJECTS.length,
  },
  {
    feature: "Explore Projects",
    route: "/explore",
    tables: [
      "projects",
      "departments",
      "project_tags",
      "tags",
      "project_tech_stacks",
      "tech_stacks",
      "project_media",
      "public_profiles",
    ],
    queryDescription:
      "Filters `status in ('published', 'featured')` projects by websearch `q`, department, category tag, tech stack, solo/team kind, and sort (`newest`, `upvoted`, `alpha`, `trending`) with server-side pagination.",
    sampleCount: SAMPLE_SHOWCASE_PROJECTS.length,
  },
  {
    feature: "Project Details & Discussion",
    route: "/projects/[id]",
    tables: [
      "projects",
      "project_members",
      "project_media",
      "project_links",
      "project_comments",
      "project_comment_likes",
      "project_upvotes",
      "project_status_history",
    ],
    queryDescription:
      "Hydrates canonical project record, member profiles (without exposing private emails/roll numbers), follow status, image/video media, status timeline, and 2-level threaded comments with like counts.",
    sampleCount: SAMPLE_COMMENTS.length,
  },
  {
    feature: "Upload & Team Invites",
    route: "/projects/new",
    tables: [
      "projects",
      "teams",
      "team_members",
      "team_invites",
      "project_members",
      "project_media",
      "project_tech_stacks",
      "project_tags",
    ],
    queryDescription:
      "Creates draft/submitted solo or team (2–5 members) project, normalizes & validates college-domain emails, stores pending `team_invites` with role labels, and atomically links accepted members via `respond_team_invite` RPC.",
    sampleCount: SAMPLE_MY_PROJECTS.length,
  },
  {
    feature: "Your Projects",
    route: "/projects",
    tables: ["projects", "project_members", "departments", "project_tags"],
    queryDescription:
      "Queries projects where `owner_id = auth.uid()` OR `project_members.profile_id = auth.uid()`, deduplicates by project ID, attaches student's role label and status bucket counts.",
    sampleCount: SAMPLE_MY_PROJECTS.length,
  },
  {
    feature: "Networking",
    route: "/network",
    tables: ["connections", "profiles", "profile_skills", "skills", "departments"],
    queryDescription:
      "Reads directional `connections` (`kind = 'follow'`, `status = 'accepted'`) for Following & Followers tabs plus campus/public student directory with skill & department tags.",
    sampleCount:
      SAMPLE_NETWORKING.following.length +
      SAMPLE_NETWORKING.followers.length +
      SAMPLE_NETWORKING.discover.length,
  },
  {
    feature: "Profile Settings",
    route: "/settings",
    tables: ["profiles", "profile_skills", "skills", "departments"],
    queryDescription:
      "Loads editable student fields (`full_name`, `handle`, `bio`, `avatar_url`, `github_url`, `linkedin_url`, `portfolio_url`, `visibility`, `open_to_collab`) alongside read-only verified email/roll number/department.",
    sampleCount: SAMPLE_PROFILE_SETTINGS.skills.length,
  },
  {
    feature: "Certificates",
    route: "/certificates",
    tables: ["certificates", "events", "projects"],
    queryDescription:
      "Queries `certificates` where `recipient_id = auth.uid()`, joins event/project titles, computes QR verification data URLs for `/verify/[code]`, and signs private PDF downloads via R2.",
    sampleCount: SAMPLE_CERTIFICATES.length,
  },
  {
    feature: "Events",
    route: "/events",
    tables: ["events", "event_registrations"],
    queryDescription:
      "Lists published events split by `ends_at >= now()` (upcoming) vs `< now()` (past), joined with student's `event_registrations` ticket code or external `registration_url`.",
    sampleCount: SAMPLE_EVENTS.length,
  },
  {
    feature: "Guidance",
    route: "/guidance",
    tables: ["support_tickets", "ticket_messages", "departments", "projects"],
    queryDescription:
      "Queries `support_tickets` where `kind = 'guidance'` and `requester_id = auth.uid()`, joined with non-internal `ticket_messages` for mentor replies and student follow-ups.",
    sampleCount: SAMPLE_GUIDANCE_TICKETS.length,
  },
  {
    feature: "Notifications",
    route: "/notifications",
    tables: ["notifications", "notification_preferences"],
    queryDescription:
      "Reads own `notifications` ordered newest-first with Realtime `INSERT` subscription and per-event channel preferences (`in_app`, `email`, `digest`).",
    sampleCount: SAMPLE_NOTIFICATIONS.length,
  },
];
