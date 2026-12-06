import { requireAccess } from "@buildx/auth/server";
import { listPortalTaxonomy } from "@buildx/db/queries/portal";
import { listMyProjects } from "@buildx/db/queries/projects";
import { createClient } from "@buildx/db/server";
import type { Metadata } from "next";
import { allowedDomains } from "@/env";
import { UploadProjectWorkspace } from "./upload-workspace";

export const metadata: Metadata = { title: "Upload Project" };

export default async function NewProjectPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const access = await requireAccess();
  const sp = await searchParams;
  const supabase = await createClient();

  const [taxonomy, { data: profile }, myProjects] = await Promise.all([
    listPortalTaxonomy(supabase),
    supabase
      .from("profiles")
      .select("full_name, email, roll_number, department_id")
      .eq("id", access.userId)
      .maybeSingle(),
    listMyProjects(supabase, access.userId),
  ]);

  const departments = taxonomy.departments.map((d) => ({
    id: d.id,
    label: `${d.code} — ${d.name}`,
  }));
  const deptLabel = profile?.department_id
    ? (departments.find((d) => d.id === profile.department_id)?.label ?? null)
    : null;

  return (
    <UploadProjectWorkspace
      defaultMode={sp.tab === "guidance" ? "guidance" : "project"}
      departments={departments}
      categories={taxonomy.categories.map((c) => ({ slug: c.slug, name: c.name }))}
      techStacks={taxonomy.techStacks.map((t) => ({ slug: t.slug, name: t.name }))}
      allowedDomains={allowedDomains}
      currentUser={{
        name: profile?.full_name ?? access.email,
        email: profile?.email ?? access.email,
        rollNumber: profile?.roll_number ?? null,
        departmentId: profile?.department_id ?? null,
        departmentLabel: deptLabel,
      }}
      myProjects={myProjects.map((p) => ({ id: p.id, title: p.title }))}
    />
  );
}
