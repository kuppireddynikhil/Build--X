import { NextResponse } from "next/server";
import { INITIAL_NOTIFICATION_PREFS } from "@/lib/seed-data";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { slugify } from "@/lib/utils";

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
        visibility?: "public" | "campus" | "private";
        openToCollab?: boolean;
        skills?: string[];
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
        repoUrl?: string;
        demoUrl?: string;
        videoUrl?: string;
        coverUrl?: string;
      };
    }
  | { action: "submitProject"; projectId: string }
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

      const { error } = await supabase.from("profiles").update(updateRow).eq("id", user.id);
      if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
      return NextResponse.json({ ok: true });
    }

    case "saveProject": {
      const now = new Date().toISOString();
      const status = payload.intent === "submit" ? "submitted" : "draft";
      const inp = payload.input;
      const cover = inp.coverUrl || "/images/covers/ai.svg";
      const tags = inp.categorySlug
        ? [{ name: inp.categorySlug.toUpperCase(), slug: inp.categorySlug, kind: "category" }]
        : [];

      if (payload.existingId) {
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
            techs: inp.techs,
            tags,
            submitted_at: payload.intent === "submit" ? now : null,
            verified_by: payload.intent === "submit" ? "Pending Admin Review" : null,
            updated_at: now,
          })
          .eq("id", payload.existingId)
          .eq("owner_id", user.id);
        if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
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
        techs: inp.techs,
        tags,
        submitted_at: payload.intent === "submit" ? now : null,
        verified_by: payload.intent === "submit" ? "Pending Admin Review" : null,
      });
      if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 400 });

      await supabase.from("project_members").insert({
        project_id: id,
        user_id: user.id,
        name: profile.full_name,
        roll_number: profile.roll_number,
        handle: profile.username,
        department_code: profile.department_code,
        role: "lead",
        role_label: "Author",
      });

      if (payload.intent === "submit") {
        await supabase.from("notifications").insert({
          user_id: user.id,
          type: "project.status_changed",
          title: `"${inp.title}" submitted for review`,
          body: "Your project is queued for Build-X Admin Verification.",
          href: `/projects/${id}`,
        });
      }

      return NextResponse.json({ ok: true, id });
    }

    case "submitProject": {
      const now = new Date().toISOString();
      const { error } = await supabase
        .from("projects")
        .update({
          status: "submitted",
          submitted_at: now,
          updated_at: now,
          verified_by: "Pending Admin Review",
        })
        .eq("id", payload.projectId)
        .eq("owner_id", user.id);
      if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
      return NextResponse.json({ ok: true });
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
      const [{ data: team }, { data: proj }] = await Promise.all([
        supabase.from("teams").select("name").eq("id", payload.teamId).maybeSingle(),
        payload.projectId
          ? supabase.from("projects").select("title").eq("id", payload.projectId).maybeSingle()
          : Promise.resolve({ data: null }),
      ]);
      const { error } = await supabase.from("team_invites").insert({
        team_id: payload.teamId,
        team_name: team?.name ?? "Student Team",
        project_id: payload.projectId ?? null,
        project_title: proj?.title ?? null,
        email: payload.email.trim(),
        invitee_name: payload.inviteeName?.trim() || null,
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
        href: "/guidance",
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
      await supabase
        .from("event_registrations")
        .delete()
        .eq("event_id", payload.eventId)
        .eq("user_id", user.id);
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
      const base = INITIAL_NOTIFICATION_PREFS.find((p) => p.eventType === payload.eventType);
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
