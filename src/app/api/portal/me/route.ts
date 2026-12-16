import { NextResponse } from "next/server";
import { DEFAULT_NOTIFICATION_PREFS } from "@/lib/portal-constants";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import type {
  CampusEvent,
  DepartmentOption,
  GuidanceReply,
  GuidanceRequest,
  NetworkPeer,
  NotificationPreferenceItem,
  PortalNotification,
  ProjectInviteItem,
  StudentCertificate,
  StudentComment,
  StudentProfile,
  StudentProject,
  StudentTeam,
  SupportSubmission,
  SupportTicket,
  SupportTicketAttachment,
  SupportTicketMessage,
} from "@/lib/types";

async function probeSupabaseConnection(
  supabase: NonNullable<Awaited<ReturnType<typeof createServerSupabaseClient>>>,
): Promise<boolean> {
  try {
    const timeout = new Promise<{ timedOut: true }>((resolve) =>
      setTimeout(() => resolve({ timedOut: true }), 2500),
    );
    const probe = supabase.from("departments").select("id").limit(1);
    const result = await Promise.race([probe, timeout]);
    if ("timedOut" in result) return false;
    if (result.status === 0 || result.status >= 500) return false;
    if (result.error) {
      const msg = `${result.error.message ?? ""} ${result.error.details ?? ""}`.toLowerCase();
      const code = (result.error.code ?? "").toUpperCase();
      if (
        msg.includes("fetch failed") ||
        msg.includes("econnrefused") ||
        msg.includes("enotfound") ||
        msg.includes("etimedout") ||
        msg.includes("network") ||
        code.startsWith("PGRST0")
      ) {
        return false;
      }
    }
    return true;
  } catch {
    return false;
  }
}

