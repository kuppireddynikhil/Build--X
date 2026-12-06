import { requireAccess } from "@buildx/auth/server";
import { listMyProjects } from "@buildx/db/queries/projects";
import { createClient } from "@buildx/db/server";
import { PageHeader } from "@buildx/ui/blocks/page-header";
import { Button } from "@buildx/ui/components/button";
import { FilePlus2 } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { MyProjectsList } from "./my-projects-list";

export const metadata: Metadata = { title: "Your Projects" };

export default async function ProjectsPage() {
  const access = await requireAccess();
  const projects = await listMyProjects(await createClient(), access.userId);
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://buildxsvce.me";

  return (
    <div className="grid gap-6">
      <PageHeader
        title="Your Projects"
        description="Track drafts, team collaborations, review feedback, and published Build-X projects."
        actions={
          <Button asChild>
            <Link href="/projects/new">
              <FilePlus2 className="size-4" aria-hidden /> Upload Project
            </Link>
          </Button>
        }
      />
      <MyProjectsList projects={projects} siteUrl={siteUrl} />
    </div>
  );
}
