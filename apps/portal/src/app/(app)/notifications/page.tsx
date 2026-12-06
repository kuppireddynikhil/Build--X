import { requireAccess } from "@buildx/auth/server";
import { createClient } from "@buildx/db/server";
import { PageHeader } from "@buildx/ui/blocks/page-header";
import { Button } from "@buildx/ui/components/button";
import { Settings2 } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { NotificationsClient } from "./notifications-client";

export const metadata: Metadata = { title: "Notifications" };

export default async function NotificationsPage() {
  const access = await requireAccess();
  const { data } = await (
    await createClient()
  )
    .from("notifications")
    .select("id, type, title, body, href, read_at, created_at")
    .eq("user_id", access.userId)
    .order("created_at", { ascending: false })
    .limit(100);

  return (
    <div className="grid max-w-4xl gap-6">
      <PageHeader
        title="Notifications"
        description="Stay up to date with team invitations, project reviews, certificates, guidance replies, and followers."
        actions={
          <Button asChild variant="outline" size="sm">
            <Link href="/notifications/preferences">
              <Settings2 className="size-4" aria-hidden /> Preferences
            </Link>
          </Button>
        }
      />
      <NotificationsClient userId={access.userId} initialItems={data ?? []} />
    </div>
  );
}
