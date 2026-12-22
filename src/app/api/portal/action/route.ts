import { NextResponse } from "next/server";
import {
  DEFAULT_GUILD_INVITE_TEMPLATE,
  DEFAULT_NOTIFICATION_PREFS,
  GUILD_DOMAINS,
} from "@/lib/portal-constants";
import { joinNameParts, splitFullName, validatePhoneNumber } from "@/lib/auth-config";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { deleteProjectMediaFromR2 } from "@/lib/storage/r2";
import { notifyUserAndAdmins } from "@/lib/supabase/notifications";
import { withNotificationDateMessage } from "@/lib/notifications";
import { normalizeEducationEntries, validateEducationEntries } from "@/lib/profile-details";
import type { EducationEntry } from "@/lib/types";
import { createAdminSupabaseClient, createServerSupabaseClient } from "@/lib/supabase/server";
import { isProjectEditableStatus, slugify } from "@/lib/utils";

async function notifyFollowersProjectUploaded({
  supabase,
  ownerId,
  ownerName,
  projectId,
  projectTitle,
  departmentCode,
  now,
}: {
  supabase: NonNullable<Awaited<ReturnType<typeof createServerSupabaseClient>>>;
  ownerId: string;
  ownerName: string;
  projectId: string;
  projectTitle: string;
  departmentCode: string;
  now: string;
}) {
  const dbClient = createAdminSupabaseClient() ?? supabase;
  const { data: followers } = await dbClient
    .from("peer_follows")
    .select("follower_id")
    .eq("following_id", ownerId);

  const followerIds = [
    ...new Set(
      (followers ?? [])
        .map((row) => row.follower_id as string)
        .filter((fid) => fid && fid !== ownerId),
    ),
  ];

  if (followerIds.length === 0) return;

  await dbClient.from("notifications").insert(
    followerIds.map((followerId) => ({
      user_id: followerId,
      type: "project.following_uploaded",
      title: `${ownerName} uploaded a project: "${projectTitle}"`,
      body: withNotificationDateMessage(`${departmentCode} build uploaded`, now),
      href: `/projects/${projectId}`,
    })),
  );
}

async function notifyGuildDomainMembersOnUpload({
  supabase,
  ownerId,
  ownerName,
  domainSlug,
  domainName,
  projectTitle,
  href,
  now,
  excludeUserIds = [],
}: {
  supabase: NonNullable<Awaited<ReturnType<typeof createServerSupabaseClient>>>;
  ownerId: string;
  ownerName: string;
  domainSlug: string;
  domainName: string;
  projectTitle: string;
  href: string;
  now: string;
  excludeUserIds?: string[];
}) {
  const dbClient = createAdminSupabaseClient() ?? supabase;
  const { data: memberships, error } = await dbClient
    .from("guild_memberships")
    .select("user_id")
    .eq("domain_slug", domainSlug);

  if (error || !memberships || memberships.length === 0) return;

  const excluded = new Set([ownerId, ...excludeUserIds]);
  const memberIds = [
    ...new Set(
      memberships
        .map((row) => row.user_id as string)
        .filter((uid) => uid && !excluded.has(uid)),
    ),
  ];

  if (memberIds.length === 0) return;

  await dbClient.from("notifications").insert(
    memberIds.map((memberId) => ({
      user_id: memberId,
      type: "guild.project_uploaded",
      title: `New ${domainName} Guild project: "${projectTitle}"`,
      body: withNotificationDateMessage(`${ownerName} uploaded a project in ${domainName}.`, now),
      href,
    })),
  );
}

type RequestedTeamMember = {
  userId?: string;
  email?: string;
  roleLabel?: string;
};

