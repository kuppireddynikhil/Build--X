import { createAdminSupabaseClient } from "@/lib/supabase/server";
import type { SupabaseClient } from "@supabase/supabase-js";

type NotifyUserAndAdminsInput = {
  supabase: SupabaseClient;
  userId: string;
  type: string;
  userTitle: string;
  userBody: string;
  adminTitle: string;
  adminBody: string;
  href?: string | null;
  skipUserInsert?: boolean;
};

/**
 * Inserts an in-app notification for the acting student and fans out a corresponding
 * notification to all `admin` and `support_staff` accounts via `notify_staff_users`
 * (with service-role fallback if configured).
 */
export async function notifyUserAndAdmins(input: NotifyUserAndAdminsInput): Promise<void> {
  const {
    supabase,
    userId,
    type,
    userTitle,
    userBody,
    adminTitle,
    adminBody,
    href = null,
    skipUserInsert = false,
  } = input;

  if (!skipUserInsert) {
    const { error: userErr } = await supabase.from("notifications").insert({
      user_id: userId,
      type,
      title: userTitle,
      body: userBody,
      href,
    });
    if (userErr) {
      console.warn("Unable to insert user notification:", userErr.message);
    }
  }

  const { error: rpcErr } = await supabase.rpc("notify_staff_users", {
    p_type: type,
    p_title: adminTitle,
    p_body: adminBody,
    p_href: href,
  });

  if (!rpcErr) return;

  // Fallback for environments where the new migration has not been run yet
  const adminClient = createAdminSupabaseClient();
  if (!adminClient) return;

  const { data: staffRows } = await adminClient
    .from("profiles")
    .select("id")
    .in("role", ["admin", "support_staff"])
    .neq("id", userId);

  if (staffRows?.length) {
    await adminClient.from("notifications").insert(
      staffRows.map((staff) => ({
        user_id: staff.id,
        type,
        title: adminTitle,
        body: adminBody,
        href,
      })),
    );
  }
}
