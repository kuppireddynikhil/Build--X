import { NextResponse } from "next/server";
import { normalizeEducationEntries } from "@/lib/profile-details";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createAdminSupabaseClient, createServerSupabaseClient } from "@/lib/supabase/server";
import type { StudentCertificate, StudentProfile, StudentProject } from "@/lib/types";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const VERIFIED_STATUSES = new Set(["approved", "published", "featured"]);

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ ok: false, error: "Supabase is not configured." }, { status: 503 });
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return NextResponse.json({ ok: false, error: "Supabase unavailable." }, { status: 503 });
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json({ ok: false, error: "Authentication required." }, { status: 401 });
  }

  const { id: rawParam } = await context.params;
  const targetParam = decodeURIComponent(rawParam ?? "").trim();
  if (!targetParam) {
    return NextResponse.json({ ok: false, error: "Profile identifier required." }, { status: 400 });
  }

  const adminClient = createAdminSupabaseClient();
  const dbClient = adminClient ?? supabase;

  const runProfileLookup = async (client: typeof dbClient) => {
    if (targetParam.startsWith("org-member-")) {
      return { data: null, error: null };
    }
    if (UUID_RE.test(targetParam)) {
      return client.from("profiles").select("*").eq("id", targetParam).maybeSingle();
    }
    return client.from("profiles").select("*").ilike("username", targetParam).maybeSingle();
  };

  let profileRes = await runProfileLookup(dbClient);
  if (profileRes.error && adminClient) {
    profileRes = await runProfileLookup(supabase);
  }

  // Fallback for organization roster members who have not created a Supabase Auth profile yet
  if (!profileRes.data && targetParam.startsWith("org-member-")) {
    const memberRowId = targetParam.slice("org-member-".length);
    const orgQuery = (c: typeof dbClient) =>
      c
        .from("organization_members")
        .select("*, organizations(id, name, slug, category)")
        .eq("id", memberRowId)
        .maybeSingle();

    let orgMemberRes = await orgQuery(dbClient);
    if (orgMemberRes.error && adminClient) {
      orgMemberRes = await orgQuery(supabase);
    }

    if (orgMemberRes.data) {
      const m = orgMemberRes.data as unknown as {
        id: string;
        name: string;
        role: string;
        role_title: string;
        email: string;
        linkedin_url?: string | null;
        branch_code?: string | null;
        study_year?: number | null;
        organizations?:
          | { id: string; name: string; slug: string }
          | { id: string; name: string; slug: string }[]
          | null;
      };
      const memberOrg = Array.isArray(m.organizations) ? m.organizations[0] : m.organizations;

      // Check if a profile actually exists matching this email
      if (m.email) {
        const byEmail = await dbClient
          .from("profiles")
          .select("*")
          .ilike("email", m.email.trim())
          .maybeSingle();
        if (byEmail.data) {
          profileRes = byEmail;
        }
      }

      if (!profileRes.data) {
        const fallbackProfile: StudentProfile = {
          id: targetParam,
          fullName: m.name,
          handle: m.email.split("@")[0] || m.name.toLowerCase().replace(/[^a-z0-9]+/g, "_"),
          email: m.email,
          rollNumber: "",
          departmentCode: m.branch_code ?? "",
          graduationYear: m.study_year ? 2026 + (4 - m.study_year) : 2027,
          studyYear: m.study_year ?? undefined,
          bio: `${m.role_title}${memberOrg?.name ? ` at ${memberOrg.name}` : ""}.`,
          avatarUrl: null,
          githubUrl: "",
          linkedinUrl: m.linkedin_url ?? "",
          portfolioUrl: "",
          visibility: "campus",
          openToCollab: false,
          skills: [],
          education: [],
        };

        return NextResponse.json({
          ok: true,
          isRegisteredProfile: false,
          isOwnProfile: false,
          profile: fallbackProfile,
          projects: [],
          certificates: [],
          network: {
            followingCount: 0,
            followersCount: 0,
            isFollowing: false,
            followsYou: false,
          },
          organizations: memberOrg
            ? [
                {
                  id: memberOrg.id,
                  name: memberOrg.name,
                  roleTitle: m.role_title,
                },
              ]
            : [],
        });
      }
    }
  }

  if (profileRes.error || !profileRes.data) {
    return NextResponse.json({ ok: false, error: "Student profile not found." }, { status: 404 });
  }

  const p = profileRes.data;
  const targetId = p.id as string;
  const isOwnProfile = targetId === user.id;
  if (p.visibility === "private" && !isOwnProfile) {
    return NextResponse.json({ ok: false, error: "This profile is private." }, { status: 404 });
  }

  const profile: StudentProfile = {
    id: targetId,
    fullName: p.full_name,
    handle: p.username,
    email: p.visibility === "private" && !isOwnProfile ? "" : p.email,
    rollNumber: p.roll_number ?? "",
    departmentCode: p.department_code ?? "",
    graduationYear: p.graduation_year ?? 2027,
    studyYear: p.study_year ?? undefined,
    phone: isOwnProfile ? (p.phone ?? null) : null,
    bio: p.bio ?? "",
    avatarUrl: p.avatar_url ?? null,
    githubUrl: p.github_url ?? "",
    linkedinUrl: p.linkedin_url ?? "",
    portfolioUrl: p.portfolio_url ?? "",
    visibility: p.visibility === "private" ? "private" : "campus",
    openToCollab: Boolean(p.open_to_collab),
    skills: Array.isArray(p.skills) ? p.skills : [],
    education: normalizeEducationEntries(p.education),
  };

  // Fetch projects (owned OR member of), certificates, peer follows, and organization memberships
  const queryClient = adminClient ?? supabase;
  const [
    memberProjectIdsRes,
    ownedProjectsRes,
    certsRes,
    followsRes,
    orgMembersRes,
  ] = await Promise.all([
    queryClient.from("project_members").select("project_id").eq("user_id", targetId),
    queryClient
      .from("projects")
      .select("*, project_members(*)")
      .eq("owner_id", targetId)
      .order("updated_at", { ascending: false }),
    queryClient
      .from("certificates")
      .select("*")
      .eq("user_id", targetId)
      .order("issued_at", { ascending: false }),
    queryClient
      .from("peer_follows")
      .select("follower_id, following_id")
      .or(`follower_id.eq.${targetId},following_id.eq.${targetId}`),
    p.email
      ? queryClient
          .from("organization_members")
          .select("role_title, organizations(id, name, status)")
          .ilike("email", p.email)
      : Promise.resolve({ data: [], error: null }),
  ]);

  const memberProjIds = (memberProjectIdsRes.data ?? []).map((r) => r.project_id as string);
  const ownedIds = new Set((ownedProjectsRes.data ?? []).map((r) => r.id as string));
  const extraProjIds = memberProjIds.filter((pid) => !ownedIds.has(pid));

  const extraProjectsRes =
    extraProjIds.length > 0
      ? await queryClient
          .from("projects")
          .select("*, project_members(*)")
          .in("id", extraProjIds)
          .order("updated_at", { ascending: false })
      : { data: [], error: null };

  const allProjectRows = [...(ownedProjectsRes.data ?? []), ...(extraProjectsRes.data ?? [])]
    .filter((row) => isOwnProfile || VERIFIED_STATUSES.has(row.status))
    .sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at)));

  const projects: StudentProject[] = allProjectRows.map((row) => ({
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

  const certificates: StudentCertificate[] = (certsRes.data ?? [])
    .filter((c) => isOwnProfile || c.status === "valid")
    .map((c) => ({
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

  const followRows = followsRes.data ?? [];
  const followingCount = followRows.filter((f) => f.follower_id === targetId).length;
  const followersCount = followRows.filter((f) => f.following_id === targetId).length;
  const isFollowing = followRows.some(
    (f) => f.follower_id === user.id && f.following_id === targetId,
  );
  const followsYou = followRows.some(
    (f) => f.follower_id === targetId && f.following_id === user.id,
  );

  const organizations = (orgMembersRes.data ?? [])
    .map((row) => {
      const typedRow = row as unknown as {
        role_title: string;
        organizations?:
          | { id: string; name: string; status: string }
          | { id: string; name: string; status: string }[]
          | null;
      };
      const org = Array.isArray(typedRow.organizations)
        ? typedRow.organizations[0]
        : typedRow.organizations;
      if (!org || org.status !== "approved") return null;
      return {
        id: org.id,
        name: org.name,
        roleTitle: typedRow.role_title,
      };
    })
    .filter((item): item is { id: string; name: string; roleTitle: string } => item !== null);

  return NextResponse.json({
    ok: true,
    isRegisteredProfile: true,
    isOwnProfile,
    profile,
    projects,
    certificates,
    network: {
      followingCount,
      followersCount,
      isFollowing,
      followsYou,
    },
    organizations,
  });
}
