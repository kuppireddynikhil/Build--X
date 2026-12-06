"use server";

import { audit } from "@buildx/auth/server";
import { authActionClient } from "@buildx/auth/actions";
import { createAdminClient } from "@buildx/db/admin";
import { isDevAuthBypass } from "@buildx/db/dev-bypass";
import { createClient } from "@buildx/db/server";
import { AppError, rateLimit, slugify } from "@buildx/utils";
import {
  contactSupportSchema,
  updatePasswordSchema,
  updateProfileSchema,
} from "@buildx/validators";
import { revalidatePath } from "next/cache";

export const updateProfileAction = authActionClient
  .metadata({ actionName: "profile.update" })
  .inputSchema(updateProfileSchema)
  .action(async ({ parsedInput: input, ctx: { access } }) => {
    const supabase = await createClient();

    const { error } = await supabase
      .from("profiles")
      .update({
        full_name: input.fullName,
        handle: input.handle,
        ...(input.rollNumber !== undefined ? { roll_number: input.rollNumber } : {}),
        bio: input.bio ?? null,
        avatar_url: input.avatarUrl ?? null,
        github_url: input.githubUrl ?? null,
        linkedin_url: input.linkedinUrl ?? null,
        portfolio_url: input.portfolioUrl ?? null,
        ...(input.visibility ? { visibility: input.visibility } : {}),
        ...(input.openToCollab !== undefined ? { open_to_collab: input.openToCollab } : {}),
      })
      .eq("id", access.userId);

    if (error) {
      if (error.code === "23505") {
        throw new AppError("CONFLICT", "That username/handle is already taken.");
      }
      throw new AppError("VALIDATION", error.message);
    }

    await supabase.from("profile_skills").delete().eq("profile_id", access.userId);
    if (input.skills.length) {
      const rows = [...new Map(input.skills.map((n) => [slugify(n), n])).entries()]
        .filter(([slug]) => slug)
        .map(([slug, name]) => ({ slug, name }));
      if (rows.length) {
        const { data: skillRows } = await createAdminClient()
          .from("skills")
          .upsert(rows, { onConflict: "slug" })
          .select("id");
        if (skillRows?.length) {
          await supabase
            .from("profile_skills")
            .insert(skillRows.map((s) => ({ profile_id: access.userId, skill_id: s.id })));
        }
      }
    }

    await audit({
      access,
      action: "profile.updated",
      entityType: "profile",
      entityId: access.userId,
    });
    revalidatePath("/settings");
    revalidatePath("/profile");
    revalidatePath("/");
    revalidatePath("/network");
    return { saved: true };
  });

export const updatePasswordAction = authActionClient
  .metadata({ actionName: "profile.updatePassword" })
  .inputSchema(updatePasswordSchema)
  .action(async ({ parsedInput: input, ctx: { access } }) => {
    if (isDevAuthBypass()) {
      throw new AppError(
        "VALIDATION",
        "Password updates require an active Supabase Auth session (DEV_AUTH_BYPASS is enabled).",
      );
    }

    const rl = rateLimit(`pw:${access.userId}`, 5, 300_000);
    if (!rl.ok) {
      throw new AppError("RATE_LIMITED", "Too many password attempts. Please wait a few minutes.");
    }

    const supabase = await createClient();
    // Verify current password using Supabase Auth before updating to the new password.
    const { error: verifyErr } = await supabase.auth.signInWithPassword({
      email: access.email,
      password: input.currentPassword,
    });
    if (verifyErr) {
      throw new AppError(
        "VALIDATION",
        "Current password is incorrect (or your account uses passwordless OTP / Google sign-in).",
      );
    }

    const { error: updateErr } = await supabase.auth.updateUser({
      password: input.newPassword,
    });
    if (updateErr) {
      throw new AppError("VALIDATION", updateErr.message);
    }

    await audit({
      access,
      action: "profile.password_updated",
      entityType: "profile",
      entityId: access.userId,
    });
    return { updated: true };
  });

export const createSupportMessageAction = authActionClient
  .metadata({ actionName: "support.sendMessage" })
  .inputSchema(contactSupportSchema)
  .action(async ({ parsedInput: input, ctx: { access } }) => {
    const rl = rateLimit(`support:${access.userId}`, 8, 300_000);
    if (!rl.ok) {
      throw new AppError(
        "RATE_LIMITED",
        "Please wait a few minutes before sending another message.",
      );
    }

    const supabase = await createClient();
    const { data: ticket, error } = await supabase
      .from("support_tickets")
      .insert({
        subject: `[${input.role}] Message from ${input.name}`,
        kind: "support",
        source: "portal",
        priority: "normal",
        requester_id: access.userId,
        requester_email: input.email,
      })
      .select("id, number")
      .single();

    if (error) throw new AppError("VALIDATION", error.message);

    const { error: msgError } = await supabase.from("ticket_messages").insert({
      ticket_id: ticket.id,
      author_id: access.userId,
      body: input.message,
      is_internal: false,
    });
    if (msgError) throw new AppError("INTERNAL", msgError.message);

    await audit({
      access,
      action: "support.ticket_created",
      entityType: "support_ticket",
      entityId: ticket.id,
      after: { number: ticket.number, role: input.role },
    });
    return { id: ticket.id, number: ticket.number };
  });
