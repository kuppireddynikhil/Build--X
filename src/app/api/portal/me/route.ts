import { NextResponse } from "next/server";
import { joinNameParts, splitFullName } from "@/lib/auth-config";
import { slugify } from "@/lib/utils";
import {
  getNotificationCutoffIso,
  pruneExpiredNotifications,
  withNotificationDateMessage,
} from "@/lib/notifications";
import {
  DEFAULT_GUILD_INVITE_TEMPLATE,
  DEFAULT_NOTIFICATION_PREFS,
  GUILD_DOMAINS,
} from "@/lib/portal-constants";
import { normalizeEducationEntries } from "@/lib/profile-details";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createAdminSupabaseClient, createServerSupabaseClient } from "@/lib/supabase/server";
import { formatDate } from "@/lib/utils";
import type {
  CampusEvent,
  DepartmentOption,
  GuidanceReply,
  GuidanceRequest,
  GuildEmailTemplate,
  GuildMemberItem,
  GuildPostItem,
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

  const notificationCutoffIso = getNotificationCutoffIso();
  // Purge expired notifications older than 10 days before loading the inbox/bar
  await supabase
    .from("notifications")
    .delete()
    .eq("user_id", user.id)
    .lt("created_at", notificationCutoffIso);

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
    orgEventsRes,
    guildPostsRes,
    guildTemplateRes,
    guildInvitesRes,
    guildMembershipsRes,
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
      .neq("id", user.id)
      .order("full_name", { ascending: true }),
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
      .gte("created_at", notificationCutoffIso)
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
    supabase
      .from("organization_events")
      .select("id, organization_id, title, event_date, venue, status, organizations(name, status)")
      .in("status", ["upcoming", "ongoing"]),
    supabase
      .from("guild_posts")
      .select("*")
      .order("created_at", { ascending: false }),
    supabase
      .from("guild_email_templates")
      .select("subject_template, body_template")
      .eq("key", "guild_collab_invite")
      .maybeSingle(),
    supabase
      .from("guild_collab_invites")
      .select("*")
      .order("created_at", { ascending: false }),
    supabase
      .from("guild_memberships")
      .select("domain_slug, user_id"),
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
  const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
  const nameFallback = splitFullName(p.full_name ?? "");
  const metaPhone = typeof meta.phone === "string" ? meta.phone.trim() || null : null;
  const metaFirstName = typeof meta.first_name === "string" ? meta.first_name.trim() || null : null;
  const metaLastName = typeof meta.last_name === "string" ? meta.last_name.trim() || null : null;

  const viewer: StudentProfile = {
    id: p.id,
    firstName: p.first_name ?? metaFirstName ?? nameFallback.firstName,
    lastName: p.last_name ?? metaLastName ?? nameFallback.lastName,
    fullName: p.full_name,
    handle: p.username,
    email: p.email,
    rollNumber: p.roll_number ?? "",
    departmentCode: p.department_code ?? "CSE",
    graduationYear: p.graduation_year ?? 2027,
    studyYear: p.study_year ?? undefined,
    phone: p.phone ?? metaPhone ?? null,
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

  const departments: DepartmentOption[] = (departmentsRes.data ?? []).map((d) => ({
    id: d.code,
    code: d.code,
    name: d.name,
  }));
  const deptNameByCode = new Map(departments.map((d) => [d.code, d.name]));
  const admin = createAdminSupabaseClient();
  let peerRows = peersRes.data ?? [];
  if (admin) {
    const adminPeersRes = await admin
      .from("profiles")
      .select(
        "id, full_name, roll_number, username, avatar_url, bio, department_code, graduation_year, skills, open_to_collab",
      )
      .neq("role", "admin")
      .or("visibility.in.(public,campus),visibility.is.null")
      .neq("id", user.id)
      .order("full_name", { ascending: true });
    if (!adminPeersRes.error && adminPeersRes.data) {
      peerRows = adminPeersRes.data;
    }
  }

  let effectiveFollowRows = followsRes.data ?? [];
  if ((followsRes.error || effectiveFollowRows.length === 0) && admin) {
    const adminFollowsRes = await admin
      .from("peer_follows")
      .select("follower_id, following_id")
      .or(`follower_id.eq.${user.id},following_id.eq.${user.id}`);
    if (!adminFollowsRes.error && adminFollowsRes.data) {
      effectiveFollowRows = adminFollowsRes.data;
    }
  }

  const followRelatedIds = [
    ...new Set(
      effectiveFollowRows
        .flatMap((f) => [f.follower_id as string, f.following_id as string])
        .filter((fid) => fid && fid !== user.id),
    ),
  ];
  const loadedPeerIds = new Set(peerRows.map((pr) => pr.id as string));
  const missingFollowPeerIds = followRelatedIds.filter((fid) => !loadedPeerIds.has(fid));
  if (missingFollowPeerIds.length > 0) {
    const followLookupClient = admin ?? supabase;
    const { data: missingPeers } = await followLookupClient
      .from("profiles")
      .select(
        "id, full_name, roll_number, username, avatar_url, bio, department_code, graduation_year, skills, open_to_collab",
      )
      .in("id", missingFollowPeerIds);
    if (Array.isArray(missingPeers) && missingPeers.length > 0) {
      peerRows = [...peerRows, ...missingPeers];
    }
  }

  const avatarByUserId = new Map<string, string | null>([[p.id, p.avatar_url ?? null]]);
  for (const peer of peerRows) {
    avatarByUserId.set(peer.id, peer.avatar_url ?? null);
  }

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
            avatarUrl: m.user_id ? (avatarByUserId.get(m.user_id) ?? null) : null,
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
        avatarUrl: avatarByUserId.get(row.author_id) ?? null,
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
    effectiveFollowRows.filter((f) => f.follower_id === user.id).map((f) => f.following_id),
  );
  const followerIds = new Set(
    effectiveFollowRows.filter((f) => f.following_id === user.id).map((f) => f.follower_id),
  );
  const peers: NetworkPeer[] = peerRows.map((peer) => ({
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

  // Teams & Invites (hydrate member email and phone from profiles)
  const teamMemberIds = [
    ...new Set(
      (teamsRes.data ?? []).flatMap((t) =>
        Array.isArray(t.team_members)
          ? t.team_members
              .map((m: { user_id?: string }) => m.user_id)
              .filter((id: string | undefined): id is string => Boolean(id))
          : [],
      ),
    ),
  ];

  const teamProfileLookup = admin ?? supabase;
  let teamMemberProfilesRes =
    teamMemberIds.length > 0
      ? await teamProfileLookup
          .from("profiles")
          .select("id, email, phone")
          .in("id", teamMemberIds)
      : { data: [], error: null };

  if (teamMemberProfilesRes.error && admin) {
    teamMemberProfilesRes = await supabase
      .from("profiles")
      .select("id, email, phone")
      .in("id", teamMemberIds);
  }

  const teamMemberContactById = new Map<string, { email: string | null; phone: string | null }>(
    (teamMemberProfilesRes.data ?? []).map((pr) => [
      pr.id,
      { email: pr.email ?? null, phone: pr.phone ?? null },
    ]),
  );
  teamMemberContactById.set(p.id, { email: p.email ?? null, phone: p.phone ?? null });

  const rawGuildRows = !guildPostsRes.error && Array.isArray(guildPostsRes.data) ? guildPostsRes.data : [];

  // Auto-provision teams for viewer's verified guild posts if verified directly in DB without trigger
  const unlinkedVerifiedGuilds = rawGuildRows.filter(
    (gp) => gp.author_id === user.id && gp.status === "verified" && !gp.team_id,
  );
  if (unlinkedVerifiedGuilds.length > 0) {
    const teamAdmin = createAdminSupabaseClient() ?? supabase;
    for (const gp of unlinkedVerifiedGuilds) {
      const teamName = (gp.team_name as string).trim();
      if (!teamName) continue;
      const escapedName = teamName.replace(/[\\%_]/g, "\\$&");
      const { data: existingTeam } = await teamAdmin
        .from("teams")
        .select("id")
        .eq("created_by", user.id)
        .ilike("name", escapedName)
        .maybeSingle();

      let resolvedTeamId = existingTeam?.id as string | undefined;
      if (!resolvedTeamId) {
        const newTeamId = crypto.randomUUID();
        const slug = `${slugify(teamName) || "team"}-${newTeamId.slice(0, 6)}`;
        const { error: teamCreateErr } = await teamAdmin.from("teams").insert({
          id: newTeamId,
          name: teamName,
          slug,
          description: `${(gp.domain_name as string) || "Guild"} · ${gp.project_title as string}`,
          department_code: (gp.department_code as string) || p.department_code || null,
          created_by: user.id,
        });
        if (!teamCreateErr) {
          resolvedTeamId = newTeamId;
        }
      }
      if (resolvedTeamId) {
        await teamAdmin.from("team_members").upsert(
          {
            team_id: resolvedTeamId,
            user_id: user.id,
            name: p.full_name,
            roll_number: p.roll_number ?? "",
            role: "lead",
            role_label: "Team Lead",
          },
          { onConflict: "team_id,user_id" },
        );
        await teamAdmin.from("guild_posts").update({ team_id: resolvedTeamId }).eq("id", gp.id);
        gp.team_id = resolvedTeamId;

        if (!teamsRes.data?.some((t) => t.id === resolvedTeamId)) {
          let { data: hydratedTeam } = await supabase
            .from("teams")
            .select("*, team_members(*)")
            .eq("id", resolvedTeamId)
            .maybeSingle();
          if (!hydratedTeam && teamAdmin !== supabase) {
            ({ data: hydratedTeam } = await teamAdmin
              .from("teams")
              .select("*, team_members(*)")
              .eq("id", resolvedTeamId)
              .maybeSingle());
          }
          if (hydratedTeam && Array.isArray(teamsRes.data)) {
            teamsRes.data.unshift(hydratedTeam);
          }
        }

        // Dispatch team invites for pre-selected Guild collaborators if not sent yet by trigger
        const preselected = Array.isArray(gp.invited_members)
          ? (gp.invited_members as { id?: string; name?: string; email?: string }[])
          : [];
        if (preselected.length > 0) {
          let insertedAny = false;
          for (const member of preselected) {
            const mEmail = member.email?.trim().toLowerCase();
            if (!mEmail || (member.id && member.id === user.id)) continue;
            const escapedMemberEmail = mEmail.replace(/[\\%_]/g, "\\$&");
            const { data: existingInv } = await teamAdmin
              .from("team_invites")
              .select("id")
              .eq("team_id", resolvedTeamId)
              .ilike("email", escapedMemberEmail)
              .limit(1)
              .maybeSingle();
            if (!existingInv) {
              const { error: invInsErr } = await teamAdmin.from("team_invites").insert({
                team_id: resolvedTeamId,
                team_name: teamName,
                project_id: (gp.project_id as string | null) ?? null,
                project_title: gp.project_title as string,
                email: mEmail,
                invitee_name: member.name?.trim() || null,
                role_label: "Collaborator",
                invited_by: user.id,
                invited_by_name: p.full_name,
              });
              if (!invInsErr) insertedAny = true;
            }
          }
          if (insertedAny) {
            const { data: refreshedInvites } = await supabase
              .from("team_invites")
              .select("*")
              .order("created_at", { ascending: false });
            if (Array.isArray(refreshedInvites) && Array.isArray(invitesRes.data)) {
              invitesRes.data.splice(0, invitesRes.data.length, ...refreshedInvites);
            }
          }
        }
      }
    }
  }

  const verifiedGuildTeamIds = new Set<string>();
  const verifiedGuildTeamNames = new Set<string>();
  const unverifiedGuildTeamIds = new Set<string>();
  const unverifiedGuildTeamNames = new Set<string>();

  for (const gp of rawGuildRows) {
    const tid = (gp.team_id as string | null) ?? null;
    const tname = ((gp.team_name as string | null) ?? "").trim().toLowerCase();
    if (gp.status === "verified") {
      if (tid) verifiedGuildTeamIds.add(tid);
      if (tname && gp.author_id === user.id) verifiedGuildTeamNames.add(tname);
    } else {
      if (tid) unverifiedGuildTeamIds.add(tid);
      if (tname && gp.author_id === user.id) unverifiedGuildTeamNames.add(tname);
    }
  }

  const teams: StudentTeam[] = (teamsRes.data ?? [])
    .map((t): StudentTeam | null => {
      const members = Array.isArray(t.team_members)
        ? t.team_members
            .map(
              (m: {
                user_id: string;
                name: string;
                roll_number?: string;
                role: "lead" | "member";
                role_label?: string;
              }) => {
                const contact = teamMemberContactById.get(m.user_id);
                return {
                  id: m.user_id,
                  name: m.name,
                  email: contact?.email ?? null,
                  phone: contact?.phone ?? null,
                  rollNumber: m.roll_number ?? "",
                  role: m.role,
                  roleLabel: m.role_label ?? (m.role === "lead" ? "Team Lead" : "Member"),
                };
              },
            )
            .sort((a: { role: "lead" | "member" }, b: { role: "lead" | "member" }) =>
              a.role === "lead" && b.role !== "lead"
                ? -1
                : b.role === "lead" && a.role !== "lead"
                  ? 1
                  : 0,
            )
        : [];
      const me = members.find((m: { id: string }) => m.id === user.id);
      const isCreator = t.created_by === user.id;
      if (!isCreator && !me) {
        return null;
      }
      const teamNameLower = ((t.name as string | null) ?? "").trim().toLowerCase();
      const hiddenBecauseUnverifiedGuild =
        (unverifiedGuildTeamIds.has(t.id) && !verifiedGuildTeamIds.has(t.id)) ||
        (isCreator &&
          unverifiedGuildTeamNames.has(teamNameLower) &&
          !verifiedGuildTeamNames.has(teamNameLower));
      if (hiddenBecauseUnverifiedGuild) {
        return null;
      }
      const lead = members.find((m: { role: string }) => m.role === "lead") ?? members[0];
      const teamPhone =
        lead?.phone || members.find((m: { phone: string | null }) => Boolean(m.phone))?.phone || null;
      return {
        id: t.id,
        name: t.name,
        slug: t.slug,
        description: t.description ?? "",
        departmentCode: t.department_code ?? null,
        contactNumber: teamPhone,
        myRole: isCreator || me?.role === "lead" ? "lead" : "member",
        members,
      };
    })
    .filter((team): team is StudentTeam => team !== null);

  const rawTeamInvites = invitesRes.data ?? [];
  const teamInviteEmails = [
    ...new Set(
      rawTeamInvites
        .map((inv) => (inv.email as string | undefined)?.trim().toLowerCase())
        .filter((em): em is string => Boolean(em)),
    ),
  ];
  const inviteProfileIdByEmail = new Map<string, string>();
  if (teamInviteEmails.length > 0) {
    const inviteEmailLookup = admin ?? supabase;
    const { data: inviteProfiles } = await inviteEmailLookup
      .from("profiles")
      .select("id, email")
      .in("email", teamInviteEmails);
    for (const ip of inviteProfiles ?? []) {
      if (ip.email) {
        inviteProfileIdByEmail.set((ip.email as string).trim().toLowerCase(), ip.id as string);
      }
    }
  }

  const invites: ProjectInviteItem[] = rawTeamInvites.map((inv) => ({
    id: inv.id,
    teamId: inv.team_id,
    teamName: inv.team_name,
    projectId: inv.project_id ?? null,
    projectTitle: inv.project_title ?? null,
    email: inv.email,
    inviteeName: inv.invitee_name ?? null,
    roleLabel: inv.role_label ?? null,
    invitedByName: inv.invited_by_name,
    senderUserId: (inv.invited_by as string | null) ?? null,
    recipientUserId:
      inviteProfileIdByEmail.get((inv.email as string).trim().toLowerCase()) ?? null,
    direction: inv.invited_by === user.id ? "sent" : "received",
    source: "team_invite",
    createdAt: inv.created_at,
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

  const rawNotifications: PortalNotification[] = (notifsRes.data ?? []).map((n) => ({
    id: n.id,
    type: n.type,
    title: n.title,
    body: n.body ?? null,
    href: n.href ?? null,
    readAt: n.read_at ?? null,
    createdAt: n.created_at,
  }));

  // Ensure upcoming/ongoing approved organization events (e.g. GDG Hackathon) surface in notifications
  if (!orgEventsRes.error && orgEventsRes.data && orgEventsRes.data.length > 0) {
    const now = new Date();
    const pendingOrgNotifs: {
      user_id: string;
      type: string;
      title: string;
      body: string;
      href: string;
    }[] = [];

    for (const ev of orgEventsRes.data as {
      id: string;
      organization_id: string;
      title: string;
      event_date: string;
      venue: string;
      status: string;
      organizations?: { name?: string; status?: string } | { name?: string; status?: string }[] | null;
    }[]) {
      const orgMeta = Array.isArray(ev.organizations) ? ev.organizations[0] : ev.organizations;
      if (orgMeta?.status && orgMeta.status !== "approved") continue;
      const orgName = orgMeta?.name ?? "Campus Organization";
      const evDateTs = new Date(ev.event_date).getTime();
      if (Number.isFinite(evDateTs) && now.getTime() - evDateTs > 10 * 24 * 60 * 60 * 1000) {
        continue;
      }

      const expectedHref = `/organizations/${ev.organization_id}`;
      const alreadyExists = rawNotifications.some(
        (n) =>
          n.href === expectedHref &&
          n.title.toLowerCase().includes(ev.title.toLowerCase()),
      );
      if (!alreadyExists) {
        pendingOrgNotifs.push({
          user_id: user.id,
          type: "organization.event",
          title: `${orgName} is conducting ${ev.title}`,
          body: withNotificationDateMessage(
            `Event Date: ${formatDate(ev.event_date, "medium")} · Venue: ${ev.venue}`,
            now,
          ),
          href: expectedHref,
        });
      }
    }

    if (pendingOrgNotifs.length > 0) {
      const { data: insertedOrgNotifs } = await supabase
        .from("notifications")
        .insert(pendingOrgNotifs)
        .select("*");
      for (const inserted of insertedOrgNotifs ?? []) {
        rawNotifications.unshift({
          id: inserted.id,
          type: inserted.type,
          title: inserted.title,
          body: inserted.body ?? null,
          href: inserted.href ?? null,
          readAt: inserted.read_at ?? null,
          createdAt: inserted.created_at,
        });
      }
    }
  }

  const notifications = pruneExpiredNotifications(rawNotifications);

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

  type GuildAuthorProfileRow = {
    id: string;
    full_name?: string | null;
    first_name?: string | null;
    last_name?: string | null;
    roll_number?: string | null;
    email?: string | null;
    phone?: string | null;
  };
  const guildAuthorIds = [
    ...new Set(rawGuildRows.map((gp) => gp.author_id as string).filter(Boolean)),
  ];
  let guildAuthorRows: GuildAuthorProfileRow[] = [];
  if (guildAuthorIds.length > 0) {
    const primaryAuthorRes = await teamProfileLookup
      .from("profiles")
      .select("id, full_name, first_name, last_name, roll_number, email, phone")
      .in("id", guildAuthorIds);
    if (!primaryAuthorRes.error && primaryAuthorRes.data) {
      guildAuthorRows = primaryAuthorRes.data as GuildAuthorProfileRow[];
    } else {
      let legacyAuthorRes = await teamProfileLookup
        .from("profiles")
        .select("id, full_name, roll_number, email, phone")
        .in("id", guildAuthorIds);
      if (legacyAuthorRes.error && admin) {
        legacyAuthorRes = await supabase
          .from("profiles")
          .select("id, full_name, roll_number, email, phone")
          .in("id", guildAuthorIds);
      }
      guildAuthorRows = (legacyAuthorRes.data ?? []) as GuildAuthorProfileRow[];
    }
  }
  const guildAuthorById = new Map(
    guildAuthorRows.map((pr) => {
      const joinedName = joinNameParts(pr.first_name ?? "", pr.last_name ?? "");
      return [
        pr.id,
        {
          fullName: joinedName || (pr.full_name ?? "SVCE Student"),
          rollNumber: pr.roll_number ?? "",
          email: pr.email ?? "",
          phone: pr.phone ?? null,
        },
      ];
    }),
  );

  const guildInviteCountByPost = new Map<string, number>();
  const myGuildInvitedPostIds = new Set<string>();
  const myGuildInviteSentAtByPost = new Map<string, string>();
  if (!guildInvitesRes.error && Array.isArray(guildInvitesRes.data)) {
    for (const gi of guildInvitesRes.data) {
      const postId = gi.guild_post_id as string;
      guildInviteCountByPost.set(postId, (guildInviteCountByPost.get(postId) ?? 0) + 1);
      if (gi.applicant_id === user.id) {
        myGuildInvitedPostIds.add(postId);
        const sentIso = (gi.updated_at as string | null) ?? (gi.created_at as string | null);
        if (sentIso) {
          myGuildInviteSentAtByPost.set(postId, sentIso);
        }
      }
    }
  }

  const guildPosts: GuildPostItem[] = rawGuildRows.map((gp) => {
    const author = guildAuthorById.get(gp.author_id as string);
    const domainMeta = GUILD_DOMAINS.find((d) => d.slug === gp.domain_slug);
    return {
      id: gp.id as string,
      domainSlug: gp.domain_slug as string,
      domainName: (gp.domain_name as string) || domainMeta?.name || (gp.domain_slug as string),
      authorId: gp.author_id as string,
      authorName: author?.fullName ?? (gp.author_id === user.id ? p.full_name : "SVCE Student"),
      authorRollNumber: author?.rollNumber ?? "",
      authorEmail: author?.email ?? "",
      authorPhone: author?.phone ?? null,
      departmentCode: gp.department_code as string,
      teamId: (gp.team_id as string | null) ?? null,
      teamName: gp.team_name as string,
      contactPhone: gp.contact_phone as string,
      projectId: (gp.project_id as string | null) ?? null,
      projectTitle: gp.project_title as string,
      problemStatement: (gp.problem_statement as string | null) ?? "",
      subject: gp.subject as string,
      abstract: gp.abstract as string,
      repoUrl: (gp.repo_url as string | null) ?? null,
      status: gp.status as GuildPostItem["status"],
      adminNote: (gp.admin_note as string | null) ?? null,
      verifiedAt: (gp.verified_at as string | null) ?? null,
      createdAt: gp.created_at as string,
      updatedAt: gp.updated_at as string,
      inviteCount: guildInviteCountByPost.get(gp.id as string) ?? 0,
      hasSentInvite: myGuildInvitedPostIds.has(gp.id as string),
      myInviteSentAt: myGuildInviteSentAtByPost.get(gp.id as string) ?? null,
    };
  });

  const guildPostsById = new Map(guildPosts.map((gp) => [gp.id, gp]));
  const rawGuildInviteRows =
    !guildInvitesRes.error && Array.isArray(guildInvitesRes.data)
      ? guildInvitesRes.data
      : admin
        ? ((
            await admin
              .from("guild_collab_invites")
              .select("*")
              .order("created_at", { ascending: false })
          ).data ?? [])
        : [];

  for (const gi of rawGuildInviteRows as {
    id: string;
    guild_post_id: string;
    applicant_id: string;
    applicant_name?: string;
    applicant_roll_number?: string | null;
    applicant_email?: string;
    status?: string;
    created_at?: string;
  }[]) {
    const post = guildPostsById.get(gi.guild_post_id);
    if (!post) continue;

    const isSentByViewer = gi.applicant_id === user.id;
    const isReceivedByViewer = post.authorId === user.id && !isSentByViewer;
    if (!isSentByViewer && !isReceivedByViewer) continue;

    const createdIso = gi.created_at ?? post.createdAt;
    const validStatus =
      gi.status === "accepted" ||
      gi.status === "declined" ||
      gi.status === "expired" ||
      gi.status === "removed"
        ? gi.status
        : "pending";

    invites.push({
      id: gi.id,
      teamId: post.teamId ?? post.id,
      teamName: post.teamName,
      projectId: post.projectId ?? null,
      projectTitle: post.projectTitle,
      email: isSentByViewer ? post.authorEmail : (gi.applicant_email ?? ""),
      inviteeName: isSentByViewer ? post.authorName : (gi.applicant_name ?? null),
      roleLabel: isSentByViewer ? "Guild Collaboration Request" : "Guild Collaborator",
      invitedByName: isSentByViewer ? viewer.fullName : (gi.applicant_name ?? "SVCE Student"),
      senderUserId: gi.applicant_id,
      recipientUserId: post.authorId,
      direction: isSentByViewer ? "sent" : "received",
      source: "guild_collab",
      guildPostId: post.id,
      applicantRollNumber: gi.applicant_roll_number ?? null,
      createdAt: createdIso,
      status: validStatus,
      expiresAt: createdIso,
    });
  }

  invites.sort((a, b) => {
    const ta = new Date(a.createdAt ?? a.expiresAt).getTime();
    const tb = new Date(b.createdAt ?? b.expiresAt).getTime();
    return (Number.isFinite(tb) ? tb : 0) - (Number.isFinite(ta) ? ta : 0);
  });

  const guildInviteTemplate: GuildEmailTemplate =
    !guildTemplateRes.error && guildTemplateRes.data
      ? {
          subjectTemplate: guildTemplateRes.data.subject_template,
          bodyTemplate: guildTemplateRes.data.body_template,
        }
      : DEFAULT_GUILD_INVITE_TEMPLATE;

  const joinedGuildSlugs: string[] = [];
  const guildMemberCounts: Record<string, number> = {};
  const guildMembersByDomain: Record<string, GuildMemberItem[]> = {};

  if (!guildMembershipsRes.error && Array.isArray(guildMembershipsRes.data)) {
    const guildUserIds = [
      ...new Set(guildMembershipsRes.data.map((gm) => gm.user_id as string).filter(Boolean)),
    ];
    let guildMemberRows: GuildAuthorProfileRow[] = [];
    if (guildUserIds.length > 0) {
      const gmProfilesRes = await teamProfileLookup
        .from("profiles")
        .select("id, full_name, first_name, last_name, roll_number, username, email, department_code, avatar_url")
        .in("id", guildUserIds);
      if (!gmProfilesRes.error && gmProfilesRes.data) {
        guildMemberRows = gmProfilesRes.data as (GuildAuthorProfileRow & {
          username?: string | null;
          department_code?: string | null;
          avatar_url?: string | null;
        })[];
      } else {
        const legacyGmRes = await teamProfileLookup
          .from("profiles")
          .select("id, full_name, roll_number, username, email, department_code, avatar_url")
          .in("id", guildUserIds);
        guildMemberRows = (legacyGmRes.data ?? []) as GuildAuthorProfileRow[];
      }
    }

    const gmProfileById = new Map(
      (
        guildMemberRows as (GuildAuthorProfileRow & {
          username?: string | null;
          department_code?: string | null;
          avatar_url?: string | null;
        })[]
      ).map((pr) => {
        const joinedName = joinNameParts(pr.first_name ?? "", pr.last_name ?? "");
        return [
          pr.id,
          {
            id: pr.id,
            fullName: joinedName || (pr.full_name ?? "SVCE Student"),
            rollNumber: pr.roll_number ?? "",
            handle: pr.username ?? "",
            email: pr.email ?? "",
            departmentCode: pr.department_code ?? "CSE",
            avatarUrl: pr.avatar_url ?? null,
            isFollowing: followingIds.has(pr.id),
            followsYou: followerIds.has(pr.id),
          } satisfies GuildMemberItem,
        ];
      }),
    );

    for (const gm of guildMembershipsRes.data) {
      const slug = gm.domain_slug as string;
      const uid = gm.user_id as string;
      guildMemberCounts[slug] = (guildMemberCounts[slug] ?? 0) + 1;
      if (uid === user.id && !joinedGuildSlugs.includes(slug)) {
        joinedGuildSlugs.push(slug);
      }
      const memberProfile = gmProfileById.get(uid);
      if (memberProfile) {
        if (!guildMembersByDomain[slug]) guildMembersByDomain[slug] = [];
        if (!guildMembersByDomain[slug].some((m) => m.id === memberProfile.id)) {
          guildMembersByDomain[slug].push(memberProfile);
        }
      }
    }

    for (const slug of Object.keys(guildMembersByDomain)) {
      guildMembersByDomain[slug].sort((a, b) => a.fullName.localeCompare(b.fullName));
    }
  }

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
    guildPosts,
    guildInviteTemplate,
    joinedGuildSlugs,
    guildMemberCounts,
    guildMembersByDomain,
    events,
    certificates,
    notifications,
    notificationPrefs,
    supportSubmissions,
    supportTickets,
  });
}
