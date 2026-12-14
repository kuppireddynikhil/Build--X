"use client";

import { ConfirmDialog } from "@/components/blocks/confirm-dialog";
import { PageHeader } from "@/components/blocks/page-header";
import { EmptyState } from "@/components/blocks/states";
import { StatusBadge } from "@/components/blocks/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/sonner";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useStudentStore } from "@/lib/student-store";
import {
  isInReviewProjectStatus,
  isProjectEditableStatus,
  isUnverifiedProjectStatus,
  isVerifiedProjectStatus,
  timeAgo,
} from "@/lib/utils";
import { ArrowRight, Edit3, Eye, FolderKanban, Plus, Send, Trash2 } from "lucide-react";
import Link from "next/link";

export default function MyProjectsPage() {
  const { state, actions } = useStudentStore();

  const mine = state.projects.filter(
    (p) => p.ownerId === state.viewer.id || p.members.some((m) => m.id === state.viewer.id),
  );
  const drafts = mine.filter((p) => p.status === "draft");
  const inReview = mine.filter((p) => isInReviewProjectStatus(p.status));
  const revisionRequired = mine.filter((p) => p.status === "revision_required");
  const unverified = mine.filter((p) => isUnverifiedProjectStatus(p.status));
  const published = mine.filter((p) => isVerifiedProjectStatus(p.status));

  const renderList = (items: typeof mine, emptyTitle: string) =>
    items.length === 0 ? (
      <EmptyState
        icon={FolderKanban}
        title={emptyTitle}
        description="Projects you create or join as a collaborator appear here."
        action={
          <Button asChild size="sm">
            <Link href="/projects/new">
              <Plus className="size-4" aria-hidden /> Upload Project
            </Link>
          </Button>
        }
      />
    ) : (
      <ul className="grid gap-3">
        {items.map((p) => {
          const canEdit = isProjectEditableStatus(p.status);
          const canDelete = p.ownerId === state.viewer.id && isProjectEditableStatus(p.status);
          const canUploadFromDraft = p.status === "draft" || p.status === "revision_required";
          return (
            <li
              key={p.id}
              className="bg-card shadow-card flex flex-col justify-between gap-4 rounded-xl border p-5 sm:flex-row sm:items-center"
            >
              <div className="min-w-0 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    href={`/projects/${p.id}`}
                    className="truncate text-base font-semibold hover:underline"
                  >
                    {p.title}
                  </Link>
                  <StatusBadge status={p.status} />
                  <Badge variant="secondary">{p.departmentCode}</Badge>
                </div>
                <p className="text-muted-foreground line-clamp-1 text-sm">{p.tagline}</p>
                {p.status === "revision_required" && p.latestReview ? (
                  <p className="border-warning/40 bg-warning/10 text-foreground rounded-lg border px-2.5 py-1.5 text-xs">
                    <span className="font-semibold">Admin feedback:</span>{" "}
                    {p.latestReview.feedback}
                  </p>
                ) : null}
                <p className="text-muted-foreground text-xs">
                  {p.kind === "team" ? `Team (${p.members.length})` : "Individual"} · Updated{" "}
                  {timeAgo(p.updatedAt)}
                </p>
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-2">
                <Button asChild size="sm" variant="outline">
                  <Link href={`/projects/${p.id}`}>
                    <Eye className="size-3.5" aria-hidden /> View
                  </Link>
                </Button>
                {canEdit ? (
                  <>
                    <Button asChild size="sm" variant="outline">
                      <Link href={`/projects/${p.id}/edit`}>
                        <Edit3 className="size-3.5" aria-hidden /> Edit Project
                      </Link>
                    </Button>
                    {canUploadFromDraft ? (
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => {
                          actions.submitProject(p.id);
                          toast.success(`"${p.title}" uploaded to Unverified projects.`);
                        }}
                      >
                        <Send className="size-3.5" aria-hidden /> Upload
                      </Button>
                    ) : null}
                    {canDelete ? (
                      <ConfirmDialog
                        title={`Delete "${p.title}"?`}
                        description="This permanently deletes the project from Supabase and removes its uploaded cover and showcase images from Cloudflare R2. This action cannot be undone."
                        confirmLabel="Delete Project"
                        onConfirm={async () => {
                          const res = await actions.deleteProject(p.id);
                          if (res.ok) {
                            toast.success(`"${p.title}" deleted permanently.`);
                          } else {
                            toast.error(res.error ?? "Unable to delete project.");
                          }
                        }}
                        trigger={
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="text-destructive border-destructive/30 hover:bg-destructive/10 hover:text-destructive"
                          >
                            <Trash2 className="size-3.5" aria-hidden /> Delete
                          </Button>
                        }
                      />
                    ) : null}
                  </>
                ) : (
                  <Button asChild size="sm" variant="ghost">
                    <Link href={`/projects/${p.id}`}>
                      Open <ArrowRight className="size-3.5" aria-hidden />
                    </Link>
                  </Button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    );

  return (
    <div className="grid gap-6">
      <PageHeader
        title="Your Projects"
        description="Manage saved drafts, track Admin Verification progress, and open verified builds."
        breadcrumbs={[{ label: "Home", href: "/" }, { label: "Your Projects" }]}
        actions={
          <Button asChild size="sm">
            <Link href="/projects/new">
              <Plus className="size-4" aria-hidden /> Upload Project
            </Link>
          </Button>
        }
      />

      <Tabs defaultValue="all" className="grid gap-4">
        <TabsList className="w-fit flex-wrap">
          <TabsTrigger value="all">All ({mine.length})</TabsTrigger>
          <TabsTrigger value="drafts">Drafts ({drafts.length})</TabsTrigger>
          <TabsTrigger value="review">In Review ({inReview.length})</TabsTrigger>
          <TabsTrigger value="revision_required">
            Revision Required ({revisionRequired.length})
          </TabsTrigger>
          <TabsTrigger value="unverified">Unverified ({unverified.length})</TabsTrigger>
          <TabsTrigger value="published">Verified ({published.length})</TabsTrigger>
        </TabsList>
        <TabsContent value="all">{renderList(mine, "No projects yet")}</TabsContent>
        <TabsContent value="drafts">{renderList(drafts, "No saved drafts")}</TabsContent>
        <TabsContent value="review">{renderList(inReview, "No projects under review")}</TabsContent>
        <TabsContent value="revision_required">
          {renderList(revisionRequired, "No projects requiring revision")}
        </TabsContent>
        <TabsContent value="unverified">
          {renderList(unverified, "No unverified projects")}
        </TabsContent>
        <TabsContent value="published">
          {renderList(published, "No verified projects yet")}
        </TabsContent>
      </Tabs>
    </div>
  );
}
