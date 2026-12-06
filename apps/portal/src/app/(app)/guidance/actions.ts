"use server";

import { audit } from "@buildx/auth/server";
import { authActionClient } from "@buildx/auth/actions";
import { createAdminClient } from "@buildx/db/admin";
import { isDevAuthBypass } from "@buildx/db/dev-bypass";
import { createClient } from "@buildx/db/server";
import { notify } from "@buildx/notifications/server";
import { AppError, rateLimit } from "@buildx/utils";
import { createGuidanceSchema, replyGuidanceSchema } from "@buildx/validators";
import { revalidatePath } from "next/cache";

export const createGuidanceRequestAction = authActionClient
  .metadata({ actionName: "guidance.create" })
  .inputSchema(createGuidanceSchema)
  .action(async ({ parsedInput: input, ctx: { access } }) => {
    const rl = rateLimit(`guidance:${access.userId}`, 10, 300_000);
    if (!rl.ok) {
      throw new AppError(
        "RATE_LIMITED",
        "Please wait a few minutes before submitting another guidance request.",
      );
    }

    const supabase = await createClient();
    const { data: ticket, error } = await supabase
      .from("support_tickets")
      .insert({
        subject: input.title,
        kind: "guidance",
        source: "portal",
        priority: "normal",
        requester_id: access.userId,
        requester_email: input.contactEmail,
        department_id: input.departmentId,
        project_id: input.projectId ?? null,
        abstract: input.abstract,
        contact_phone: input.contactPhone?.trim() || null,
        repo_url: input.repoUrl ?? null,
      })
      .select("id, number")
      .single();

    if (error) throw new AppError("VALIDATION", error.message);

    const { error: msgError } = await supabase.from("ticket_messages").insert({
      ticket_id: ticket.id,
      author_id: access.userId,
      body: input.description,
      is_internal: false,
    });
    if (msgError) throw new AppError("INTERNAL", msgError.message);

    // Notify department mentors/admins without blocking or failing the request.
    if (!isDevAuthBypass()) {
      try {
        const admin = createAdminClient();
        const { data: staffRoles } = await admin
          .from("user_roles")
          .select("user_id")
          .in("role", ["super_admin", "admin", "faculty_mentor", "hod"])
          .or(`department_id.is.null,department_id.eq.${input.departmentId}`)
          .limit(10);
        const staffIds = [...new Set((staffRoles ?? []).map((r) => r.user_id))].filter(
          (id) => id !== access.userId,
        );
        await Promise.all(
          staffIds.map((staffId) =>
            notify(admin, "guidance.response", {
              userId: staffId,
              title: `New guidance request: ${input.title}`,
              body: input.abstract,
              href: "/tickets",
              data: { ticketId: ticket.id },
              dedupeKey: `guidance-open:${ticket.id}`,
            }),
          ),
        );
      } catch (e) {
        console.error("[guidance.create] notification failed", e);
      }
    }

    await audit({
      access,
      action: "guidance.created",
      entityType: "support_ticket",
      entityId: ticket.id,
      after: { number: ticket.number, title: input.title },
    });
    revalidatePath("/guidance");
    return { id: ticket.id, number: ticket.number };
  });

export const replyGuidanceRequestAction = authActionClient
  .metadata({ actionName: "guidance.reply" })
  .inputSchema(replyGuidanceSchema)
  .action(async ({ parsedInput: input, ctx: { access } }) => {
    const rl = rateLimit(`guidance-reply:${access.userId}`, 20, 60_000);
    if (!rl.ok) throw new AppError("RATE_LIMITED", "Slow down a little.");

    const supabase = await createClient();
    const { data: ticket } = await supabase
      .from("support_tickets")
      .select("id, requester_id")
      .eq("id", input.ticketId)
      .eq("requester_id", access.userId)
      .maybeSingle();
    if (!ticket) throw new AppError("NOT_FOUND", "Guidance request not found.");

    const { error } = await supabase.from("ticket_messages").insert({
      ticket_id: ticket.id,
      author_id: access.userId,
      body: input.body,
      is_internal: false,
    });
    if (error) throw new AppError("VALIDATION", error.message);

    await audit({
      access,
      action: "guidance.replied",
      entityType: "support_ticket",
      entityId: ticket.id,
    });
    revalidatePath("/guidance");
    return { ok: true };
  });
