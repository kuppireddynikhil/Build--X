"use client";

import { PageHeader } from "@/components/blocks/page-header";
import { EmptyState } from "@/components/blocks/states";
import { ProjectEditorForm } from "@/components/project-editor-form";
import { Button } from "@/components/ui/button";
import { useStudentStore } from "@/lib/student-store";
import { FolderKanban } from "lucide-react";
import Link from "next/link";
import { use } from "react";

export default function EditProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { state } = useStudentStore();
  const project = state.projects.find((p) => p.id === id);

  if (!project) {
    return (
      <EmptyState
        icon={FolderKanban}
        title="Draft not found"
        description="This project draft could not be located."
        action={
          <Button asChild>
            <Link href="/projects">Back to Your Projects</Link>
          </Button>
        }
      />
    );
  }

  return (
    <div className="grid gap-6">
      <PageHeader
        title={`Continue Draft: ${project.title}`}
        description="Update project details, save changes, or submit for Admin Verification."
        breadcrumbs={[
          { label: "Your Projects", href: "/projects" },
          { label: project.title, href: `/projects/${project.id}` },
          { label: "Edit Draft" },
        ]}
      />
      <ProjectEditorForm initial={project} />
    </div>
  );
}
