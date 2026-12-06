"use server";

import { authActionClient } from "@buildx/auth/actions";
import { createClient } from "@buildx/db/server";
import { NOTIFICATION_EVENTS, type NotificationEvent } from "@buildx/notifications";
import { AppError } from "@buildx/utils";
import { uuid } from "@buildx/validators";
import { revalidatePath } from "next/cache";
import { z } from "zod";

export const markNotificationReadAction = authActionClient
  .metadata({ actionName: "notifications.markRead" })
  .inputSchema(z.object({ id: uuid }))
  .action(async ({ parsedInput: { id }, ctx: { access } }) => {
    const supabase = await createClient();
    await supabase
      .from("notifications")
      .update({ read_at: new Date().toISOString() })
      .eq("id", id)
      .eq("user_id", access.userId)
      .is("read_at", null);
    revalidatePath("/notifications");
    return { id };
  });

export const markAllReadAction = authActionClient
  .metadata({ actionName: "notifications.markAllRead" })
  .action(async ({ ctx: { access } }) => {
    const supabase = await createClient();
    await supabase
      .from("notifications")
      .update({ read_at: new Date().toISOString() })
      .eq("user_id", access.userId)
      .is("read_at", null);
    revalidatePath("/notifications");
  });

const prefSchema = z.object({
  eventType: z.string(),
  inApp: z.boolean(),
  email: z.boolean(),
  digest: z.boolean(),
});

export const updatePreferenceAction = authActionClient
  .metadata({ actionName: "notifications.updatePreference" })
  .inputSchema(prefSchema)
  .action(async ({ parsedInput: p, ctx: { access } }) => {
    const def = NOTIFICATION_EVENTS[p.eventType as NotificationEvent] as
      { locked?: boolean } | undefined;
    if (!def) throw new AppError("VALIDATION", "Unknown notification type.");
    if (def.locked) throw new AppError("FORBIDDEN", "This notification can't be turned off.");
    const supabase = await createClient();
    const { error } = await supabase.from("notification_preferences").upsert(
      {
        user_id: access.userId,
        event_type: p.eventType,
        in_app: p.inApp,
        email: p.email,
        digest: p.digest,
      },
      { onConflict: "user_id,event_type" },
    );
    if (error) throw error;
    revalidatePath("/notifications/preferences");
  });
