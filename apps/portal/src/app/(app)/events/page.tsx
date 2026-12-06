import { requireAccess } from "@buildx/auth/server";
import { listPortalEvents } from "@buildx/db/queries/portal";
import { createClient } from "@buildx/db/server";
import { PageHeader } from "@buildx/ui/blocks/page-header";
import type { Metadata } from "next";
import { EventsClient } from "./events-client";

export const metadata: Metadata = { title: "Events" };

export default async function EventsPage() {
  const access = await requireAccess();
  const events = await listPortalEvents(await createClient(), access.userId);
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://buildxsvce.me";

  return (
    <div className="grid gap-6">
      <PageHeader
        title="Events"
        description="Discover workshops, hackathons, seminars, exhibitions, and demo days across Build-X."
      />
      <EventsClient initialEvents={events} nowIso={new Date().toISOString()} siteUrl={siteUrl} />
    </div>
  );
}
