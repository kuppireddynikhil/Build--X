"use server";

import { audit } from "@buildx/auth/server";
import { authActionClient } from "@buildx/auth/actions";
import type { TablesUpdate } from "@buildx/db";
import { createAdminClient } from "@buildx/db/admin";
import { isDevAuthBypass } from "@buildx/db/dev-bypass";
import { createClient } from "@buildx/db/server";
import { AppError, normalizeRepoUrl, slugify } from "@buildx/utils";
import {
  createProjectSchema,
  submitProjectSchema,
  updateProjectSchema,
  uuid,
} from "@buildx/validators";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { allowedDomains } from "@/env";
import { validateTeamMembers, type NormalizedTeamMember } from "@/lib/team-validation";

type ServerClient = Awaited<ReturnType<typeof createClient>>;

async function getActiveAllowedDomains(): Promise<string[]> {
  if (isDevAuthBypass()) return [...allowedDomains];
  try {
    const { data } = await createAdminClient()
      .from("allowed_email_domains")
      .select("domain")
      .eq("is_active", true);
    const dbDomains = (data ?? []).map((d) => d.domain.toLowerCase());
    return dbDomains.length ? dbDomains : [...allowedDomains];
  } catch {
    return [...allowedDomains];
  }
}

async function syncProjectTaxonomiesAndMedia(
  supabase: ServerClient,
  projectId: string,
  input: {
    techStack?: string[];
    categories?: string[];
    tags?: string[];
    media?: { kind: "image" | "video"; url: string; storageKey?: string; alt?: string }[];
  },
) {
  const admin = createAdminClient();

  if (input.techStack !== undefined) {
    await supabase.from("project_tech_stacks").delete().eq("project_id", projectId);
    if (input.techStack.length) {
      const rows = [...new Map(input.techStack.map((n) => [slugify(n), n])).entries()]
        .filter(([s]) => s)
        .map(([s, name]) => ({ slug: s, name }));
      const { data: techs } = await admin
        .from("tech_stacks")
        .upsert(rows, { onConflict: "slug" })
        .select("id");
      if (techs?.length) {
        await supabase
          .from("project_tech_stacks")
          .insert(techs.map((t) => ({ project_id: projectId, tech_stack_id: t.id })));
      }
    }
  }

  if (input.categories !== undefined || input.tags !== undefined) {
    await supabase.from("project_tags").delete().eq("project_id", projectId);
    const tagIds: string[] = [];

    if (input.categories?.length) {
      const { data: catRows } = await supabase
        .from("tags")
        .select("id")
        .in("slug", input.categories);
      for (const c of catRows ?? []) tagIds.push(c.id);
    }

    if (input.tags?.length) {
      const domainRows = [...new Map(input.tags.map((n) => [slugify(n), n])).entries()]
        .filter(([s]) => s)
        .map(([slug, name]) => ({ slug, name, kind: "domain" as const }));
      if (domainRows.length) {
        const { data: domainTags } = await admin
          .from("tags")
          .upsert(domainRows, { onConflict: "slug" })
          .select("id");
        for (const t of domainTags ?? []) tagIds.push(t.id);
      }
    }

    const uniqueTagIds = [...new Set(tagIds)];
    if (uniqueTagIds.length) {
      await supabase
        .from("project_tags")
        .insert(uniqueTagIds.map((tag_id) => ({ project_id: projectId, tag_id })));
    }
  }

  if (input.media !== undefined) {
    await supabase.from("project_media").delete().eq("project_id", projectId);
    if (input.media.length) {
      await supabase.from("project_media").insert(
        input.media.map((m, idx) => ({
          project_id: projectId,
          kind: m.kind,
          url: m.url,
          storage_key: m.storageKey ?? null,
          alt: m.alt ?? null,
          position: idx,
        })),
      );
    }
  }
}

