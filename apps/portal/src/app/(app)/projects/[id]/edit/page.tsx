import { requireAccess } from "@buildx/auth/server";
import { listPortalTaxonomy } from "@buildx/db/queries/portal";
import { getProjectById } from "@buildx/db/queries/projects";
import { createClient } from "@buildx/db/server";
import { PageHeader } from "@buildx/ui/blocks/page-header";
import { EmptyState } from "@buildx/ui/blocks/states";
import { Button } from "@buildx/ui/components/button";
import { Lock } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { allowedDomains } from "@/env";
import { NewProjectForm } from "../../new/new-project-form";

export const metadata: Metadata = { title: "Edit Project Draft" };

export default async function EditProjectPage({ params }: PageProps<"/projects/[id]/edit">) {
  const { id } = await params;
  const access = await requireAccess();
  const supabase = await createClient();

  const [project, taxonomy, { data: profile }, { data: invites }] = await Promise.all([
    getProjectById(supabase, id).catch(() => null),
    listPortalTaxonomy(supabase),
    supabase
      .from("profiles")
      .select("full_name, email, roll_number, department_id")
      .eq("id", access.userId)
      .maybeSingle(),
    supabase
      .from("team_invites")
      .select("id, email, invitee_name, role_label, status")
      .eq("project_id", id)
      .order("created_at", { ascending: false }),
  ]);

  if (!project) notFound();

  const isMember =
    project.members.some((m) => m.id === access.userId) || project.owner_id === access.userId;
  const isEditable = project.status === "draft" || project.status === "revision_required";

  if (!isMember || !isEditable) {
    return (
      <EmptyState
        icon={Lock}
        title="This project cannot be edited right now"
        description="Only drafts and projects awaiting revision can be edited by team members."
        action={
          <Button asChild>
            <Link href={`/projects/${project.id}`}>Back to project</Link>
          </Button>
        }
      />
    );
  }

  const departments = taxonomy.departments.map((d) => ({
    id: d.id,
    label: `${d.code} — ${d.name}`,
  }));
  const deptLabel = profile?.department_id
    ? (departments.find((d) => d.id === profile.department_id)?.label ?? null)
    : null;

  return (
    <div className="max-w-4xl">
      <PageHeader
        title={`Edit: ${project.title}`}
        description="Update your draft details, media, or team invitations before submitting for review."
        breadcrumbs={[
          { label: "Your Projects", href: "/projects" },
          { label: project.title, href: `/projects/${project.id}` },
          { label: "Edit" },
        ]}
      />
      <NewProjectForm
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
        initial={{
          id: project.id,
          title: project.title,
          tagline: project.tagline,
          problem: project.problem ?? "",
          solution: project.solution ?? "",
          impact: project.impact ?? "",
          departmentId: project.department_id,
          kind: project.kind,
          repoUrl: project.repo_url ?? "",
          demoUrl: project.demo_url ?? "",
          videoUrl: project.video_url ?? "",
          coverUrl: project.cover_url ?? "",
          categories: project.tags
            .filter((t) => t.kind === "category" || t.kind === "domain")
            .map((t) => t.slug),
          tags: project.tags.filter((t) => t.kind === "domain").map((t) => t.name),
          techStack: project.techs,
          images: project.media
            .filter((m) => m.kind === "image")
            .map((m) => ({
              url: m.url,
              storageKey: m.storage_key ?? undefined,
              alt: m.alt ?? undefined,
            })),
          existingMembers: project.members.map((m) => ({
            id: m.id,
            name: m.name,
            role: m.role,
            roleLabel: m.roleLabel,
          })),
          pendingInvites: (invites ?? []).map((i) => ({
            id: i.id,
            email: i.email,
            inviteeName: i.invitee_name,
            roleLabel: i.role_label,
            status: i.status,
          })),
        }}
      />
    </div>
  );
}
