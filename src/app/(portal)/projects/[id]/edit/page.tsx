"use client";

import { PageHeader } from "@/components/blocks/page-header";
import { EmptyState } from "@/components/blocks/states";
import { ProjectEditorForm } from "@/components/projects/project-editor-form";
import { Button } from "@/components/ui/button";
import { useStudentStore } from "@/lib/student-store";
import { isProjectEditableStatus } from "@/lib/utils";
import { FolderKanban, Lock } from "lucide-react";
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
        title="Project not found"
        description="This project could not be located."
        action={
          <Button asChild>
            <Link href="/projects">Back to Your Projects</Link>
          </Button>
        }
      />
    );
  }

  if (!isProjectEditableStatus(project.status)) {
    return (
      <EmptyState
        icon={Lock}
        title="Editing is locked for this project"
        description="Only Drafts, Revision Required, and Unverified projects can be edited. Projects currently In Review or Verified cannot be modified."
        action={
          <Button asChild>
            <Link href={`/projects/${project.id}`}>Back to Project</Link>
          </Button>
        }
      />
    );
  }

  return (
    <div className="grid gap-6">
      <PageHeader
        title={`Edit Project: ${project.title}`}
        description="Update project details, save changes, or submit for Admin Verification."
        breadcrumbs={[
          { label: "Your Projects", href: "/projects" },
          { label: project.title, href: `/projects/${project.id}` },
          { label: "Edit Project" },
        ]}
      />
      <ProjectEditorForm initial={project} />
    </div>
  );
}
