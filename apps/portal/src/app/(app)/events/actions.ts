"use server";

import { audit } from "@buildx/auth/server";
import { authActionClient } from "@buildx/auth/actions";
import { createClient } from "@buildx/db/server";
import { AppError } from "@buildx/utils";
import { uuid } from "@buildx/validators";
import { revalidatePath } from "next/cache";
import { z } from "zod";

export const registerEventAction = authActionClient
  .metadata({ actionName: "events.register" })
  .inputSchema(z.object({ eventId: uuid }))
  .action(async ({ parsedInput: { eventId }, ctx: { access } }) => {
    const supabase = await createClient();
    const { data: event } = await supabase
      .from("events")
      .select("id, status, ends_at")
      .eq("id", eventId)
      .eq("status", "published")
      .is("deleted_at", null)
      .maybeSingle();

    if (!event) throw new AppError("NOT_FOUND", "Event not found.");
    if (new Date(event.ends_at) < new Date()) {
      throw new AppError(
        "VALIDATION",
        "Registration is closed because this event has already ended.",
      );
    }

    const { data: existing } = await supabase
      .from("event_registrations")
      .select("id, status, ticket_code")
      .eq("event_id", eventId)
      .eq("profile_id", access.userId)
      .maybeSingle();

    if (existing) {
      if (existing.status === "cancelled") {
        const { error } = await supabase
          .from("event_registrations")
          .update({ status: "registered" })
          .eq("id", existing.id)
          .eq("profile_id", access.userId);
        if (error) throw new AppError("INTERNAL", error.message);
      }
      revalidatePath("/events");
      revalidatePath("/");
      return { status: "registered", ticketCode: existing.ticket_code };
    }

    const { data, error } = await supabase
      .from("event_registrations")
      .insert({
        event_id: eventId,
        profile_id: access.userId,
        status: "registered",
      })
      .select("status, ticket_code")
      .single();

    if (error) throw new AppError("VALIDATION", error.message);

    await audit({
      access,
      action: "event.registered",
      entityType: "event",
      entityId: eventId,
    });
    revalidatePath("/events");
    revalidatePath("/");
    return { status: data.status, ticketCode: data.ticket_code };
  });

export const cancelEventRegistrationAction = authActionClient
  .metadata({ actionName: "events.cancel" })
  .inputSchema(z.object({ eventId: uuid }))
  .action(async ({ parsedInput: { eventId }, ctx: { access } }) => {
    const supabase = await createClient();
    const { error } = await supabase
      .from("event_registrations")
      .update({ status: "cancelled" })
      .eq("event_id", eventId)
      .eq("profile_id", access.userId);

    if (error) throw new AppError("VALIDATION", error.message);

    await audit({
      access,
      action: "event.registration_cancelled",
      entityType: "event",
      entityId: eventId,
    });
    revalidatePath("/events");
    revalidatePath("/");
    return { status: "cancelled" };
  });