async function sendTeamInvites(
  supabase: ServerClient,
  opts: {
    teamId: string;
    projectId: string;
    invitedBy: string;
    members: NormalizedTeamMember[];
  },
) {
  if (!opts.members.length) return;

  // Check existing pending or accepted invites so we don't spam or conflict.
  const { data: existingInvites } = await supabase
    .from("team_invites")
    .select("email, status")
    .eq("team_id", opts.teamId)
    .in("status", ["pending", "accepted"]);

  const existingEmails = new Set((existingInvites ?? []).map((i) => i.email.toLowerCase()));
  const toInsert = opts.members.filter((m) => !existingEmails.has(m.email));
  if (!toInsert.length) return;

  const { error } = await supabase.from("team_invites").insert(
    toInsert.map((m) => ({
      team_id: opts.teamId,
      project_id: opts.projectId,
      email: m.email,
      invitee_name: m.name,
      role_label: m.roleLabel,
      department_id: m.departmentId ?? null,
      invited_by: opts.invitedBy,
    })),
  );
  if (error) {
    console.error("[project.invites] insert failed", error);
  }
}

const createWithActionSchema = createProjectSchema.extend({
  submitNow: z.boolean().default(false),
});

/**
 * Create a draft project (and optionally submit for review).
 * Team projects create a team (caller = lead) and send verified college-domain invites.
 */
export const createProjectAction = authActionClient
  .metadata({ actionName: "project.create" })
  .inputSchema(createWithActionSchema)
  .action(async ({ parsedInput: input, ctx: { access } }) => {
    const domains = await getActiveAllowedDomains();
    let validatedMembers: NormalizedTeamMember[] = [];

    if (input.kind === "team") {
      if (input.teamMembers.length) {
        const check = validateTeamMembers(input.teamMembers, access.email, domains);
        if (!check.ok) throw new AppError("VALIDATION", check.error);
        validatedMembers = check.members;
      } else if (input.inviteEmails.length) {
        const check = validateTeamMembers(
          input.inviteEmails.map((email) => ({
            name: email.split("@")[0] ?? "Teammate",
            email,
            roleLabel: "Team Member",
          })),
          access.email,
          domains,
        );
        if (!check.ok) throw new AppError("VALIDATION", check.error);
        validatedMembers = check.members;
      } else {
        throw new AppError(
          "VALIDATION",
          "Team projects require at least 1 teammate (team size 2–5 including you).",
        );
      }
    }

    const supabase = await createClient();
    const slug = `${slugify(input.title).slice(0, 60)}-${crypto.randomUUID().slice(0, 6)}`;

    let teamId: string | null = null;
    if (input.kind === "team") {
      const { data: team, error } = await supabase
        .from("teams")
        .insert({
          name: input.title,
          slug,
          created_by: access.userId,
          department_id: input.departmentId,
        })
        .select("id")
        .single();
      if (error) throw error;
      teamId = team.id;
      const { error: memberError } = await supabase.from("team_members").insert({
        team_id: team.id,
        profile_id: access.userId,
        role: "lead",
        role_label: "Team Lead",
      });
      if (memberError) throw memberError;
    }

    const coverUrl = input.coverUrl ?? input.media.find((m) => m.kind === "image")?.url ?? null;

    const { data: project, error } = await supabase
      .from("projects")
      .insert({
        slug,
        title: input.title,
        tagline: input.tagline,
        problem: input.problem ?? null,
        solution: input.solution ?? null,
        impact: input.impact ?? null,
        kind: input.kind,
        department_id: input.departmentId,
        owner_id: access.userId,
        team_id: teamId,
        repo_url: input.repoUrl ?? null,
        repo_url_normalized: input.repoUrl ? normalizeRepoUrl(input.repoUrl) : null,
        demo_url: input.demoUrl ?? null,
        video_url: input.videoUrl ?? null,
        cover_url: coverUrl,
      })
      .select("id")
      .single();
    if (error) {
      if (error.code === "23505")
        throw new AppError("CONFLICT", "A project with this repository already exists on BuildX.");
      throw error;
    }

    const { error: ownerError } = await supabase.from("project_members").insert({
      project_id: project.id,
      profile_id: access.userId,
      role: "lead",
      role_label: input.kind === "team" ? "Team Lead" : "Creator",
    });
    if (ownerError) throw ownerError;

    await syncProjectTaxonomiesAndMedia(supabase, project.id, {
      techStack: input.techStack,
      categories: input.categories,
      tags: input.tags,
      media: input.media,
    });

    if (teamId && validatedMembers.length) {
      await sendTeamInvites(supabase, {
        teamId,
        projectId: project.id,
        invitedBy: access.userId,
        members: validatedMembers,
      });
    }

    if (input.submitNow) {
      const { error: submitError } = await supabase.rpc("transition_project_status", {
        p_project_id: project.id,
        p_to: "submitted",
      });
      if (submitError) {
        throw new AppError("VALIDATION", submitError.message);
      }
    }

    await audit({
      access,
      action: input.submitNow ? "project.created_and_submitted" : "project.created",
      entityType: "project",
      entityId: project.id,
      after: { title: input.title, kind: input.kind, teammateCount: validatedMembers.length },
    });
    revalidatePath("/projects");
    revalidatePath("/");
    redirect(`/projects/${project.id}`);
  });

