"use server";

import { audit } from "@buildx/auth/server";
import { authActionClient } from "@buildx/auth/actions";
import { createClient } from "@buildx/db/server";
import { AppError, rateLimit } from "@buildx/utils";
import {
  deleteCommentSchema,
  projectCommentSchema,
  toggleCommentLikeSchema,
} from "@buildx/validators";
import { revalidatePath } from "next/cache";

function sanitizeCommentBody(raw: string) {
  return raw.replace(/\r\n/g, "\n").trim();
}

export const addCommentAction = authActionClient
  .metadata({ actionName: "project.comment.add" })
  .inputSchema(projectCommentSchema)
  .action(async ({ parsedInput, ctx: { access } }) => {
    const rl = rateLimit(`comment:${access.userId}`, 15, 60_000);
    if (!rl.ok) {
      throw new AppError("RATE_LIMITED", "You are commenting too quickly. Please wait a moment.");
    }

    const body = sanitizeCommentBody(parsedInput.body);
    if (!body) throw new AppError("VALIDATION", "Comment cannot be empty.");

    const supabase = await createClient();

    // Ensure if replying, parent belongs to the same project and is not itself a nested reply beyond 1 level.
    let parentId: string | null = parsedInput.parentId ?? null;
    if (parentId) {
      const { data: parent } = await supabase
        .from("project_comments")
        .select("id, project_id, parent_id")
        .eq("id", parentId)
        .is("deleted_at", null)
        .maybeSingle();
      if (!parent || parent.project_id !== parsedInput.projectId) {
        throw new AppError("NOT_FOUND", "Parent comment not found.");
      }
      if (parent.parent_id) {
        parentId = parent.parent_id;
      }
    }

    const { data, error } = await supabase
      .from("project_comments")
      .insert({
        project_id: parsedInput.projectId,
        author_id: access.userId,
        parent_id: parentId,
        body,
        is_internal: false,
      })
      .select("id")
      .single();

    if (error) {
      throw new AppError(
        error.code === "42501" ? "FORBIDDEN" : "VALIDATION",
        "You cannot comment on this project.",
      );
    }

    await audit({
      access,
      action: "project.comment_created",
      entityType: "project_comment",
      entityId: data.id,
      after: { projectId: parsedInput.projectId, parentId },
    });
    revalidatePath(`/projects/${parsedInput.projectId}`);
    return { id: data.id };
  });

export const deleteCommentAction = authActionClient
  .metadata({ actionName: "project.comment.delete" })
  .inputSchema(deleteCommentSchema)
  .action(async ({ parsedInput, ctx: { access } }) => {
    const supabase = await createClient();
    const { data: existing } = await supabase
      .from("project_comments")
      .select("id, author_id")
      .eq("id", parsedInput.commentId)
      .eq("project_id", parsedInput.projectId)
      .is("deleted_at", null)
      .maybeSingle();

    if (!existing) throw new AppError("NOT_FOUND", "Comment not found.");
    if (existing.author_id !== access.userId) {
      throw new AppError("FORBIDDEN", "You can only delete your own comments.");
    }

    const { error } = await supabase
      .from("project_comments")
      .update({ deleted_at: new Date().toISOString() })
      .eq("id", existing.id)
      .eq("author_id", access.userId);

    if (error) throw new AppError("INTERNAL", error.message);

    await audit({
      access,
      action: "project.comment_deleted",
      entityType: "project_comment",
      entityId: existing.id,
    });
    revalidatePath(`/projects/${parsedInput.projectId}`);
    return { deleted: true };
  });

export const toggleCommentLikeAction = authActionClient
  .metadata({ actionName: "project.comment.like" })
  .inputSchema(toggleCommentLikeSchema)
  .action(async ({ parsedInput, ctx: { access } }) => {
    const rl = rateLimit(`comment-like:${access.userId}`, 40, 60_000);
    if (!rl.ok) {
      throw new AppError("RATE_LIMITED", "Slow down a little.");
    }

    const supabase = await createClient();
    const { data: existing } = await supabase
      .from("project_comment_likes")
      .select("id")
      .eq("comment_id", parsedInput.commentId)
      .eq("profile_id", access.userId)
      .maybeSingle();

    if (existing) {
      await supabase.from("project_comment_likes").delete().eq("id", existing.id);
      revalidatePath(`/projects/${parsedInput.projectId}`);
      return { liked: false };
    }

    const { error } = await supabase.from("project_comment_likes").insert({
      comment_id: parsedInput.commentId,
      profile_id: access.userId,
    });
    if (error) throw new AppError("VALIDATION", "Could not like this comment.");
    revalidatePath(`/projects/${parsedInput.projectId}`);
    return { liked: true };
  });