export async function GET() {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ configured: false, connected: false, authenticated: false });
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return NextResponse.json({ configured: false, connected: false, authenticated: false });
  }

  let user: { id: string; email?: string | null; user_metadata?: Record<string, unknown> } | null = null;
  let authError: unknown = null;
  try {
    const authRes = await supabase.auth.getUser();
    user = authRes.data.user;
    authError = authRes.error;
  } catch (err) {
    authError = err;
  }

  if (authError || !user) {
    const connected = await probeSupabaseConnection(supabase);
    return NextResponse.json({ configured: true, connected, authenticated: false });
  }

  const [
    profileRes,
    departmentsRes,
    projectsRes,
    upvotesRes,
    savedRes,
    commentsRes,
    commentLikesRes,
    peersRes,
    followsRes,
    teamsRes,
    invitesRes,
    guidanceRes,
    eventsRes,
    regsRes,
    certsRes,
    notifsRes,
    prefsRes,
    contactRes,
    ticketsRes,
    reviewsRes,
    historyRes,
  ] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
    supabase.from("departments").select("id, code, name").order("code", { ascending: true }),
    supabase
      .from("projects")
      .select("*, project_members(*)")
      .order("updated_at", { ascending: false }),
    supabase.from("project_upvotes").select("project_id").eq("user_id", user.id),
    supabase.from("saved_projects").select("project_id").eq("user_id", user.id),
    supabase.from("project_comments").select("*").order("created_at", { ascending: true }),
    supabase.from("comment_likes").select("comment_id, user_id"),
    supabase
      .from("profiles")
      .select("id, full_name, roll_number, username, avatar_url, bio, department_code, graduation_year, skills, open_to_collab")
      .eq("role", "student")
      .neq("id", user.id),
    supabase
      .from("peer_follows")
      .select("follower_id, following_id")
      .or(`follower_id.eq.${user.id},following_id.eq.${user.id}`),
    supabase.from("teams").select("*, team_members(*)").order("created_at", { ascending: false }),
    supabase.from("team_invites").select("*").order("created_at", { ascending: false }),
    supabase
      .from("guidance_requests")
      .select("*, guidance_messages(*)")
      .eq("student_id", user.id)
      .order("updated_at", { ascending: false }),
    supabase.from("events").select("*").order("starts_at", { ascending: true }),
    supabase.from("event_registrations").select("*").eq("user_id", user.id),
    supabase
      .from("certificates")
      .select("*")
      .eq("user_id", user.id)
      .order("issued_at", { ascending: false }),
    supabase
      .from("notifications")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false }),
    supabase.from("notification_preferences").select("*").eq("user_id", user.id),
    supabase
      .from("contact_messages")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false }),
    supabase
      .from("support_tickets")
      .select("*, ticket_messages(*), ticket_attachments(*)")
      .eq("student_id", user.id)
      .eq("support_channel", "help_support")
      .order("updated_at", { ascending: false }),
    supabase
      .from("project_reviews")
      .select("*")
      .order("created_at", { ascending: false }),
    supabase
      .from("project_status_history")
      .select("*")
      .order("created_at", { ascending: true }),
  ]);

  if (profileRes.error || !profileRes.data) {
    return NextResponse.json(
      {
        configured: true,
        authenticated: false,
        error: "Student profile record not found in Supabase.",
      },
      { status: 404 },
    );
  }

  const p = profileRes.data;
  const viewer: StudentProfile = {
    id: p.id,
    fullName: p.full_name,
    handle: p.username,
    email: p.email,
    rollNumber: p.roll_number ?? "",
    departmentCode: p.department_code ?? "CSE",
    graduationYear: p.graduation_year ?? 2027,
    studyYear: p.study_year ?? undefined,
    phone: p.phone ?? null,
    bio: p.bio ?? "",
    avatarUrl: p.avatar_url ?? null,
    githubUrl: p.github_url ?? "",
    linkedinUrl: p.linkedin_url ?? "",
    portfolioUrl: p.portfolio_url ?? "",
    visibility: (p.visibility as StudentProfile["visibility"]) ?? "campus",
    openToCollab: Boolean(p.open_to_collab),
    skills: Array.isArray(p.skills) ? p.skills : [],
    education: p.education ?? null,
  };

  const departments: DepartmentOption[] = (departmentsRes.data ?? []).map((d) => ({
    id: d.code,
    code: d.code,
    name: d.name,
  }));
  const deptNameByCode = new Map(departments.map((d) => [d.code, d.name]));

  const upvotedProjectIds = new Set((upvotesRes.data ?? []).map((r) => r.project_id));
  const savedProjectIds = (savedRes.data ?? []).map((r) => r.project_id);

  const latestReviewByProject = new Map<string, StudentProject["latestReview"]>();
  for (const rev of reviewsRes.data ?? []) {
    if (!latestReviewByProject.has(rev.project_id)) {
      latestReviewByProject.set(rev.project_id, {
        id: rev.id,
        decision: rev.decision,
        feedback: rev.feedback,
        requiredChanges: Array.isArray(rev.required_changes) ? rev.required_changes : [],
        totalScore: rev.total_score ?? null,
        createdAt: rev.created_at,
      });
    }
  }

  const historyByProject = new Map<string, StudentProject["history"]>();
  for (const h of historyRes.data ?? []) {
    const list = historyByProject.get(h.project_id) ?? [];
    list.push({
      id: h.id,
      toStatus: h.to_status,
      note: h.note ?? null,
      createdAt: h.created_at,
    });
    historyByProject.set(h.project_id, list);
  }

  const projects: StudentProject[] = (projectsRes.data ?? []).map((row) => ({
    id: row.id,
    slug: row.slug,
    title: row.title,
    tagline: row.tagline ?? "",
    problem: row.problem ?? "",
    solution: row.solution ?? "",
    impact: row.impact ?? "",
    kind: row.kind === "team" ? "team" : "solo",
    status: row.status,
    ownerId: row.owner_id,
    departmentCode: row.department_code,
    organizationId: row.organization_id ?? null,
    academicYearLabel: row.academic_year_label ?? "2026–27",
    repoUrl: row.repo_url ?? null,
    demoUrl: row.demo_url ?? null,
    videoUrl: row.video_url ?? null,
    coverUrl: row.cover_url ?? "/images/covers/ai.svg",
    images:
      Array.isArray(row.images) && row.images.length > 0
        ? row.images
        : [{ url: row.cover_url ?? "/images/covers/ai.svg", alt: row.title }],
    links: [],
    tags: Array.isArray(row.tags) ? row.tags : [],
    techs: Array.isArray(row.techs) ? row.techs : [],
    members: Array.isArray(row.project_members)
      ? row.project_members.map(
          (m: {
            id: string;
            user_id?: string | null;
            name: string;
            roll_number?: string | null;
            handle?: string | null;
            department_code?: string | null;
            role?: string;
            role_label?: string;
          }) => ({
            id: m.user_id ?? m.id,
            name: m.name,
            rollNumber: m.roll_number ?? null,
            handle: m.handle ?? null,
            avatarUrl: null,
            departmentCode: m.department_code ?? null,
            role: m.role === "lead" ? "lead" : "member",
            roleLabel: m.role_label ?? "Member",
          }),
        )
      : [],
    achievements: [],
    upvoteCount: row.upvote_count ?? 0,
    upvotedByMe: upvotedProjectIds.has(row.id),
    readinessScore: row.readiness_score ?? null,
    verifiedBy: row.verified_by ?? null,
    submittedAt: row.submitted_at ?? null,
    publishedAt: row.published_at ?? null,
    featuredAt: row.featured_at ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    history: historyByProject.get(row.id) ?? [],
    latestReview: latestReviewByProject.get(row.id) ?? null,
  }));

  // Build threaded commentsByProject
  const likesByComment = new Map<string, { count: number; likedByMe: boolean }>();
  for (const like of commentLikesRes.data ?? []) {
    const entry = likesByComment.get(like.comment_id) ?? { count: 0, likedByMe: false };
    entry.count += 1;
    if (like.user_id === user.id) entry.likedByMe = true;
    likesByComment.set(like.comment_id, entry);
  }

  const commentNodeMap = new Map<string, StudentComment>();
  const commentsByProject: Record<string, StudentComment[]> = {};
  for (const row of commentsRes.data ?? []) {
    const likeInfo = likesByComment.get(row.id) ?? { count: 0, likedByMe: false };
    commentNodeMap.set(row.id, {
      id: row.id,
      projectId: row.project_id,
      parentId: row.parent_id ?? null,
      body: row.body,
      createdAt: row.created_at,
      author: {
        id: row.author_id,
        name: row.author_name,
        rollNumber: row.author_roll_number ?? null,
        handle: row.author_handle ?? null,
        avatarUrl: null,
        departmentCode: row.author_department_code ?? null,
      },
      likeCount: likeInfo.count,
      likedByMe: likeInfo.likedByMe,
      replies: [],
    });
  }
  for (const row of commentsRes.data ?? []) {
    const node = commentNodeMap.get(row.id);
    if (!node) continue;
    if (row.parent_id && commentNodeMap.has(row.parent_id)) {
      commentNodeMap.get(row.parent_id)!.replies.push(node);
    } else {
      if (!commentsByProject[row.project_id]) commentsByProject[row.project_id] = [];
      commentsByProject[row.project_id].push(node);
    }
  }

  // Peers & follows
  const followingIds = new Set(
    (followsRes.data ?? []).filter((f) => f.follower_id === user.id).map((f) => f.following_id),
  );
  const followerIds = new Set(
    (followsRes.data ?? []).filter((f) => f.following_id === user.id).map((f) => f.follower_id),
  );
  const peers: NetworkPeer[] = (peersRes.data ?? []).map((peer) => ({
    id: peer.id,
    fullName: peer.full_name,
    rollNumber: peer.roll_number ?? "",
    handle: peer.username,
    avatarUrl: peer.avatar_url ?? null,
    bio: peer.bio ?? "",
    departmentCode: peer.department_code ?? "CSE",
    departmentName: deptNameByCode.get(peer.department_code ?? "") ?? peer.department_code ?? "Engineering",
    graduationYear: peer.graduation_year ?? 2027,
    skills: Array.isArray(peer.skills) ? peer.skills : [],
    openToCollab: Boolean(peer.open_to_collab),
    isFollowing: followingIds.has(peer.id),
    followsYou: followerIds.has(peer.id),
  }));

  // Teams & Invites
  const teams: StudentTeam[] = (teamsRes.data ?? []).map((t) => {
    const members = Array.isArray(t.team_members)
      ? t.team_members.map(
          (m: {
            user_id: string;
            name: string;
            roll_number?: string;
            role: "lead" | "member";
            role_label?: string;
          }) => ({
            id: m.user_id,
            name: m.name,
            rollNumber: m.roll_number ?? "",
            role: m.role,
            roleLabel: m.role_label ?? "Member",
          }),
        )
      : [];
    const me = members.find((m: { id: string }) => m.id === user.id);
    return {
      id: t.id,
      name: t.name,
      slug: t.slug,
      description: t.description ?? "",
      departmentCode: t.department_code ?? null,
      myRole: me?.role ?? "member",
      members,
    };
  });

  const invites: ProjectInviteItem[] = (invitesRes.data ?? []).map((inv) => ({
    id: inv.id,
    teamId: inv.team_id,
    teamName: inv.team_name,
    projectId: inv.project_id ?? null,
    projectTitle: inv.project_title ?? null,
    email: inv.email,
    inviteeName: inv.invitee_name ?? null,
    roleLabel: inv.role_label ?? null,
    invitedByName: inv.invited_by_name,
    status: inv.status,
    expiresAt: inv.expires_at,
  }));

  // Guidance requests
  const guidanceRequests: GuidanceRequest[] = (guidanceRes.data ?? []).map((g) => ({
    id: g.id,
    number: g.number,
    subject: g.subject,
    departmentCode: g.department_code,
    projectId: g.project_id ?? null,
    projectTitle: g.project_title ?? null,
    abstract: g.abstract,
    contactPhone: g.contact_phone ?? null,
    repoUrl: g.repo_url ?? null,
    status: g.status,
    createdAt: g.created_at,
    updatedAt: g.updated_at,
    messages: Array.isArray(g.guidance_messages)
      ? [...g.guidance_messages]
          .sort(
            (a: { created_at: string }, b: { created_at: string }) =>
              new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
          )
          .map(
            (m: {
              id: string;
              author_name: string;
              author_role: GuidanceReply["authorRole"];
              body: string;
              created_at: string;
            }) => ({
              id: m.id,
              authorName: m.author_name,
              authorRole: m.author_role,
              body: m.body,
              createdAt: m.created_at,
            }),
          )
      : [],
  }));

  const regByEvent = new Map(
    (regsRes.data ?? []).map((r) => [
      r.event_id,
      { status: r.status as "registered" | "waitlisted" | "cancelled", ticketCode: r.ticket_code },
    ]),
  );

  const events: CampusEvent[] = (eventsRes.data ?? []).map((ev) => ({
    id: ev.id,
    slug: ev.slug,
    title: ev.title,
    type: ev.type,
    summary: ev.summary ?? "",
    startsAt: ev.starts_at,
    endsAt: ev.ends_at,
    venue: ev.venue ?? null,
    isOnline: Boolean(ev.is_online),
    capacity: ev.capacity ?? 100,
    registeredCount: ev.registered_count ?? 0,
    registrationUrl: ev.registration_url ?? null,
    myRegistration: regByEvent.get(ev.id) ?? null,
  }));

  const certificates: StudentCertificate[] = (certsRes.data ?? []).map((c) => ({
    id: c.id,
    code: c.code,
    title: c.title,
    recipientName: c.recipient_name,
    status: c.status,
    issuedAt: c.issued_at,
    eventTitle: c.event_title ?? null,
    projectTitle: c.project_title ?? null,
    hash: c.hash,
  }));

  const notifications: PortalNotification[] = (notifsRes.data ?? []).map((n) => ({
    id: n.id,
    type: n.type,
    title: n.title,
    body: n.body ?? null,
    href: n.href ?? null,
    readAt: n.read_at ?? null,
    createdAt: n.created_at,
  }));

  const prefMap = new Map(
    (prefsRes.data ?? []).map((pr) => [
      pr.event_type,
      {
        eventType: pr.event_type,
        label: pr.label,
        description: pr.description,
        inApp: Boolean(pr.in_app),
        email: Boolean(pr.email),
        digest: Boolean(pr.digest),
      },
    ]),
  );
  const notificationPrefs: NotificationPreferenceItem[] = DEFAULT_NOTIFICATION_PREFS.map(
    (base) => prefMap.get(base.eventType) ?? base,
  );

  const supportSubmissions: SupportSubmission[] = (contactRes.data ?? []).map((c) => ({
    id: c.id,
    number: c.number,
    name: c.name,
    email: c.email,
    role: c.role,
    message: c.message,
    createdAt: c.created_at,
  }));

  const projectTitleById = new Map(projects.map((pr) => [pr.id, pr.title]));

  const supportTickets: SupportTicket[] = await Promise.all(
    (ticketsRes.data ?? []).map(async (t) => {
      const rawMessages = Array.isArray(t.ticket_messages) ? t.ticket_messages : [];
      const visibleMessages: SupportTicketMessage[] = rawMessages
        .filter((m: { is_internal?: boolean }) => !m.is_internal)
        .sort(
          (a: { created_at: string }, b: { created_at: string }) =>
            new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
        )
        .map(
          (m: {
            id: string;
            ticket_id: string;
            author_id: string;
            author_name: string;
            author_role: "student" | "support" | "admin";
            body: string;
            created_at: string;
          }) => ({
            id: m.id,
            ticketId: m.ticket_id,
            authorId: m.author_id,
            authorName: m.author_name,
            authorRole: m.author_role,
            body: m.body,
            createdAt: m.created_at,
          }),
        );

      const rawAttachments = Array.isArray(t.ticket_attachments) ? t.ticket_attachments : [];
      const attachments: SupportTicketAttachment[] = await Promise.all(
        rawAttachments.map(
          async (att: {
            id: string;
            file_name: string;
            mime_type: "image/png" | "image/jpeg" | "image/webp";
            size_bytes: number;
            storage_key: string;
            created_at: string;
          }) => {
            const { data: signed } = await supabase.storage
              .from("support-attachments")
              .createSignedUrl(att.storage_key, 3600);
            return {
              id: att.id,
              fileName: att.file_name,
              mimeType: att.mime_type,
              sizeBytes: att.size_bytes,
              storageKey: att.storage_key,
              previewUrl: signed?.signedUrl ?? "",
              uploadedAt: att.created_at,
            };
          },
        ),
      );

      return {
        id: t.id,
        referenceNumber: t.reference_number,
        studentId: t.student_id,
        studentName: viewer.fullName,
        studentUsername: viewer.handle,
        studentEmail: viewer.email,
        studentRollNumber: viewer.rollNumber,
        type: t.ticket_type,
        category: t.category,
        priority: t.priority,
        departmentCode: t.department_code,
        contactNumber: t.contact_number,
        isProjectRelated: Boolean(t.project_id),
        projectId: t.project_id ?? null,
        projectTitle: t.project_id ? projectTitleById.get(t.project_id) ?? null : null,
        subject: t.subject,
        description: t.description,
        attachments,
        assignedTo: t.assigned_to ?? null,
        isVerified: Boolean(t.is_verified),
        status: t.status,
        unreadAdminReplyCount: t.unread_admin_reply_count ?? 0,
        createdAt: t.created_at,
        updatedAt: t.updated_at,
        messages: visibleMessages,
      };
    }),
  );

  return NextResponse.json({
    configured: true,
    authenticated: true,
    viewer,
    departments,
    projects,
    savedProjectIds,
    commentsByProject,
    peers,
    teams,
    invites,
    guidanceRequests,
    events,
    certificates,
    notifications,
    notificationPrefs,
    supportSubmissions,
    supportTickets,
  });
}