const updateWithSubmitSchema = updateProjectSchema.extend({
  submitNow: z.boolean().default(false),
});

/** Update an editable draft or revision_required project. */
export const updateProjectAction = authActionClient
  .metadata({ actionName: "project.update" })
  .inputSchema(updateWithSubmitSchema)
  .action(async ({ parsedInput: input, ctx: { access } }) => {
    const supabase = await createClient();
    const { data: existing } = await supabase
      .from("projects")
      .select("id, owner_id, team_id, status, kind, department_id")
      .eq("id", input.id)
      .is("deleted_at", null)
      .maybeSingle();

    if (!existing) throw new AppError("NOT_FOUND", "Project not found.");
    if (existing.status !== "draft" && existing.status !== "revision_required") {
      throw new AppError(
        "FORBIDDEN",
        "Projects can only be edited while in draft or revision required status.",
      );
    }

    const { data: membership } = await supabase
      .from("project_members")
      .select("role")
      .eq("project_id", existing.id)
      .eq("profile_id", access.userId)
      .maybeSingle();

    if (!membership && existing.owner_id !== access.userId) {
      throw new AppError("FORBIDDEN", "Only project members can edit this project.");
    }

    let validatedMembers: NormalizedTeamMember[] = [];
    if (input.teamMembers?.length && existing.kind === "team") {
      if (existing.owner_id !== access.userId && membership?.role !== "lead") {
        throw new AppError("FORBIDDEN", "Only the Team Lead can invite new teammates.");
      }
      const domains = await getActiveAllowedDomains();
      const check = validateTeamMembers(input.teamMembers, access.email, domains);
      if (!check.ok) throw new AppError("VALIDATION", check.error);
      validatedMembers = check.members;
    }

    const nextCoverUrl = input.coverUrl ?? input.media?.find((m) => m.kind === "image")?.url;

    const patch: TablesUpdate<"projects"> = {};
    if (input.title !== undefined) patch.title = input.title;
    if (input.tagline !== undefined) patch.tagline = input.tagline;
    if (input.problem !== undefined) patch.problem = input.problem ?? null;
    if (input.solution !== undefined) patch.solution = input.solution ?? null;
    if (input.impact !== undefined) patch.impact = input.impact ?? null;
    if (input.departmentId !== undefined) patch.department_id = input.departmentId;
    if (input.repoUrl !== undefined) {
      patch.repo_url = input.repoUrl ?? null;
      patch.repo_url_normalized = input.repoUrl ? normalizeRepoUrl(input.repoUrl) : null;
    }
    if (input.demoUrl !== undefined) patch.demo_url = input.demoUrl ?? null;
    if (input.videoUrl !== undefined) patch.video_url = input.videoUrl ?? null;
    if (nextCoverUrl !== undefined) patch.cover_url = nextCoverUrl ?? null;

    if (Object.keys(patch).length) {
      const { error } = await supabase.from("projects").update(patch).eq("id", existing.id);
      if (error) {
        if (error.code === "23505") {
          throw new AppError(
            "CONFLICT",
            "A project with this repository URL already exists on BuildX.",
          );
        }
        throw new AppError("VALIDATION", error.message);
      }
    }

    await syncProjectTaxonomiesAndMedia(supabase, existing.id, {
      techStack: input.techStack,
      categories: input.categories,
      tags: input.tags,
      media: input.media,
    });

    if (existing.team_id && validatedMembers.length) {
      await sendTeamInvites(supabase, {
        teamId: existing.team_id,
        projectId: existing.id,
        invitedBy: access.userId,
        members: validatedMembers,
      });
    }

    if (input.submitNow) {
      const { error: submitError } = await supabase.rpc("transition_project_status", {
        p_project_id: existing.id,
        p_to: "submitted",
      });
      if (submitError) throw new AppError("VALIDATION", submitError.message);
    }

    await audit({
      access,
      action: input.submitNow ? "project.updated_and_submitted" : "project.updated",
      entityType: "project",
      entityId: existing.id,
    });
    revalidatePath(`/projects/${existing.id}`);
    revalidatePath("/projects");
    revalidatePath("/");
    redirect(`/projects/${existing.id}`);
  });