async function syncProjectTeamMembers({
  supabase,
  projectId,
  projectTitle,
  kind,
  intent,
  ownerProfile,
  requestedMembers,
}: {
  supabase: NonNullable<Awaited<ReturnType<typeof createServerSupabaseClient>>>;
  projectId: string;
  projectTitle: string;
  kind: "solo" | "team";
  intent: "draft" | "submit";
  ownerProfile: {
    id: string;
    full_name: string;
    roll_number?: string | null;
    username?: string | null;
    department_code?: string | null;
  };
  requestedMembers?: RequestedTeamMember[];
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const leadRow = {
    project_id: projectId,
    user_id: ownerProfile.id,
    name: ownerProfile.full_name,
    roll_number: ownerProfile.roll_number ?? null,
    handle: ownerProfile.username ?? null,
    department_code: ownerProfile.department_code ?? null,
    role: "lead" as const,
    role_label: kind === "team" ? "Team Lead" : "Author",
  };

  if (kind !== "team") {
    await supabase.from("project_members").delete().eq("project_id", projectId);
    const { error } = await supabase.from("project_members").insert(leadRow);
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  }

  const rawRequested = Array.isArray(requestedMembers) ? requestedMembers : [];
  const profileLookupClient = createAdminSupabaseClient() ?? supabase;

  const uniqueRequests: RequestedTeamMember[] = [];
  const seenKeys = new Set<string>([ownerProfile.id]);

  for (const req of rawRequested) {
    if (!req) continue;
    const reqId = req.userId?.trim();
    const reqEmail = req.email?.trim().toLowerCase();
    const dedupKey = reqId || reqEmail;
    if (!dedupKey || seenKeys.has(dedupKey)) continue;
    seenKeys.add(dedupKey);
    uniqueRequests.push({
      userId: reqId,
      email: reqEmail,
      roleLabel: req.roleLabel?.trim() || "Collaborator",
    });
    if (uniqueRequests.length >= 4) break;
  }

  if (intent === "submit" && uniqueRequests.length === 0) {
    return {
      ok: false,
      error: "Team projects require at least 1 selected teammate (up to 4 collaborators plus Team Lead).",
    };
  }

  const resolvedCollaborators: {
    project_id: string;
    user_id: string;
    name: string;
    roll_number: string | null;
    handle: string | null;
    department_code: string | null;
    role: "member";
    role_label: string;
  }[] = [];
  const addedUserIds = new Set<string>([ownerProfile.id]);

  for (const item of uniqueRequests) {
    const queryMember = (
      client: NonNullable<ReturnType<typeof createAdminSupabaseClient>> | typeof supabase,
    ) => {
      let query = client
        .from("profiles")
        .select("id, full_name, roll_number, username, department_code, email");

      if (item.userId) {
        query = query.eq("id", item.userId);
      } else if (item.email) {
        query = query.ilike("email", item.email);
      }
      return query.maybeSingle();
    };

    if (!item.userId && !item.email) continue;

    let { data: memberProfile, error: lookupErr } = await queryMember(profileLookupClient);
    if (lookupErr && profileLookupClient !== supabase) {
      ({ data: memberProfile, error: lookupErr } = await queryMember(supabase));
    }
    if (!memberProfile) {
      return {
        ok: false,
        error: `Team member ${item.email ?? item.userId} was not found in the database.`,
      };
    }

    if (addedUserIds.has(memberProfile.id)) continue;
    addedUserIds.add(memberProfile.id);

    resolvedCollaborators.push({
      project_id: projectId,
      user_id: memberProfile.id,
      name: memberProfile.full_name,
      roll_number: memberProfile.roll_number ?? null,
      handle: memberProfile.username ?? null,
      department_code: memberProfile.department_code ?? null,
      role: "member",
      role_label: (item.roleLabel ?? "Collaborator").slice(0, 60) || "Collaborator",
    });
  }

  await supabase.from("project_members").delete().eq("project_id", projectId);
  const { error: insertError } = await supabase
    .from("project_members")
    .insert([leadRow, ...resolvedCollaborators]);

  if (insertError) {
    return { ok: false, error: insertError.message };
  }

  if (intent === "submit" && resolvedCollaborators.length > 0) {
    const adminOrClient = createAdminSupabaseClient() ?? supabase;
    const now = new Date().toISOString();
    await adminOrClient.from("notifications").insert(
      resolvedCollaborators.map((member) => ({
        user_id: member.user_id,
        type: "project.team_added",
        title: `Added as ${member.role_label} on "${projectTitle}"`,
        body: withNotificationDateMessage(
          `${ownerProfile.full_name} included you in this team project.`,
          now,
        ),
        href: `/projects/${projectId}`,
      })),
    );
  }

  return { ok: true };
}

type ActionBody =
  | {
    action: "updateProfile";
    patch: {
      firstName?: string | null;
      lastName?: string | null;
      fullName?: string;
      handle?: string;
      rollNumber?: string;
      phone?: string | null;
      departmentCode?: string;
      bio?: string;
      avatarUrl?: string | null;
      githubUrl?: string;
      linkedinUrl?: string;
      portfolioUrl?: string;
      visibility?: "campus" | "private";
      openToCollab?: boolean;
      skills?: string[];
      education?: EducationEntry[] | EducationEntry | null;
    };
  }
  | {
    action: "saveProject";
    intent: "draft" | "submit";
    existingId?: string;
    input: {
      title: string;
      departmentCode: string;
      categorySlug: string;
      tagline: string;
      problem: string;
      solution: string;
      impact?: string;
      kind: "solo" | "team";
      techs: string[];
      teamMembers?: RequestedTeamMember[];
      repoUrl?: string;
      demoUrl?: string;
      videoUrl?: string;
      coverUrl?: string;
      images?: { url: string; alt: string | null }[];
    };
  }
  | { action: "submitProject"; projectId: string }
  | { action: "deleteProject"; projectId: string }
  | { action: "toggleUpvote"; projectId: string }
  | { action: "toggleSaveProject"; projectId: string }
  | { action: "addComment"; projectId: string; body: string; parentId?: string | null }
  | { action: "toggleCommentLike"; commentId: string }
  | { action: "deleteComment"; commentId: string }
  | { action: "toggleFollowPeer"; targetUserId: string }
  | { action: "createTeam"; name: string; departmentCode: string; description: string }
  | {
    action: "sendTeamInvite";
    teamId: string;
    projectId?: string | null;
    email: string;
    inviteeName?: string;
    roleLabel?: string;
  }
  | { action: "respondInvite"; inviteId: string; decision: "accept" | "decline" }
  | { action: "revokeInvite"; inviteId: string }
  | { action: "removeTeamMember"; teamId: string; memberId: string }
  | { action: "updateTeamMemberRole"; teamId: string; memberId: string; roleLabel: string }
  | {
    action: "createGuildPost";
    domainSlug: string;
    departmentCode: string;
    projectId?: string | null;
    projectTitle: string;
    teamName: string;
    contactPhone: string;
    problemStatement: string;
    subject?: string;
    abstract: string;
    invitedMembers?: { id: string; name: string; email: string; rollNumber?: string }[];
    repoUrl?: string;
  }
  | { action: "sendGuildCollabInvite"; guildPostId: string }
  | { action: "respondGuildInvite"; inviteId: string; decision: "accept" | "decline" }
  | { action: "revokeGuildInvite"; inviteId: string }
  | { action: "toggleGuildMembership"; domainSlug: string }
  | {
    action: "createGuidanceRequest";
    subject: string;
    departmentCode: string;
    projectId?: string | null;
    abstract: string;
    contactPhone?: string;
    repoUrl?: string;
  }
  | { action: "registerEvent"; eventId: string }
  | { action: "cancelEventRegistration"; eventId: string }
  | { action: "registerOrganizationEvent"; eventId: string }
  | { action: "cancelOrganizationEventRegistration"; eventId: string }
  | { action: "markNotificationRead"; id: string }
  | { action: "markAllNotificationsRead" }
  | {
    action: "updateNotificationPref";
    eventType: string;
    patch: { inApp?: boolean; email?: boolean; digest?: boolean };
  }
  | { action: "createSupportMessage"; name: string; email: string; role: string; message: string };

export async function POST(request: Request) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ ok: false, error: "Supabase not configured." }, { status: 503 });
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

  let payload: ActionBody;
  try {
    payload = (await request.json()) as ActionBody;
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid request JSON." }, { status: 400 });
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile) {
    return NextResponse.json({ ok: false, error: "Profile not found." }, { status: 404 });
  }

  switch (payload.action) {
    case "updateProfile": {
      const p = payload.patch;
      const updateRow: Record<string, unknown> = { updated_at: new Date().toISOString() };
      let normalizedEducation: EducationEntry[] | null | undefined;
      if (p.education !== undefined) {
        normalizedEducation = p.education === null ? null : normalizeEducationEntries(p.education);
        if (normalizedEducation && normalizedEducation.length > 0) {
          const validationError = validateEducationEntries(normalizedEducation);
          if (validationError) {
            return NextResponse.json({ ok: false, error: validationError }, { status: 400 });
          }
        }
      }
      if (p.firstName !== undefined || p.lastName !== undefined) {
        const nextFirst = p.firstName?.trim() ?? "";
        const nextLast = p.lastName?.trim() ?? "";
        if (p.firstName !== undefined) updateRow.first_name = nextFirst || null;
        if (p.lastName !== undefined) updateRow.last_name = nextLast || null;
        if (p.fullName === undefined && (nextFirst || nextLast)) {
          updateRow.full_name = joinNameParts(nextFirst, nextLast);
        }
      }
      if (p.fullName !== undefined) {
        updateRow.full_name = p.fullName;
        if (p.firstName === undefined && p.lastName === undefined) {
          const split = splitFullName(p.fullName);
          updateRow.first_name = split.firstName || null;
          updateRow.last_name = split.lastName || null;
        }
      }
      if (p.handle !== undefined) updateRow.username = p.handle;
      if (p.rollNumber !== undefined) updateRow.roll_number = p.rollNumber;
      if (p.phone !== undefined) {
        const cleanPhone = (p.phone ?? "").trim();
        if (cleanPhone) {
          const phoneErr = validatePhoneNumber(cleanPhone);
          if (phoneErr) {
            return NextResponse.json({ ok: false, error: phoneErr }, { status: 400 });
          }
          updateRow.phone = cleanPhone;
        } else {
          updateRow.phone = null;
        }
      }
      if (p.departmentCode !== undefined) updateRow.department_code = p.departmentCode;
      if (p.bio !== undefined) updateRow.bio = p.bio;
      if (p.avatarUrl !== undefined) updateRow.avatar_url = p.avatarUrl;
      if (p.githubUrl !== undefined) updateRow.github_url = p.githubUrl;
      if (p.linkedinUrl !== undefined) updateRow.linkedin_url = p.linkedinUrl;
      if (p.portfolioUrl !== undefined) updateRow.portfolio_url = p.portfolioUrl;
      if (p.visibility !== undefined) updateRow.visibility = p.visibility;
      if (p.openToCollab !== undefined) updateRow.open_to_collab = p.openToCollab;
      if (p.skills !== undefined) updateRow.skills = p.skills;
      if (normalizedEducation !== undefined) {
        updateRow.education = normalizedEducation && normalizedEducation.length > 0 ? normalizedEducation : null;
      }

      let { error } = await supabase.from("profiles").update(updateRow).eq("id", user.id);
      if (
        error &&
        (error.message?.toLowerCase().includes("education") ||
          error.message?.toLowerCase().includes("first_name") ||
          error.message?.toLowerCase().includes("last_name"))
      ) {
        // Fallback when optional columns (education / first_name / last_name) have not been migrated yet
        const fallbackRow = { ...updateRow };
        const errMsg = error.message.toLowerCase();
        if (errMsg.includes("education")) delete fallbackRow.education;
        if (errMsg.includes("first_name") || errMsg.includes("last_name")) {
          delete fallbackRow.first_name;
          delete fallbackRow.last_name;
        }
        const retry = await supabase.from("profiles").update(fallbackRow).eq("id", user.id);
        error = retry.error;
        if (!error) {
          return NextResponse.json({
            ok: true,
            educationPersistedToDb: !errMsg.includes("education"),
          });
        }
      }
      if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 400 });

      const authMetadataPatch: Record<string, unknown> = {};
      if (updateRow.first_name !== undefined) authMetadataPatch.first_name = updateRow.first_name;
      if (updateRow.last_name !== undefined) authMetadataPatch.last_name = updateRow.last_name;
      if (updateRow.full_name !== undefined) authMetadataPatch.full_name = updateRow.full_name;
      if (updateRow.phone !== undefined) authMetadataPatch.phone = updateRow.phone;
      if (Object.keys(authMetadataPatch).length > 0) {
        await supabase.auth.updateUser({ data: authMetadataPatch }).catch(() => null);
      }

      return NextResponse.json({ ok: true, educationPersistedToDb: true });
    }

    case "saveProject": {
      const now = new Date().toISOString();
      const status = payload.intent === "submit" ? "unverified" : "draft";
      const inp = payload.input;
      const cover = inp.coverUrl?.trim() || "/images/covers/ai.svg";
      const normalizedImages =
        Array.isArray(inp.images) && inp.images.length > 0
          ? inp.images
            .filter((img) => img && typeof img.url === "string" && img.url.trim().length > 0)
            .slice(0, 4)
            .map((img) => ({ url: img.url.trim(), alt: img.alt ?? inp.title }))
          : [{ url: cover, alt: inp.title }];
      const tags = inp.categorySlug
        ? [{ name: inp.categorySlug.toUpperCase(), slug: inp.categorySlug, kind: "category" }]
        : [];

      if (payload.existingId) {
        const { data: existingProj } = await supabase
          .from("projects")
          .select("id, owner_id, status")
          .eq("id", payload.existingId)
          .maybeSingle();

        if (!existingProj || existingProj.owner_id !== user.id) {
          return NextResponse.json(
            { ok: false, error: "Project not found or not editable by your account." },
            { status: 404 },
          );
        }

        if (!isProjectEditableStatus(existingProj.status)) {
          return NextResponse.json(
            {
              ok: false,
              error: "Only Draft, Revision Required, and Unverified projects can be edited.",
            },
            { status: 403 },
          );
        }

        const { error } = await supabase
          .from("projects")
          .update({
            title: inp.title,
            tagline: inp.tagline,
            problem: inp.problem,
            solution: inp.solution,
            impact: inp.impact ?? "",
            kind: inp.kind,
            status,
            department_code: inp.departmentCode,
            repo_url: inp.repoUrl?.trim() || null,
            demo_url: inp.demoUrl?.trim() || null,
            video_url: inp.videoUrl?.trim() || null,
            cover_url: cover,
            images: normalizedImages,
            techs: inp.techs,
            tags,
            submitted_at: payload.intent === "submit" ? now : null,
            verified_by: payload.intent === "submit" ? "Unverified" : null,
            updated_at: now,
          })
          .eq("id", payload.existingId)
          .eq("owner_id", user.id);
        if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 400 });

        const memberSync = await syncProjectTeamMembers({
          supabase,
          projectId: payload.existingId,
          projectTitle: inp.title,
          kind: inp.kind,
          intent: payload.intent,
          ownerProfile: profile,
          requestedMembers: inp.teamMembers,
        });
        if (!memberSync.ok) {
          return NextResponse.json({ ok: false, error: memberSync.error }, { status: 400 });
        }

        await notifyUserAndAdmins({
          supabase,
          userId: user.id,
          type: payload.intent === "submit" ? "project.status_changed" : "project.updated",
          userTitle:
            payload.intent === "submit"
              ? `Project uploaded: "${inp.title}"`
              : `Project updated: "${inp.title}"`,
          userBody: withNotificationDateMessage(
            payload.intent === "submit"
              ? "Listed under Unverified until an admin starts review."
              : "Your changes to this project were saved successfully.",
            now,
          ),
          adminTitle:
            payload.intent === "submit"
              ? `Unverified project uploaded: "${inp.title}"`
              : `Project edited by ${profile.full_name}`,
          adminBody: withNotificationDateMessage(
            `${profile.full_name} (${inp.departmentCode}) updated "${inp.title}".`,
            now,
          ),
          href: `/projects/${payload.existingId}`,
        });

        if (payload.intent === "submit") {
          await notifyFollowersProjectUploaded({
            supabase,
            ownerId: user.id,
            ownerName: profile.full_name,
            projectId: payload.existingId,
            projectTitle: inp.title,
            departmentCode: inp.departmentCode,
            now,
          });
        }

        return NextResponse.json({ ok: true, id: payload.existingId });
      }

      const id = crypto.randomUUID();
      const slug = `${slugify(inp.title) || "project"}-${id.slice(0, 6)}`;
      const { error } = await supabase.from("projects").insert({
        id,
        slug,
        title: inp.title,
        tagline: inp.tagline,
        problem: inp.problem,
        solution: inp.solution,
        impact: inp.impact ?? "",
        kind: inp.kind,
        status,
        owner_id: user.id,
        department_code: inp.departmentCode,
        academic_year_label: "2026–27",
        repo_url: inp.repoUrl?.trim() || null,
        demo_url: inp.demoUrl?.trim() || null,
        video_url: inp.videoUrl?.trim() || null,
        cover_url: cover,
        images: normalizedImages,
        techs: inp.techs,
        tags,
        submitted_at: payload.intent === "submit" ? now : null,
        verified_by: payload.intent === "submit" ? "Unverified" : null,
      });
      if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 400 });

      const memberSync = await syncProjectTeamMembers({
        supabase,
        projectId: id,
        projectTitle: inp.title,
        kind: inp.kind,
        intent: payload.intent,
        ownerProfile: profile,
        requestedMembers: inp.teamMembers,
      });
      if (!memberSync.ok) {
        await supabase.from("projects").delete().eq("id", id).eq("owner_id", user.id);
        return NextResponse.json({ ok: false, error: memberSync.error }, { status: 400 });
      }

      await notifyUserAndAdmins({
        supabase,
        userId: user.id,
        type: payload.intent === "submit" ? "project.status_changed" : "project.uploaded",
        userTitle:
          payload.intent === "submit"
            ? `Project uploaded: "${inp.title}"`
            : `Project draft saved: "${inp.title}"`,
        userBody: withNotificationDateMessage(
          payload.intent === "submit"
            ? "Listed under Unverified until an admin marks it In Review or Verified."
            : "Saved to Drafts in Your Projects. Upload anytime when ready.",
          now,
        ),
        adminTitle:
          payload.intent === "submit"
            ? `New unverified project uploaded by ${profile.full_name}`
            : `New project draft created by ${profile.full_name}`,
        adminBody: withNotificationDateMessage(
          `"${inp.title}" (${inp.departmentCode}) — status: ${status}.`,
          now,
        ),
        href: `/projects/${id}`,
      });

      if (payload.intent === "submit") {
        await notifyFollowersProjectUploaded({
          supabase,
          ownerId: user.id,
          ownerName: profile.full_name,
          projectId: id,
          projectTitle: inp.title,
          departmentCode: inp.departmentCode,
          now,
        });
        const matchedDomain = GUILD_DOMAINS.find((d) => d.slug === inp.categorySlug);
        if (matchedDomain) {
          await notifyGuildDomainMembersOnUpload({
            supabase,
            ownerId: user.id,
            ownerName: profile.full_name,
            domainSlug: matchedDomain.slug,
            domainName: matchedDomain.name,
            projectTitle: inp.title,
            href: `/projects/${id}`,
            now,
          });
        }
      }

      return NextResponse.json({ ok: true, id });
    }

    case "submitProject": {
      const now = new Date().toISOString();
      const { data: submittedRow, error } = await supabase
        .from("projects")
        .update({
          status: "unverified",
          submitted_at: now,
          updated_at: now,
          verified_by: "Unverified",
        })
        .eq("id", payload.projectId)
        .eq("owner_id", user.id)
        .select("id, title, department_code, tags")
        .single();
      if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 400 });

      await notifyUserAndAdmins({
        supabase,
        userId: user.id,
        type: "project.status_changed",
        userTitle: `Project uploaded: "${submittedRow.title}"`,
        userBody: withNotificationDateMessage(
          "Listed under Unverified until an admin starts review.",
          now,
        ),
        adminTitle: `Unverified project uploaded: "${submittedRow.title}"`,
        adminBody: withNotificationDateMessage(
          `${profile.full_name} (${submittedRow.department_code}) uploaded "${submittedRow.title}" to Unverified.`,
          now,
        ),
        href: `/projects/${submittedRow.id}`,
      });

      await notifyFollowersProjectUploaded({
        supabase,
        ownerId: user.id,
        ownerName: profile.full_name,
        projectId: submittedRow.id,
        projectTitle: submittedRow.title,
        departmentCode: submittedRow.department_code,
        now,
      });

      const firstTagSlug = Array.isArray(submittedRow.tags)
        ? (submittedRow.tags.find((t: { kind?: string; slug?: string }) => t?.kind === "category")
            ?.slug as string | undefined)
        : undefined;
      const matchedDomain = firstTagSlug
        ? GUILD_DOMAINS.find((d) => d.slug === firstTagSlug)
        : undefined;
      if (matchedDomain) {
        await notifyGuildDomainMembersOnUpload({
          supabase,
          ownerId: user.id,
          ownerName: profile.full_name,
          domainSlug: matchedDomain.slug,
          domainName: matchedDomain.name,
          projectTitle: submittedRow.title,
          href: `/projects/${submittedRow.id}`,
          now,
        });
      }

      return NextResponse.json({ ok: true });
    }

    case "deleteProject": {
      const { data: existingProj, error: lookupErr } = await supabase
        .from("projects")
        .select("id, title, department_code, owner_id, status, cover_url, images")
        .eq("id", payload.projectId)
        .maybeSingle();

      if (lookupErr || !existingProj || existingProj.owner_id !== user.id) {
        return NextResponse.json(
          { ok: false, error: "Project not found or not owned by your account." },
          { status: 404 },
        );
      }

      if (!isProjectEditableStatus(existingProj.status)) {
        return NextResponse.json(
          {
            ok: false,
            error: "Only Draft, Revision Required, and Unverified projects can be deleted.",
          },
          { status: 403 },
        );
      }

      const galleryUrls = Array.isArray(existingProj.images)
        ? existingProj.images
          .map((img: { url?: unknown }) => (typeof img?.url === "string" ? img.url : null))
          .filter((u: string | null): u is string => Boolean(u))
        : [];
      const allMediaUrls = [existingProj.cover_url, ...galleryUrls];

      const { error: deleteErr } = await supabase
        .from("projects")
        .delete()
        .eq("id", payload.projectId)
        .eq("owner_id", user.id);

      if (deleteErr) {
        return NextResponse.json({ ok: false, error: deleteErr.message }, { status: 400 });
      }

      const r2Result = await deleteProjectMediaFromR2(allMediaUrls, user.id);
      if (r2Result.errors.length > 0) {
        console.warn("Partial R2 media cleanup errors during project deletion:", r2Result.errors);
      }

      await notifyUserAndAdmins({
        supabase,
        userId: user.id,
        type: "project.deleted",
        userTitle: `Project deleted: "${existingProj.title}"`,
        userBody: "Your project and its uploaded media have been removed.",
        adminTitle: `Project deleted by ${profile.full_name}`,
        adminBody: `${profile.full_name} (${existingProj.department_code}) deleted "${existingProj.title}" (${existingProj.status}).`,
        href: "/projects",
      });

      return NextResponse.json({
        ok: true,
        deletedR2Keys: r2Result.deletedKeys,
      });
    }

    case "toggleUpvote": {
      const { data: existing } = await supabase
        .from("project_upvotes")
        .select("project_id")
        .eq("project_id", payload.projectId)
        .eq("user_id", user.id)
        .maybeSingle();

      if (existing) {
        await supabase
          .from("project_upvotes")
          .delete()
          .eq("project_id", payload.projectId)
          .eq("user_id", user.id);
      } else {
        await supabase
          .from("project_upvotes")
          .insert({ project_id: payload.projectId, user_id: user.id });
      }
      return NextResponse.json({ ok: true });
    }

    case "toggleSaveProject": {
      const { data: existing } = await supabase
        .from("saved_projects")
        .select("project_id")
        .eq("project_id", payload.projectId)
        .eq("user_id", user.id)
        .maybeSingle();
      if (existing) {
        await supabase
          .from("saved_projects")
          .delete()
          .eq("project_id", payload.projectId)
          .eq("user_id", user.id);
      } else {
        await supabase
          .from("saved_projects")
          .insert({ project_id: payload.projectId, user_id: user.id });
      }
      return NextResponse.json({ ok: true });
    }

    case "addComment": {
      const body = payload.body.trim();
      if (!body) return NextResponse.json({ ok: false, error: "Empty comment." }, { status: 400 });
      const { error } = await supabase.from("project_comments").insert({
        project_id: payload.projectId,
        parent_id: payload.parentId ?? null,
        author_id: user.id,
        author_name: profile.full_name,
        author_roll_number: profile.roll_number,
        author_handle: profile.username,
        author_department_code: profile.department_code,
        body,
      });
      if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
      return NextResponse.json({ ok: true });
    }

    case "toggleCommentLike": {
      const { data: existing } = await supabase
        .from("comment_likes")
        .select("comment_id")
        .eq("comment_id", payload.commentId)
        .eq("user_id", user.id)
        .maybeSingle();
      if (existing) {
        await supabase
          .from("comment_likes")
          .delete()
          .eq("comment_id", payload.commentId)
          .eq("user_id", user.id);
      } else {
        await supabase
          .from("comment_likes")
          .insert({ comment_id: payload.commentId, user_id: user.id });
      }
      return NextResponse.json({ ok: true });
    }

    case "deleteComment": {
      await supabase
        .from("project_comments")
        .delete()
        .eq("id", payload.commentId)
        .eq("author_id", user.id);
      return NextResponse.json({ ok: true });
    }

    case "toggleFollowPeer": {
      const dbClient = createAdminSupabaseClient() ?? supabase;
      const { data: existing, error: lookupFollowErr } = await dbClient
        .from("peer_follows")
        .select("follower_id")
        .eq("follower_id", user.id)
        .eq("following_id", payload.targetUserId)
        .maybeSingle();
      if (lookupFollowErr) {
        return NextResponse.json({ ok: false, error: lookupFollowErr.message }, { status: 400 });
      }
      if (existing) {
        const { error: unfollowErr } = await dbClient
          .from("peer_follows")
          .delete()
          .eq("follower_id", user.id)
          .eq("following_id", payload.targetUserId);
        if (unfollowErr) {
          return NextResponse.json({ ok: false, error: unfollowErr.message }, { status: 400 });
        }
      } else {
        const { error: followErr } = await dbClient
          .from("peer_follows")
          .insert({ follower_id: user.id, following_id: payload.targetUserId });
        if (followErr) {
          return NextResponse.json({ ok: false, error: followErr.message }, { status: 400 });
        }
        const now = new Date().toISOString();
        await dbClient.from("notifications").insert({
          user_id: payload.targetUserId,
          type: "network.new_follower",
          title: `${profile.full_name} started following you`,
          body: withNotificationDateMessage("Connect back in Campus Networking.", now),
          href: "/network",
        });
      }
      return NextResponse.json({ ok: true });
    }

    case "createTeam": {
      const teamId = crypto.randomUUID();
      const slug = `${slugify(payload.name) || "team"}-${teamId.slice(0, 6)}`;
      const { error } = await supabase.from("teams").insert({
        id: teamId,
        name: payload.name.trim(),
        slug,
        description: payload.description.trim(),
        department_code: payload.departmentCode || null,
        created_by: user.id,
      });
      if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 400 });

      await supabase.from("team_members").insert({
        team_id: teamId,
        user_id: user.id,
        name: profile.full_name,
        roll_number: profile.roll_number ?? "",
        role: "lead",
        role_label: "Team Lead",
      });
      return NextResponse.json({ ok: true });
    }

    case "sendTeamInvite": {
      const targetEmail = payload.email.trim().toLowerCase();
      const escapedEmail = targetEmail.replace(/[\\%_]/g, "\\$&");
      const lookupClient = createAdminSupabaseClient() ?? supabase;

      const [{ data: team }, { data: proj }, { data: targetProfile }, { data: existingPending }] =
        await Promise.all([
          supabase.from("teams").select("name").eq("id", payload.teamId).maybeSingle(),
          payload.projectId
            ? supabase.from("projects").select("title").eq("id", payload.projectId).maybeSingle()
            : Promise.resolve({ data: null }),
          lookupClient
            .from("profiles")
            .select("id, full_name, email")
            .ilike("email", escapedEmail)
            .maybeSingle(),
          lookupClient
            .from("team_invites")
            .select("id, status")
            .eq("team_id", payload.teamId)
            .ilike("email", escapedEmail)
            .eq("status", "pending")
            .limit(1)
            .maybeSingle(),
        ]);

      if (existingPending) {
        return NextResponse.json(
          {
            ok: false,
            error: "Cannot send invitation as invitation is already sent for this team.",
          },
          { status: 400 },
        );
      }

      if (targetProfile?.id) {
        const { data: existingMember } = await lookupClient
          .from("team_members")
          .select("id")
          .eq("team_id", payload.teamId)
          .eq("user_id", targetProfile.id)
          .maybeSingle();

        if (existingMember) {
          return NextResponse.json(
            {
              ok: false,
              error: "Cannot send invitation: this user is already a member of this team.",
            },
            { status: 400 },
          );
        }
      }

      const teamName = team?.name ?? "Student Team";
      const roleLabel = payload.roleLabel?.trim() || "Collaborator";
      const inviteeDisplay = targetProfile?.full_name ?? (payload.inviteeName?.trim() || targetEmail);
      const { error } = await supabase.from("team_invites").insert({
        team_id: payload.teamId,
        team_name: teamName,
        project_id: payload.projectId ?? null,
        project_title: proj?.title ?? null,
        email: targetProfile?.email ?? payload.email.trim(),
        invitee_name: targetProfile?.full_name ?? (payload.inviteeName?.trim() || null),
        role_label: roleLabel,
        invited_by: user.id,
        invited_by_name: profile.full_name,
      });
      if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 400 });

      const now = new Date().toISOString();
      const notifyClient = createAdminSupabaseClient() ?? supabase;
      const inviteNotifications: {
        user_id: string;
        type: string;
        title: string;
        body: string;
        href: string;
      }[] = [
        {
          user_id: user.id,
          type: "team.invite_sent_confirmation",
          title: `Invitation sent to ${inviteeDisplay} for ${teamName}`,
          body: withNotificationDateMessage(`Role: ${roleLabel}`, now),
          href: "/teams",
        },
      ];
      if (targetProfile?.id && targetProfile.id !== user.id) {
        inviteNotifications.push({
          user_id: targetProfile.id,
          type: "team.invite_sent",
          title: `${profile.full_name} invited you to collaborate on ${teamName}`,
          body: withNotificationDateMessage(
            `Role: ${roleLabel}${proj?.title ? ` · Project: ${proj.title}` : ""}`,
            now,
          ),
          href: "/teams",
        });
      }
      await notifyClient.from("notifications").insert(inviteNotifications);

      return NextResponse.json({ ok: true });
    }

    case "respondInvite": {
      const status = payload.decision === "accept" ? "accepted" : "declined";
      const { data: inv } = await supabase
        .from("team_invites")
        .update({ status })
        .eq("id", payload.inviteId)
        .select("*")
        .maybeSingle();

      if (payload.decision === "accept" && inv) {
        await supabase.from("team_members").upsert(
          {
            team_id: inv.team_id,
            user_id: user.id,
            name: profile.full_name,
            roll_number: profile.roll_number ?? "",
            role: "member",
            role_label: inv.role_label ?? "Contributor",
          },
          { onConflict: "team_id,user_id" },
        );
      }

      if (inv?.invited_by && inv.invited_by !== user.id) {
        const now = new Date().toISOString();
        const notifyClient = createAdminSupabaseClient() ?? supabase;
        await notifyClient.from("notifications").insert({
          user_id: inv.invited_by,
          type: payload.decision === "accept" ? "team.invite_accepted" : "team.invite_declined",
          title:
            payload.decision === "accept"
              ? `${profile.full_name} accepted your invitation to ${inv.team_name}`
              : `${profile.full_name} declined your invitation to ${inv.team_name}`,
          body: withNotificationDateMessage(
            payload.decision === "accept"
              ? `Joined as ${inv.role_label ?? "Collaborator"}`
              : `Invitation for ${inv.team_name}`,
            now,
          ),
          href: "/teams",
        });
      }
      return NextResponse.json({ ok: true });
    }

    case "revokeInvite": {
      await supabase
        .from("team_invites")
        .delete()
        .eq("id", payload.inviteId)
        .eq("invited_by", user.id);
      return NextResponse.json({ ok: true });
    }

    case "removeTeamMember": {
      const dbClient = createAdminSupabaseClient() ?? supabase;
      const [{ data: team }, { data: callerMember }, { data: targetMember }] = await Promise.all([
        dbClient
          .from("teams")
          .select("id, name, created_by")
          .eq("id", payload.teamId)
          .maybeSingle(),
        dbClient
          .from("team_members")
          .select("role")
          .eq("team_id", payload.teamId)
          .eq("user_id", user.id)
          .maybeSingle(),
        dbClient
          .from("team_members")
          .select("user_id, name, role")
          .eq("team_id", payload.teamId)
          .eq("user_id", payload.memberId)
          .maybeSingle(),
      ]);

      if (!team) {
        return NextResponse.json({ ok: false, error: "Team not found." }, { status: 404 });
      }
      const isLead = team.created_by === user.id || callerMember?.role === "lead";
      if (!isLead) {
        return NextResponse.json(
          { ok: false, error: "Only the team lead can remove members." },
          { status: 403 },
        );
      }
      if (!targetMember) {
        return NextResponse.json({ ok: false, error: "Member not found in this team." }, { status: 404 });
      }
      if (targetMember.user_id === team.created_by || targetMember.role === "lead") {
        return NextResponse.json(
          { ok: false, error: "Team Lead cannot be removed from their own team." },
          { status: 400 },
        );
      }

      const { error: delErr } = await dbClient
        .from("team_members")
        .delete()
        .eq("team_id", payload.teamId)
        .eq("user_id", payload.memberId);

      if (delErr) {
        return NextResponse.json({ ok: false, error: delErr.message }, { status: 400 });
      }

      const { data: removedProfile } = await dbClient
        .from("profiles")
        .select("email, full_name")
        .eq("id", payload.memberId)
        .maybeSingle();

      let updatedAnyInviteRecord = false;

      if (removedProfile?.email) {
        const escapedRemovedEmail = removedProfile.email.trim().toLowerCase().replace(/[\\%_]/g, "\\$&");
        const { data: updatedTeamInvs, error: teamInvUpdErr } = await dbClient
          .from("team_invites")
          .update({ status: "removed" })
          .eq("team_id", payload.teamId)
          .ilike("email", escapedRemovedEmail)
          .select("id");

        if (!teamInvUpdErr && updatedTeamInvs && updatedTeamInvs.length > 0) {
          updatedAnyInviteRecord = true;
        } else if (teamInvUpdErr) {
          // Graceful fallback if 20261221000007_invite_removed_status.sql hasn't run yet
          const { data: fallbackInvs } = await dbClient
            .from("team_invites")
            .update({ status: "expired" })
            .eq("team_id", payload.teamId)
            .ilike("email", escapedRemovedEmail)
            .select("id");
          if (fallbackInvs && fallbackInvs.length > 0) {
            updatedAnyInviteRecord = true;
          }
        }
      }

      // Also mark any matching Guild collaboration invite as 'removed' so it shows cleanly in Sent/Received Invitations
      const escapedTeamName = team.name.trim().replace(/[\\%_]/g, "\\$&");
      const { data: teamGuildPosts } = await dbClient
        .from("guild_posts")
        .select("id")
        .or(`team_id.eq.${payload.teamId},team_name.ilike.${escapedTeamName}`);

      const guildPostIds = (teamGuildPosts ?? []).map((gp) => gp.id as string).filter(Boolean);
      if (guildPostIds.length > 0) {
        const { data: updatedGuildInvs, error: guildUpdErr } = await dbClient
          .from("guild_collab_invites")
          .update({ status: "removed" })
          .in("guild_post_id", guildPostIds)
          .eq("applicant_id", payload.memberId)
          .select("id");

        if (!guildUpdErr && updatedGuildInvs && updatedGuildInvs.length > 0) {
          updatedAnyInviteRecord = true;
        } else if (guildUpdErr) {
          const { data: fallbackGuildInvs } = await dbClient
            .from("guild_collab_invites")
            .update({ status: "expired" })
            .in("guild_post_id", guildPostIds)
            .eq("applicant_id", payload.memberId)
            .select("id");
          if (fallbackGuildInvs && fallbackGuildInvs.length > 0) {
            updatedAnyInviteRecord = true;
          }
        }
      }

      // Ensure removal always appears in Sent or Received Team Invitations even if original invite row was missing
      if (!updatedAnyInviteRecord && removedProfile?.email) {
        const { error: insertRemovedErr } = await dbClient.from("team_invites").insert({
          team_id: payload.teamId,
          team_name: team.name,
          email: removedProfile.email,
          invitee_name: removedProfile.full_name ?? targetMember.name,
          role_label: "Removed Member",
          invited_by: user.id,
          invited_by_name: profile.full_name,
          status: "removed",
        });
        if (insertRemovedErr) {
          await dbClient.from("team_invites").insert({
            team_id: payload.teamId,
            team_name: team.name,
            email: removedProfile.email,
            invitee_name: removedProfile.full_name ?? targetMember.name,
            role_label: "Removed Member",
            invited_by: user.id,
            invited_by_name: profile.full_name,
            status: "expired",
          });
        }
      }

      const now = new Date().toISOString();
      await dbClient.from("notifications").insert({
        user_id: payload.memberId,
        type: "team.member_removed",
        title: `Removed from team "${team.name}"`,
        body: withNotificationDateMessage(
          `${profile.full_name} removed you from ${team.name}.`,
          now,
        ),
        href: "/teams",
      });

      return NextResponse.json({ ok: true });
    }

    case "updateTeamMemberRole": {
      const nextRoleLabel = payload.roleLabel.trim();
      if (nextRoleLabel.length < 2) {
        return NextResponse.json(
          { ok: false, error: "Enter a valid role title (at least 2 characters)." },
          { status: 400 },
        );
      }

      const dbClient = createAdminSupabaseClient() ?? supabase;
      const [{ data: team }, { data: callerMember }] = await Promise.all([
        dbClient
          .from("teams")
          .select("id, name, created_by")
          .eq("id", payload.teamId)
          .maybeSingle(),
        dbClient
          .from("team_members")
          .select("role")
          .eq("team_id", payload.teamId)
          .eq("user_id", user.id)
          .maybeSingle(),
      ]);

      if (!team) {
        return NextResponse.json({ ok: false, error: "Team not found." }, { status: 404 });
      }
      const isLead = team.created_by === user.id || callerMember?.role === "lead";
      if (!isLead) {
        return NextResponse.json(
          { ok: false, error: "Only the team lead can edit member roles." },
          { status: 403 },
        );
      }

      const { error: updErr } = await dbClient
        .from("team_members")
        .update({ role_label: nextRoleLabel })
        .eq("team_id", payload.teamId)
        .eq("user_id", payload.memberId);

      if (updErr) {
        return NextResponse.json({ ok: false, error: updErr.message }, { status: 400 });
      }

      if (payload.memberId !== user.id) {
        const now = new Date().toISOString();
        await dbClient.from("notifications").insert({
          user_id: payload.memberId,
          type: "team.role_updated",
          title: `Role updated in ${team.name}`,
          body: withNotificationDateMessage(
            `${profile.full_name} updated your role to "${nextRoleLabel}".`,
            now,
          ),
          href: "/teams",
        });
      }

      return NextResponse.json({ ok: true });
    }

    case "createGuildPost": {
      const domain = GUILD_DOMAINS.find((d) => d.slug === payload.domainSlug);
      if (!domain) {
        return NextResponse.json({ ok: false, error: "Select a valid Guild domain." }, { status: 400 });
      }
      const teamName = payload.teamName.trim();
      if (teamName.length < 2) {
        return NextResponse.json({ ok: false, error: "Team name is mandatory." }, { status: 400 });
      }
      const contactPhone = (profile.phone ?? payload.contactPhone ?? "").trim();
      const phoneErr = validatePhoneNumber(contactPhone);
      if (phoneErr) {
        return NextResponse.json(
          { ok: false, error: "A valid contact number on your profile is required. Please add it in Edit Profile first." },
          { status: 400 },
        );
      }
      const projectTitle = payload.projectTitle.trim();
      if (projectTitle.length < 2) {
        return NextResponse.json({ ok: false, error: "Project title is required." }, { status: 400 });
      }
      const problemStatement = (payload.problemStatement ?? "").trim();
      if (problemStatement.length < 15) {
        return NextResponse.json(
          { ok: false, error: "Please enter the problem statement (min 15 chars)." },
          { status: 400 },
        );
      }
      const abstractText = payload.abstract.trim();
      if (abstractText.length < 15) {
        return NextResponse.json(
          { ok: false, error: "Please describe your project abstract (min 15 chars)." },
          { status: 400 },
        );
      }
      const subject = payload.subject?.trim() || `${domain.name} Collaboration — ${projectTitle}`;

      const invitedMembers = Array.isArray(payload.invitedMembers)
        ? payload.invitedMembers
            .filter(
              (m) =>
                m &&
                typeof m.email === "string" &&
                m.email.trim().length > 0 &&
                m.id !== user.id,
            )
            .slice(0, 4)
            .map((m) => ({
              id: m.id,
              name: m.name?.trim() || m.email,
              email: m.email.trim().toLowerCase(),
              rollNumber: m.rollNumber?.trim() || "",
            }))
        : [];

      // Team is NOT created yet on upload; it is created & shown on Teams only when Admin verifies this project.
      const insertPayload: Record<string, unknown> = {
        domain_slug: domain.slug,
        domain_name: domain.name,
        author_id: user.id,
        department_code: payload.departmentCode || profile.department_code || "CSE",
        team_id: null,
        team_name: teamName,
        contact_phone: contactPhone,
        project_id: payload.projectId ?? null,
        project_title: projectTitle,
        problem_statement: problemStatement,
        subject,
        abstract: abstractText,
        invited_members: invitedMembers,
        repo_url: payload.repoUrl?.trim() || null,
        status: "pending_verification",
      };

      let { data: guildPost, error: guildErr } = await supabase
        .from("guild_posts")
        .insert(insertPayload)
        .select("id")
        .single();

      if (
        guildErr &&
        (guildErr.message.toLowerCase().includes("problem_statement") ||
          guildErr.message.toLowerCase().includes("invited_members"))
      ) {
        const fallbackPayload = { ...insertPayload };
        if (guildErr.message.toLowerCase().includes("problem_statement")) {
          delete fallbackPayload.problem_statement;
        }
        if (guildErr.message.toLowerCase().includes("invited_members")) {
          delete fallbackPayload.invited_members;
        }
        ({ data: guildPost, error: guildErr } = await supabase
          .from("guild_posts")
          .insert(fallbackPayload)
          .select("id")
          .single());
      }

      if (guildErr || !guildPost) {
        return NextResponse.json(
          {
            ok: false,
            error:
              guildErr?.message ??
              "Failed to submit Guild project. Make sure the Guilds SQL migration has been run in Supabase.",
          },
          { status: 400 },
        );
      }

      const now = new Date().toISOString();
      await notifyUserAndAdmins({
        supabase,
        userId: user.id,
        type: "guild.submitted",
        userTitle: `Guild project submitted: "${projectTitle}"`,
        userBody: withNotificationDateMessage(
          `Submitted to ${domain.name} (Team: ${teamName}) for Admin Verification.`,
          now,
        ),
        adminTitle: `New Guild verification request in ${domain.name}`,
        adminBody: withNotificationDateMessage(
          `${profile.full_name} (${teamName}) submitted "${projectTitle}": ${subject}`,
          now,
        ),
        href: `/guilds/${domain.slug}`,
      });

      // Notify users following this uploader (peer_follows) AND users joined to this Guild domain
      await Promise.all([
        notifyFollowersProjectUploaded({
          supabase,
          ownerId: user.id,
          ownerName: profile.full_name,
          projectId: guildPost.id,
          projectTitle,
          departmentCode: domain.name,
          now,
        }),
        notifyGuildDomainMembersOnUpload({
          supabase,
          ownerId: user.id,
          ownerName: profile.full_name,
          domainSlug: domain.slug,
          domainName: domain.name,
          projectTitle,
          href: `/guilds/${domain.slug}`,
          now,
        }),
      ]);

      return NextResponse.json({ ok: true, id: guildPost.id });
    }

    case "toggleGuildMembership": {
      const domain = GUILD_DOMAINS.find((d) => d.slug === payload.domainSlug);
      if (!domain) {
        return NextResponse.json({ ok: false, error: "Invalid Guild domain." }, { status: 400 });
      }

      const dbClient = createAdminSupabaseClient() ?? supabase;
      const { data: existing, error: checkErr } = await dbClient
        .from("guild_memberships")
        .select("user_id")
        .eq("user_id", user.id)
        .eq("domain_slug", domain.slug)
        .maybeSingle();

      if (checkErr) {
        return NextResponse.json(
          {
            ok: false,
            error:
              "Guild memberships table is missing. Run supabase/migrations/20261221000005_guild_memberships.sql in Supabase SQL Editor.",
          },
          { status: 400 },
        );
      }

      const now = new Date().toISOString();
      if (existing) {
        const { error: delErr } = await dbClient
          .from("guild_memberships")
          .delete()
          .eq("user_id", user.id)
          .eq("domain_slug", domain.slug);
        if (delErr) {
          return NextResponse.json({ ok: false, error: delErr.message }, { status: 400 });
        }
        return NextResponse.json({ ok: true, joined: false });
      }

      const { error: insErr } = await dbClient.from("guild_memberships").insert({
        user_id: user.id,
        domain_slug: domain.slug,
      });
      if (insErr) {
        return NextResponse.json({ ok: false, error: insErr.message }, { status: 400 });
      }

      await dbClient.from("notifications").insert({
        user_id: user.id,
        type: "guild.joined",
        title: `Joined ${domain.name} Guild`,
        body: withNotificationDateMessage(
          `You will be notified when builders upload new projects in ${domain.name}.`,
          now,
        ),
        href: `/guilds/${domain.slug}`,
      });

      return NextResponse.json({ ok: true, joined: true });
    }

    case "sendGuildCollabInvite": {
      const dbClient = createAdminSupabaseClient() ?? supabase;
      const { data: post } = await dbClient
        .from("guild_posts")
        .select("*")
        .eq("id", payload.guildPostId)
        .maybeSingle();

      if (!post || post.status !== "verified") {
        return NextResponse.json(
          { ok: false, error: "This verified Guild project is unavailable." },
          { status: 404 },
        );
      }
      if (post.author_id === user.id) {
        return NextResponse.json(
          { ok: false, error: "You cannot send a collaboration invite to your own submission." },
          { status: 400 },
        );
      }

      const [{ data: ownerProfile }, { data: tplRow }, { data: existingInvite }] =
        await Promise.all([
          dbClient
            .from("profiles")
            .select("full_name, email, roll_number")
            .eq("id", post.author_id)
            .maybeSingle(),
          dbClient
            .from("guild_email_templates")
            .select("subject_template, body_template")
            .eq("key", "guild_collab_invite")
            .maybeSingle(),
          dbClient
            .from("guild_collab_invites")
            .select("id, email_subject, email_body, created_at, updated_at, status")
            .eq("guild_post_id", payload.guildPostId)
            .eq("applicant_id", user.id)
            .maybeSingle(),
        ]);

      const TWO_DAYS_MS = 2 * 24 * 60 * 60 * 1000;
      let isResendAfterCooldown = false;

      if (existingInvite) {
        const lastSentIso =
          (existingInvite.updated_at as string | null) ??
          (existingInvite.created_at as string | null);
        const lastSentMs = lastSentIso ? new Date(lastSentIso).getTime() : 0;
        const elapsedMs = Number.isFinite(lastSentMs) ? Date.now() - lastSentMs : TWO_DAYS_MS;

        if (elapsedMs < TWO_DAYS_MS) {
          const remainingMs = TWO_DAYS_MS - elapsedMs;
          const totalMinutes = Math.ceil(remainingMs / 60_000);
          const days = Math.floor(totalMinutes / (24 * 60));
          const hours = Math.floor((totalMinutes % (24 * 60)) / 60);
          const mins = totalMinutes % 60;
          const remainingLabel =
            days > 0 ? `${days}d ${hours}h` : hours > 0 ? `${hours}h ${mins}m` : `${mins}m`;
          return NextResponse.json(
            {
              ok: false,
              error: `Invite is locked for 2 days after sending. You can resend in ${remainingLabel}.`,
            },
            { status: 429 },
          );
        }
        isResendAfterCooldown = true;
      }

      const ownerName = (ownerProfile?.full_name as string | null) ?? "Project Lead";
      const ownerEmail = (ownerProfile?.email as string | null) ?? "";
      const template = tplRow
        ? {
            subjectTemplate: tplRow.subject_template as string,
            bodyTemplate: tplRow.body_template as string,
          }
        : DEFAULT_GUILD_INVITE_TEMPLATE;

      const vars: Record<string, string> = {
        "{{owner_name}}": ownerName,
        "{{applicant_name}}": profile.full_name,
        "{{applicant_roll_number}}": profile.roll_number || "N/A",
        "{{applicant_department}}": profile.department_code || "SVCE",
        "{{applicant_email}}": profile.email || user.email || "",
        "{{applicant_phone}}": profile.phone || "Not provided",
        "{{project_title}}": post.project_title as string,
        "{{team_name}}": post.team_name as string,
        "{{domain_name}}": post.domain_name as string,
      };

      const renderTemplate = (raw: string) =>
        Object.entries(vars).reduce((acc, [token, val]) => acc.split(token).join(val), raw);

      const emailSubject = renderTemplate(template.subjectTemplate);
      const emailBody = renderTemplate(template.bodyTemplate);
      const now = new Date().toISOString();

      if (isResendAfterCooldown && existingInvite) {
        const { error: resendErr } = await dbClient
          .from("guild_collab_invites")
          .update({
            applicant_name: profile.full_name,
            applicant_roll_number: profile.roll_number ?? "",
            applicant_email: profile.email || user.email || "",
            email_subject: emailSubject,
            email_body: emailBody,
            status: "pending",
            created_at: now,
            updated_at: now,
          })
          .eq("id", existingInvite.id);

        if (resendErr) {
          return NextResponse.json({ ok: false, error: resendErr.message }, { status: 400 });
        }
      } else {
        const { error: invErr } = await supabase.from("guild_collab_invites").insert({
          guild_post_id: payload.guildPostId,
          applicant_id: user.id,
          applicant_name: profile.full_name,
          applicant_roll_number: profile.roll_number ?? "",
          applicant_email: profile.email || user.email || "",
          email_subject: emailSubject,
          email_body: emailBody,
        });

        if (invErr) {
          return NextResponse.json({ ok: false, error: invErr.message }, { status: 400 });
        }
      }

      await dbClient.from("notifications").insert([
        {
          user_id: post.author_id,
          type: "guild.collab_invite",
          title: `${profile.full_name} (${profile.roll_number || "Student"}) is interested in "${post.project_title}"`,
          body: withNotificationDateMessage(
            `Domain: ${post.domain_name} · Team: ${post.team_name} · Contact: ${profile.email || user.email || ""}`,
            now,
          ),
          href: `/guilds/${post.domain_slug}`,
        },
        {
          user_id: user.id,
          type: "guild.collab_invite_sent",
          title: `Collaboration interest ${isResendAfterCooldown ? "resent" : "sent"} for "${post.project_title}"`,
          body: withNotificationDateMessage(`Sent to ${ownerName} (${post.team_name})`, now),
          href: `/guilds/${post.domain_slug}`,
        },
      ]);

      // Deliver real outbound email when Resend or Webhook is configured
      let emailDelivered = false;
      const resendApiKey = process.env.RESEND_API_KEY?.trim();
      const resendFrom = process.env.RESEND_FROM_EMAIL?.trim() || "Build-X <onboarding@resend.dev>";
      const webhookUrl = process.env.GUILD_EMAIL_WEBHOOK_URL?.trim();

      if (resendApiKey && ownerEmail) {
        try {
          const emailRes = await fetch("https://api.resend.com/emails", {
            method: "POST",
            headers: {
              Authorization: `Bearer ${resendApiKey}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              from: resendFrom,
              to: [ownerEmail],
              reply_to: profile.email || user.email || undefined,
              subject: emailSubject,
              text: emailBody,
            }),
          });
          emailDelivered = emailRes.ok;
        } catch {
          emailDelivered = false;
        }
      } else if (webhookUrl && ownerEmail) {
        try {
          const hookRes = await fetch(webhookUrl, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              to: ownerEmail,
              toName: ownerName,
              replyTo: profile.email || user.email || "",
              subject: emailSubject,
              text: emailBody,
            }),
          });
          emailDelivered = hookRes.ok;
        } catch {
          emailDelivered = false;
        }
      }

      const gmailUrl = ownerEmail
        ? `https://mail.google.com/mail/u/0/?fs=1&to=${encodeURIComponent(ownerEmail)}&su=${encodeURIComponent(emailSubject)}&body=${encodeURIComponent(emailBody)}&tf=cm`
        : null;
      const mailtoUrl = ownerEmail
        ? `mailto:${encodeURIComponent(ownerEmail)}?subject=${encodeURIComponent(emailSubject)}&body=${encodeURIComponent(emailBody)}`
        : null;

      return NextResponse.json({
        ok: true,
        alreadySent: isResendAfterCooldown,
        ownerName,
        ownerEmail,
        subject: emailSubject,
        body: emailBody,
        gmailUrl,
        mailtoUrl,
        emailDelivered,
      });
    }

    case "respondGuildInvite": {
      const dbClient = createAdminSupabaseClient() ?? supabase;
      const { data: guildInv } = await dbClient
        .from("guild_collab_invites")
        .select("*")
        .eq("id", payload.inviteId)
        .maybeSingle();

      if (!guildInv) {
        return NextResponse.json({ ok: false, error: "Invitation not found." }, { status: 404 });
      }

      const { data: post } = await dbClient
        .from("guild_posts")
        .select("*")
        .eq("id", guildInv.guild_post_id)
        .maybeSingle();

      if (!post || post.author_id !== user.id) {
        return NextResponse.json(
          { ok: false, error: "Only the project lead can respond to this request." },
          { status: 403 },
        );
      }

      const nextStatus = payload.decision === "accept" ? "accepted" : "declined";
      const { error: updErr } = await dbClient
        .from("guild_collab_invites")
        .update({ status: nextStatus })
        .eq("id", payload.inviteId);

      if (updErr) {
        return NextResponse.json({ ok: false, error: updErr.message }, { status: 400 });
      }

      if (payload.decision === "accept") {
        let resolvedTeamId = post.team_id as string | null;
        if (!resolvedTeamId) {
          const teamName = (post.team_name as string).trim();
          const newTeamId = crypto.randomUUID();
          const slug = `${slugify(teamName) || "team"}-${newTeamId.slice(0, 6)}`;
          const { error: tErr } = await dbClient.from("teams").insert({
            id: newTeamId,
            name: teamName,
            slug,
            description: `${post.domain_name} Guild · ${post.project_title}`,
            department_code: post.department_code || profile.department_code || null,
            created_by: user.id,
          });
          if (!tErr) {
            resolvedTeamId = newTeamId;
            await dbClient
              .from("guild_posts")
              .update({ team_id: resolvedTeamId })
              .eq("id", post.id);
          }
        }

        if (resolvedTeamId) {
          await dbClient.from("team_members").upsert(
            [
              {
                team_id: resolvedTeamId,
                user_id: user.id,
                name: profile.full_name,
                roll_number: profile.roll_number ?? "",
                role: "lead",
                role_label: "Team Lead",
              },
              {
                team_id: resolvedTeamId,
                user_id: guildInv.applicant_id,
                name: guildInv.applicant_name,
                roll_number: guildInv.applicant_roll_number ?? "",
                role: "member",
                role_label: "Guild Collaborator",
              },
            ],
            { onConflict: "team_id,user_id" },
          );
        }
      }

      const now = new Date().toISOString();
      await dbClient.from("notifications").insert({
        user_id: guildInv.applicant_id,
        type: payload.decision === "accept" ? "team.invite_accepted" : "team.invite_declined",
        title:
          payload.decision === "accept"
            ? `${profile.full_name} accepted your request to join "${post.team_name}"`
            : `${profile.full_name} declined your request for "${post.team_name}"`,
        body: withNotificationDateMessage(
          `Project: ${post.project_title} · Domain: ${post.domain_name}`,
          now,
        ),
        href: "/teams",
      });

      return NextResponse.json({ ok: true });
    }

    case "revokeGuildInvite": {
      const dbClient = createAdminSupabaseClient() ?? supabase;
      const { error: delErr } = await dbClient
        .from("guild_collab_invites")
        .delete()
        .eq("id", payload.inviteId)
        .eq("applicant_id", user.id);
      if (delErr) {
        return NextResponse.json({ ok: false, error: delErr.message }, { status: 400 });
      }
      return NextResponse.json({ ok: true });
    }

    case "createGuidanceRequest": {
      let projectTitle: string | null = null;
      if (payload.projectId) {
        const { data: proj } = await supabase
          .from("projects")
          .select("title")
          .eq("id", payload.projectId)
          .maybeSingle();
        projectTitle = proj?.title ?? null;
      }

      const { data: created, error } = await supabase
        .from("guidance_requests")
        .insert({
          student_id: user.id,
          subject: payload.subject.trim(),
          department_code: payload.departmentCode,
          project_id: payload.projectId ?? null,
          project_title: projectTitle,
          abstract: payload.abstract.trim(),
          contact_phone: payload.contactPhone?.trim() || null,
          repo_url: payload.repoUrl?.trim() || null,
          status: "open",
        })
        .select("*")
        .single();

      if (error || !created) {
        return NextResponse.json(
          { ok: false, error: error?.message ?? "Failed to submit guidance request." },
          { status: 400 },
        );
      }

      await supabase.from("guidance_messages").insert({
        guidance_id: created.id,
        author_id: user.id,
        author_name: profile.full_name,
        author_role: "Student",
        body: payload.abstract.trim(),
      });

      const now = new Date().toISOString();
      await supabase.from("notifications").insert({
        user_id: user.id,
        type: "guidance.created",
        title: `Guidance ticket #${created.number} submitted`,
        body: withNotificationDateMessage(created.subject, now),
        href: "/projects/new?mode=guidance",
      });

      return NextResponse.json({ ok: true, id: created.id, number: created.number });
    }

    case "registerEvent": {
      const code = `BX-EVT-2026-${Math.floor(100 + Math.random() * 900)}`;
      const { error } = await supabase.from("event_registrations").upsert(
        {
          event_id: payload.eventId,
          user_id: user.id,
          status: "registered",
          ticket_code: code,
        },
        { onConflict: "event_id,user_id" },
      );
      if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
      return NextResponse.json({ ok: true, ticketCode: code });
    }

    case "cancelEventRegistration": {
      const { error } = await supabase
        .from("event_registrations")
        .delete()
        .eq("event_id", payload.eventId)
        .eq("user_id", user.id);
      if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
      return NextResponse.json({ ok: true });
    }

    case "registerOrganizationEvent": {
      const { data: event, error: eventError } = await supabase
        .from("organization_events")
        .select("id, status")
        .eq("id", payload.eventId)
        .maybeSingle();
      if (eventError) {
        return NextResponse.json({ ok: false, error: eventError.message }, { status: 400 });
      }
      if (!event || event.status !== "upcoming") {
        return NextResponse.json(
          { ok: false, error: "This organization event is not open for registration." },
          { status: 404 },
        );
      }

      const { data: existingRegistration, error: registrationLookupError } = await supabase
        .from("organization_event_registrations")
        .select("ticket_code")
        .eq("event_id", payload.eventId)
        .eq("user_id", user.id)
        .maybeSingle();
      if (registrationLookupError) {
        return NextResponse.json(
          { ok: false, error: registrationLookupError.message },
          { status: 400 },
        );
      }
      if (existingRegistration) {
        return NextResponse.json({
          ok: true,
          ticketCode: existingRegistration.ticket_code,
        });
      }

      const ticketCode = `BX-ORG-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
      const { error } = await supabase.from("organization_event_registrations").upsert(
        {
          event_id: payload.eventId,
          user_id: user.id,
          ticket_code: ticketCode,
        },
        { onConflict: "event_id,user_id" },
      );
      if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
      return NextResponse.json({ ok: true, ticketCode });
    }

    case "cancelOrganizationEventRegistration": {
      const { error } = await supabase
        .from("organization_event_registrations")
        .delete()
        .eq("event_id", payload.eventId)
        .eq("user_id", user.id);
      if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
      return NextResponse.json({ ok: true });
    }

    case "markNotificationRead": {
      await supabase
        .from("notifications")
        .update({ read_at: new Date().toISOString() })
        .eq("id", payload.id)
        .eq("user_id", user.id);
      return NextResponse.json({ ok: true });
    }

    case "markAllNotificationsRead": {
      await supabase
        .from("notifications")
        .update({ read_at: new Date().toISOString() })
        .eq("user_id", user.id)
        .is("read_at", null);
      return NextResponse.json({ ok: true });
    }

    case "updateNotificationPref": {
      const base = DEFAULT_NOTIFICATION_PREFS.find((p) => p.eventType === payload.eventType);
      const { data: existing } = await supabase
        .from("notification_preferences")
        .select("*")
        .eq("user_id", user.id)
        .eq("event_type", payload.eventType)
        .maybeSingle();

      await supabase.from("notification_preferences").upsert(
        {
          user_id: user.id,
          event_type: payload.eventType,
          label: existing?.label ?? base?.label ?? payload.eventType,
          description: existing?.description ?? base?.description ?? "",
          in_app: payload.patch.inApp ?? existing?.in_app ?? base?.inApp ?? true,
          email: payload.patch.email ?? existing?.email ?? base?.email ?? true,
          digest: payload.patch.digest ?? existing?.digest ?? base?.digest ?? false,
        },
        { onConflict: "user_id,event_type" },
      );
      return NextResponse.json({ ok: true });
    }

    case "createSupportMessage": {
      const { data, error } = await supabase
        .from("contact_messages")
        .insert({
          user_id: user.id,
          name: payload.name.trim(),
          email: payload.email.trim(),
          role: payload.role,
          message: payload.message.trim(),
        })
        .select("*")
        .single();
      if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
      return NextResponse.json({ ok: true, id: data.id, number: data.number });
    }
  }
}
