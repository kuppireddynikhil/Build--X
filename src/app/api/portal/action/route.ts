import { NextResponse } from "next/server";
import { DEFAULT_NOTIFICATION_PREFS } from "@/lib/portal-constants";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { deleteProjectMediaFromR2 } from "@/lib/storage/r2";
import { notifyUserAndAdmins } from "@/lib/supabase/notifications";
import { normalizeEducationEntries, validateEducationEntries } from "@/lib/profile-details";
import type { EducationEntry } from "@/lib/types";
import { createAdminSupabaseClient, createServerSupabaseClient } from "@/lib/supabase/server";
import { isProjectEditableStatus, slugify } from "@/lib/utils";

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
    await adminOrClient.from("notifications").insert(
      resolvedCollaborators.map((member) => ({
        user_id: member.user_id,
        type: "project.team_added",
        title: `Added as ${member.role_label} on "${projectTitle}"`,
        body: `${ownerProfile.full_name} included you in this team project. It appears in Your Projects once saved and verified.`,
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
      fullName?: string;
      handle?: string;
      rollNumber?: string;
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
      if (p.fullName !== undefined) updateRow.full_name = p.fullName;
      if (p.handle !== undefined) updateRow.username = p.handle;
      if (p.rollNumber !== undefined) updateRow.roll_number = p.rollNumber;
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
      if (error && error.message?.toLowerCase().includes("education")) {
        // Fallback when profiles.education column migration has not been applied on the remote DB yet
        const fallbackRow = { ...updateRow };
        delete fallbackRow.education;
        const retry = await supabase.from("profiles").update(fallbackRow).eq("id", user.id);
        error = retry.error;
        if (!error) {
          return NextResponse.json({ ok: true, educationPersistedToDb: false });
        }
      }
      if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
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
              ? `"${inp.title}" uploaded as Unverified`
              : `Project updated: "${inp.title}"`,
          userBody:
            payload.intent === "submit"
              ? "Listed under Unverified until an admin marks it In Review or Verified."
              : "Your changes to this project were saved successfully.",
          adminTitle:
            payload.intent === "submit"
              ? `Unverified project uploaded: "${inp.title}"`
              : `Project edited by ${profile.full_name}`,
          adminBody: `${profile.full_name} (${inp.departmentCode}) updated "${inp.title}".`,
          href: `/projects/${payload.existingId}`,
        });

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
            ? `"${inp.title}" uploaded as Unverified`
            : `Project draft saved: "${inp.title}"`,
        userBody:
          payload.intent === "submit"
            ? "Listed under Unverified until an admin marks it In Review or Verified."
            : "Saved to Drafts in Your Projects. Upload anytime when ready.",
        adminTitle:
          payload.intent === "submit"
            ? `New unverified project uploaded by ${profile.full_name}`
            : `New project draft created by ${profile.full_name}`,
        adminBody: `"${inp.title}" (${inp.departmentCode}) — status: ${status}.`,
        href: `/projects/${id}`,
      });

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
        .select("id, title, department_code")
        .single();
      if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 400 });

      await notifyUserAndAdmins({
        supabase,
        userId: user.id,
        type: "project.status_changed",
        userTitle: `"${submittedRow.title}" uploaded as Unverified`,
        userBody: "Listed under Unverified until an admin starts review.",
        adminTitle: `Unverified project uploaded: "${submittedRow.title}"`,
        adminBody: `${profile.full_name} (${submittedRow.department_code}) uploaded "${submittedRow.title}" to Unverified.`,
        href: `/projects/${submittedRow.id}`,
      });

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
      const { data: existing } = await supabase
        .from("peer_follows")
        .select("follower_id")
        .eq("follower_id", user.id)
        .eq("following_id", payload.targetUserId)
        .maybeSingle();
      if (existing) {
        await supabase
          .from("peer_follows")
          .delete()
          .eq("follower_id", user.id)
          .eq("following_id", payload.targetUserId);
      } else {
        await supabase
          .from("peer_follows")
          .insert({ follower_id: user.id, following_id: payload.targetUserId });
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

      const [{ data: team }, { data: proj }, { data: targetProfile }] = await Promise.all([
        supabase.from("teams").select("name").eq("id", payload.teamId).maybeSingle(),
        payload.projectId
          ? supabase.from("projects").select("title").eq("id", payload.projectId).maybeSingle()
          : Promise.resolve({ data: null }),
        lookupClient
          .from("profiles")
          .select("id, full_name, email")
          .ilike("email", escapedEmail)
          .maybeSingle(),
      ]);

      const { error } = await supabase.from("team_invites").insert({
        team_id: payload.teamId,
        team_name: team?.name ?? "Student Team",
        project_id: payload.projectId ?? null,
        project_title: proj?.title ?? null,
        email: targetProfile?.email ?? payload.email.trim(),
        invitee_name: targetProfile?.full_name ?? (payload.inviteeName?.trim() || null),
        role_label: payload.roleLabel?.trim() || "Collaborator",
        invited_by: user.id,
        invited_by_name: profile.full_name,
      });
      if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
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

      await supabase.from("notifications").insert({
        user_id: user.id,
        type: "guidance.created",
        title: `Guidance ticket #${created.number} submitted`,
        body: created.subject,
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
