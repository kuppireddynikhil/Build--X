"use client";

import type { MyProjectSummary } from "@buildx/db/queries/projects";
import { EmptyState } from "@buildx/ui/blocks/states";
import { StatusBadge, statusLabel } from "@buildx/ui/blocks/status-badge";
import { Badge } from "@buildx/ui/components/badge";
import { Button } from "@buildx/ui/components/button";
import { cn } from "@buildx/ui/lib/utils";
import { timeAgo } from "@buildx/utils";
import {
  CheckCircle2,
  Clock,
  Edit3,
  ExternalLink,
  FolderKanban,
  Hammer,
  Layers,
  User,
  Users,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";

type FilterBucket = "all" | "published" | "in_progress" | "under_review" | "rejected";

const BUCKETS: {
  key: FilterBucket;
  label: string;
  match: (s: MyProjectSummary["status"]) => boolean;
}[] = [
  { key: "all", label: "Total Projects", match: () => true },
  {
    key: "published",
    label: "Published / Verified",
    match: (s) => s === "published" || s === "featured",
  },
  {
    key: "in_progress",
    label: "In Progress",
    match: (s) => s === "draft" || s === "revision_required" || s === "approved",
  },
  {
    key: "under_review",
    label: "Under Review",
    match: (s) => s === "submitted" || s === "under_review",
  },
];

const STATUS_PILLS = [
  "all",
  "draft",
  "submitted",
  "under_review",
  "revision_required",
  "approved",
  "published",
  "featured",
  "rejected",
] as const;

export function MyProjectsList({
  projects,
  siteUrl,
}: {
  projects: MyProjectSummary[];
  siteUrl: string;
}) {
  const [bucket, setBucket] = useState<FilterBucket>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");

  const filtered = projects.filter((p) => {
    if (statusFilter !== "all" && p.status !== statusFilter) return false;
    const b = BUCKETS.find((x) => x.key === bucket);
    return b ? b.match(p.status) : true;
  });

  const statIcons = {
    all: Layers,
    published: CheckCircle2,
    in_progress: Hammer,
    under_review: Clock,
  } as const;

  return (
    <div className="grid gap-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {BUCKETS.map((b) => {
          const count = projects.filter((p) => b.match(p.status)).length;
          const active = bucket === b.key && statusFilter === "all";
          const Icon = statIcons[b.key as keyof typeof statIcons];
          return (
            <button
              key={b.key}
              type="button"
              aria-pressed={active}
              onClick={() => {
                setBucket(b.key);
                setStatusFilter("all");
              }}
              className={cn(
                "bg-card shadow-card flex items-center justify-between gap-4 rounded-xl border p-5 text-left transition",
                active ? "border-primary ring-primary/20 ring-2" : "hover:border-primary/40",
              )}
            >
              <div>
                <p className="text-muted-foreground text-sm">{b.label}</p>
                <p className="mt-1 text-3xl font-semibold tracking-tight tabular-nums">{count}</p>
              </div>
              <Icon
                className={cn("size-5", active ? "text-primary" : "text-muted-foreground")}
                aria-hidden
              />
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {STATUS_PILLS.map((s) => {
          const active = statusFilter === s && (s !== "all" || bucket === "all");
          return (
            <button
              key={s}
              type="button"
              aria-pressed={active}
              onClick={() => {
                setStatusFilter(s);
                if (s !== "all") setBucket("all");
              }}
              className={cn(
                "rounded-full border px-3 py-1 text-xs font-medium transition",
                active
                  ? "border-primary bg-primary text-primary-foreground"
                  : "bg-background text-muted-foreground hover:bg-accent",
              )}
            >
              {s === "all" ? "All statuses" : statusLabel(s)}
            </button>
          );
        })}
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={FolderKanban}
          title={projects.length === 0 ? "No projects yet" : "No projects in this filter"}
          description={
            projects.length === 0
              ? "Start a draft — you can keep editing until you submit it for review."
              : "Switch status filters or upload a new project."
          }
          action={
            projects.length === 0 ? (
              <Button asChild>
                <Link href="/projects/new">Create your first project</Link>
              </Button>
            ) : (
              <Button
                variant="outline"
                onClick={() => {
                  setBucket("all");
                  setStatusFilter("all");
                }}
              >
                Show all projects
              </Button>
            )
          }
        />
      ) : (
        <ul className="grid gap-4">
          {filtered.map((p) => {
            const isEditable = p.status === "draft" || p.status === "revision_required";
            const isLive = p.status === "published" || p.status === "featured";
            return (
              <li
                key={p.id}
                className="bg-card shadow-card hover:border-primary/40 flex flex-col gap-4 rounded-xl border p-4 transition sm:flex-row sm:items-center"
              >
                <div className="from-brand/90 to-accent-brand/70 relative h-24 w-full shrink-0 overflow-hidden rounded-lg bg-gradient-to-br sm:w-40">
                  {p.cover_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={p.cover_url} alt={p.title} className="size-full object-cover" />
                  ) : (
                    <div
                      aria-hidden
                      className="flex size-full items-center justify-center text-2xl font-bold text-white/90"
                    >
                      {p.title.slice(0, 1).toUpperCase()}
                    </div>
                  )}
                </div>

                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/projects/${p.id}`}
                      className="truncate text-base font-semibold hover:underline"
                    >
                      {p.title}
                    </Link>
                    <StatusBadge status={p.status} />
                  </div>
                  <p className="text-muted-foreground line-clamp-1 text-sm">{p.tagline}</p>
                  <div className="text-muted-foreground flex flex-wrap items-center gap-2 text-xs">
                    {p.department ? <Badge variant="secondary">{p.department.code}</Badge> : null}
                    {p.categories.slice(0, 2).map((c) => (
                      <Badge key={c.slug} variant="outline">
                        {c.name}
                      </Badge>
                    ))}
                    <span className="inline-flex items-center gap-1">
                      {p.kind === "team" ? (
                        <Users className="size-3" aria-hidden />
                      ) : (
                        <User className="size-3" aria-hidden />
                      )}
                      {p.kind === "team" ? "Team" : "Individual"}
                    </span>
                    <span>·</span>
                    <span className="text-foreground font-medium">Role: {p.myRoleLabel}</span>
                    <span>·</span>
                    <span>Updated {timeAgo(p.updated_at)}</span>
                  </div>
                </div>

                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  {isEditable ? (
                    <Button asChild size="sm" variant="outline">
                      <Link href={`/projects/${p.id}/edit`}>
                        <Edit3 className="size-3.5" aria-hidden />
                        {p.status === "revision_required" ? "Revise Draft" : "Edit Draft"}
                      </Link>
                    </Button>
                  ) : null}
                  {p.status === "revision_required" ? (
                    <Button asChild size="sm">
                      <Link href={`/projects/${p.id}`}>View Feedback</Link>
                    </Button>
                  ) : (
                    <Button asChild size="sm" variant={isEditable ? "default" : "outline"}>
                      <Link href={`/projects/${p.id}`}>
                        {p.status === "draft" ? "Continue Submission" : "View Project"}
                      </Link>
                    </Button>
                  )}
                  {isLive ? (
                    <Button asChild size="sm" variant="ghost">
                      <a href={`${siteUrl}/projects/${p.slug}`} target="_blank" rel="noreferrer">
                        <ExternalLink className="size-3.5" aria-hidden />
                        <span className="sr-only">Open public showcase</span>
                      </a>
                    </Button>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
