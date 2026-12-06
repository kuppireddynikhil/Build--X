import { requireAccess } from "@buildx/auth/server";
import { getNetworkingSnapshot } from "@buildx/db/queries/portal";
import { createClient } from "@buildx/db/server";
import { PageHeader } from "@buildx/ui/blocks/page-header";
import type { Metadata } from "next";
import { NetworkingClient } from "./networking-client";

export const metadata: Metadata = { title: "Networking" };

export default async function NetworkingPage() {
  const access = await requireAccess();
  const snapshot = await getNetworkingSnapshot(await createClient(), access.userId);
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://buildxsvce.me";

  return (
    <div className="grid gap-6">
      <PageHeader
        title="Networking"
        description="Manage who you follow, connect back with your followers, and discover student builders."
      />
      <NetworkingClient
        initialFollowing={snapshot.following}
        initialFollowers={snapshot.followers}
        initialDiscover={snapshot.discover}
        siteUrl={siteUrl}
      />
    </div>
  );
}