export const revokeTeamInviteAction = authActionClient
  .metadata({ actionName: "team.revokeInvite" })
  .inputSchema(z.object({ inviteId: uuid }))
  .action(async ({ parsedInput: { inviteId }, ctx: { access } }) => {
    const supabase = await createClient();
    const { data: invite } = await supabase
      .from("team_invites")
      .select("id, invited_by, project_id, status")
      .eq("id", inviteId)
      .maybeSingle();
    if (!invite) throw new AppError("NOT_FOUND", "Invite not found.");
    if (invite.invited_by !== access.userId) {
      throw new AppError("FORBIDDEN", "Only the inviter can revoke this invite.");
    }
    if (invite.status !== "pending") {
      throw new AppError("VALIDATION", "Only pending invites can be revoked.");
    }
    const { error } = await supabase
      .from("team_invites")
      .update({ status: "revoked" })
      .eq("id", invite.id);
    if (error) throw new AppError("INTERNAL", error.message);
    revalidatePath("/teams");
    if (invite.project_id) revalidatePath(`/projects/${invite.project_id}`);
    return { revoked: true };
  });

/** Submit for review. All status changes go through the transition_project_status RPC (state machine + history). */
export const submitProjectAction = authActionClient
  .metadata({ actionName: "project.submit" })
  .inputSchema(submitProjectSchema)
  .action(async ({ parsedInput, ctx: { access } }) => {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("transition_project_status", {
      p_project_id: parsedInput.projectId,
      p_to: "submitted",
    });
    if (error)
      throw new AppError(error.code === "42501" ? "FORBIDDEN" : "VALIDATION", error.message);
    await audit({
      access,
      action: "project.submitted",
      entityType: "project",
      entityId: parsedInput.projectId,
      after: { status: data.status },
    });
    revalidatePath(`/projects/${parsedInput.projectId}`);
    revalidatePath("/projects");
    revalidatePath("/");
    return { status: data.status };
  });

/** Toggle an upvote on a published project (one per user, enforced by unique index + RLS). */
export const toggleUpvoteAction = authActionClient
  .metadata({ actionName: "project.upvote" })
  .inputSchema(z.object({ projectId: z.uuid() }))
  .action(async ({ parsedInput, ctx: { access } }) => {
    const supabase = await createClient();
    const { data: existing } = await supabase
      .from("project_upvotes")
      .select("id")
      .eq("project_id", parsedInput.projectId)
      .eq("profile_id", access.userId)
      .maybeSingle();
    if (existing) {
      await supabase.from("project_upvotes").delete().eq("id", existing.id);
      revalidatePath(`/projects/${parsedInput.projectId}`);
      revalidatePath("/explore");
      return { upvoted: false };
    }
    const { error } = await supabase
      .from("project_upvotes")
      .insert({ project_id: parsedInput.projectId, profile_id: access.userId });
    if (error) throw new AppError("VALIDATION", "You can only upvote published projects.");
    revalidatePath(`/projects/${parsedInput.projectId}`);
    revalidatePath("/explore");
    return { upvoted: true };
  });
