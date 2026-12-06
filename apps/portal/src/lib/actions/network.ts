"use server";

import { audit } from "@buildx/auth/server";
import { authActionClient } from "@buildx/auth/actions";
import { createAdminClient } from "@buildx/db/admin";
import { isDevAuthBypass } from "@buildx/db/dev-bypass";
import { createClient } from "@buildx/db/server";
import { notify } from "@buildx/notifications/server";
import { AppError, rateLimit } from "@buildx/utils";
import { uuid } from "@buildx/validators";
import { revalidatePath } from "next/cache";
import { z } from "zod";

export const toggleFollowAction = authActionClient
  .metadata({ actionName: "network.toggleFollow" })
  .inputSchema(z.object({ targetUserId: uuid }))
  .action(async ({ parsedInput: { targetUserId }, ctx: { access } }) => {
    if (targetUserId === access.userId) {
      throw new AppError("VALIDATION", "You cannot follow yourself.");
    }
    const rl = rateLimit(`follow:${access.userId}`, 40, 60_000);
    if (!rl.ok) {
      throw new AppError("RATE_LIMITED", "Slow down a little before following more people.");
    }

    const supabase = await createClient();
    const { data: existing } = await supabase
      .from("connections")
      .select("id")
      .eq("follower_id", access.userId)
      .eq("following_id", targetUserId)
      .eq("kind", "follow")
      .maybeSingle();

    if (existing) {
      const { error } = await supabase
        .from("connections")
        .delete()
        .eq("id", existing.id)
        .eq("follower_id", access.userId);
      if (error) throw new AppError("INTERNAL", error.message);

      await audit({
        access,
        action: "network.unfollowed",
        entityType: "profile",
        entityId: targetUserId,
      });
      revalidatePath("/network");
      revalidatePath("/");
      return { following: false };
    }

    const { error } = await supabase.from("connections").insert({
      follower_id: access.userId,
      following_id: targetUserId,
      kind: "follow",
      status: "accepted",
    });
    if (error) {
      if (error.code === "23505") return { following: true };
      throw new AppError("VALIDATION", error.message);
    }

    if (!isDevAuthBypass()) {
      try {
        const { data: me } = await supabase
          .from("profiles")
          .select("full_name")
          .eq("id", access.userId)
          .maybeSingle();
        await notify(createAdminClient(), "network.new_follower", {
          userId: targetUserId,
          title: `${me?.full_name ?? "A student"} started following you`,
          href: "/network",
          data: { followerId: access.userId },
          dedupeKey: `follow:${access.userId}`,
        });
      } catch (e) {
        console.error("[network.toggleFollow] notification failed", e);
      }
    }

    await audit({
      access,
      action: "network.followed",
      entityType: "profile",
      entityId: targetUserId,
    });
    revalidatePath("/network");
    revalidatePath("/");
    return { following: true };
  });
