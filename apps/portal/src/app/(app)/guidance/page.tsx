import { requireAccess } from "@buildx/auth/server";
import { listMyGuidanceRequests, listPortalTaxonomy } from "@buildx/db/queries/portal";
import { listMyProjects } from "@buildx/db/queries/projects";
import { createClient } from "@buildx/db/server";
import { PageHeader } from "@buildx/ui/blocks/page-header";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@buildx/ui/components/tabs";
import type { Metadata } from "next";
import { GuidanceForm } from "@/components/guidance-form";
import { GuidanceRequestsList } from "./guidance-requests-list";

export const metadata: Metadata = { title: "Guidance" };

export default async function GuidancePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const access = await requireAccess();
  const sp = await searchParams;
  const supabase = await createClient();

  const [tickets, taxonomy, { data: profile }, myProjects] = await Promise.all([
    listMyGuidanceRequests(supabase, access.userId),
    listPortalTaxonomy(supabase),
    supabase
      .from("profiles")
      .select("full_name, email, department_id")
      .eq("id", access.userId)
      .maybeSingle(),
    listMyProjects(supabase, access.userId),
  ]);

  const departments = taxonomy.departments.map((d) => ({
    id: d.id,
    label: `${d.code} — ${d.name}`,
  }));
  const defaultTab = sp.tab === "new" || tickets.length === 0 ? "new" : "list";

  return (
    <div className="grid max-w-4xl gap-6">
      <PageHeader
        title="Guidance"
        description="Get technical mentorship and troubleshooting help on unfinished or challenging projects."
      />

      <Tabs defaultValue={defaultTab} className="gap-6">
        <TabsList>
          <TabsTrigger value="new">Create Guidance Request</TabsTrigger>
          <TabsTrigger value="list">My Guidance Requests ({tickets.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="new">
          <GuidanceForm
            studentName={profile?.full_name ?? access.email}
            studentEmail={profile?.email ?? access.email}
            defaultDepartmentId={profile?.department_id ?? null}
            departments={departments}
            myProjects={myProjects.map((p) => ({ id: p.id, title: p.title }))}
          />
        </TabsContent>

        <TabsContent value="list">
          <GuidanceRequestsList tickets={tickets} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
