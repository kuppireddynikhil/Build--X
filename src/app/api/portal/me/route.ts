import { NextResponse } from "next/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import type {
  CampusEvent,
  DepartmentOption,
  PortalNotification,
  StudentCertificate,
  StudentProfile,
  StudentProject,
  SupportTicket,
  SupportTicketAttachment,
  SupportTicketMessage,
} from "@/lib/types";

export async function GET() {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ configured: false, authenticated: false });
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return NextResponse.json({ configured: false, authenticated: false });
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json({ configured: true, authenticated: false });
  }

  const [
    profileRes,
    departmentsRes,
    projectsRes,
    eventsRes,
    regsRes,
    certsRes,
    notifsRes,
    ticketsRes,
  ] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
    supabase.from("departments").select("id, code, name").order("code", { ascending: true }),
    supabase
      .from("projects")
      .select("*, project_members(*)")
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
    supabase
      .from("support_tickets")
      .select("*, ticket_messages(*), ticket_attachments(*)")
      .eq("student_id", user.id)
      .eq("support_channel", "help_support")
      .order("updated_at", { ascending: false }),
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
  };

  const departments: DepartmentOption[] = (departmentsRes.data ?? []).map((d) => ({
    id: d.code,
    code: d.code,
    name: d.name,
  }));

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
    academicYearLabel: row.academic_year_label ?? "2026–27",
    repoUrl: row.repo_url ?? null,
    demoUrl: row.demo_url ?? null,
    videoUrl: row.video_url ?? null,
    coverUrl: row.cover_url ?? "/images/covers/ai.svg",
    images: [{ url: row.cover_url ?? "/images/covers/ai.svg", alt: row.title }],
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
    upvotedByMe: false,
    readinessScore: row.readiness_score ?? null,
    verifiedBy: row.verified_by ?? null,
    submittedAt: row.submitted_at ?? null,
    publishedAt: row.published_at ?? null,
    featuredAt: row.featured_at ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    history: [],
    latestReview: null,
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
    events,
    certificates,
    notifications,
    supportTickets,
  });
}
