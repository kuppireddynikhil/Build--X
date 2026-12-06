"use client";

import type { ProjectDetail } from "@buildx/db/queries/projects";
import type { PortalComment } from "@buildx/db/queries/portal";
import { StatusBadge, statusLabel } from "@buildx/ui/blocks/status-badge";
import { Timeline } from "@buildx/ui/blocks/timeline";
import { Avatar, AvatarFallback, AvatarImage } from "@buildx/ui/components/misc";
import { Badge } from "@buildx/ui/components/badge";
import { Button } from "@buildx/ui/components/button";
import { toast } from "@buildx/ui/components/sonner";
import { cn } from "@buildx/ui/lib/utils";
import { formatDate, formatStudentTag, initials } from "@buildx/utils";
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Calendar,
  Code2,
  Edit3,
  ExternalLink,
  Eye,
  FileText,
  GitBranch,
  Layers,
  MessageSquare,
  PlayCircle,
  ShieldCheck,
  UserCheck,
  UserPlus,
  Users,
  Video,
} from "lucide-react";
import { useAction } from "next-safe-action/hooks";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useSyncExternalStore } from "react";
import { firstError } from "@/lib/action-errors";
import { toggleFollowAction } from "@/lib/actions/network";
import { FollowMemberButton } from "./follow-member-button";
import { ProjectComments } from "./project-comments";
import { ProjectGallery } from "./project-gallery";
import { SubmitProjectButton } from "./submit-button";
import { UpvoteButton } from "./upvote/upvote-button";

type StatusHistoryItem = {
  id: string;
  to_status: string;
  note: string | null;
  created_at: string;
};

type ReviewSummary = {
  id: string;
  decision: string;
  feedback: string | null;
  required_changes: unknown;
  total_score: number | null;
  created_at: string;
};

type TeamInviteItem = {
  id: string;
  email: string;
  invitee_name: string | null;
  role_label: string | null;
  status: string;
};

type ViewerProfile = {
  id: string;
  fullName: string | null;
  rollNumber: string | null;
  avatarUrl: string | null;
};

const TONE: Record<string, "default" | "success" | "warning" | "danger" | "info"> = {
  submitted: "info",
  under_review: "info",
  revision_required: "warning",
  approved: "success",
  published: "success",
  featured: "success",
  rejected: "danger",
};

const SAVED_EVENT = "buildx-saved-projects-change";

function useSavedProject(userId: string, projectId: string) {
  const storageKey = `buildx:saved:${userId}`;
  const isSaved = useSyncExternalStore(
    (onStoreChange) => {
      if (typeof window === "undefined") return () => {};
      const handler = () => onStoreChange();
      window.addEventListener("storage", handler);
      window.addEventListener(SAVED_EVENT, handler);
      return () => {
        window.removeEventListener("storage", handler);
        window.removeEventListener(SAVED_EVENT, handler);
      };
    },
    () => {
      if (typeof window === "undefined") return false;
      try {
        const raw = window.localStorage.getItem(storageKey);
        const list = raw ? (JSON.parse(raw) as string[]) : [];
        return Array.isArray(list) && list.includes(projectId);
      } catch {
        return false;
      }
    },
    () => false,
  );

  const toggle = () => {
    try {
      const raw = window.localStorage.getItem(storageKey);
      const list = raw ? (JSON.parse(raw) as string[]) : [];
      const set = new Set(Array.isArray(list) ? list : []);
      if (set.has(projectId)) {
        set.delete(projectId);
        toast.success("Removed from saved projects.");
      } else {
        set.add(projectId);
        toast.success("Project saved to your bookmarks.");
      }
      window.localStorage.setItem(storageKey, JSON.stringify([...set]));
      window.dispatchEvent(new Event(SAVED_EVENT));
    } catch {
      toast.error("Could not update saved state.");
    }
  };

  return [isSaved, toggle] as const;
}

function toEmbedVideoUrl(url: string | null | undefined) {
  if (!url) return null;
  const ytMatch = url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/)([\w-]+)/i);
  if (ytMatch?.[1]) return `https://www.youtube.com/embed/${ytMatch[1]}`;
  const loomMatch = url.match(/loom\.com\/share\/([\w-]+)/i);
  if (loomMatch?.[1]) return `https://www.loom.com/embed/${loomMatch[1]}`;
  return null;
}

export function ProjectDetailView({
  project,
  viewerId,
  viewerProfile,
  comments,
  history,
  latestReview,
  invites,
  followingIds,
  initialUpvoted,
  isMember,
  canEdit,
  canSubmit,
  academicYearLabel,
  reviewerName,
  projectFollowerCount,
}: {
  project: ProjectDetail;
  viewerId: string;
  viewerProfile: ViewerProfile;
  comments: PortalComment[];
  history: StatusHistoryItem[];
  latestReview: ReviewSummary | null;
  invites: TeamInviteItem[];
  followingIds: string[];
  initialUpvoted: boolean;
  isMember: boolean;
  canEdit: boolean;
  canSubmit: boolean;
  academicYearLabel: string;
  reviewerName: string | null;
  projectFollowerCount: number;
}) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<"overview" | "video" | "team">("overview");
  const [saved, toggleSaved] = useSavedProject(viewerId, project.id);

  const isPublished = project.status === "published" || project.status === "featured";
  const isVerified = isPublished || project.status === "approved";

  const leadMember =
    project.members.find((m) => m.role === "lead") ?? project.members[0] ?? null;
  const followTargetId = leadMember?.id ?? project.owner_id;
  const initialFollowingOwner = followingIds.includes(followTargetId);
  const [followingOwner, setFollowingOwner] = useState(initialFollowingOwner);
  const followAction = useAction(toggleFollowAction, {
    onSuccess: ({ data }) => {
      if (data) setFollowingOwner(data.following);
    },
    onError: ({ error }) => {
      setFollowingOwner(initialFollowingOwner);
      toast.error(firstError(error) ?? "Could not update follow status.");
    },
  });

  const followingSet = new Set(followingIds);
  const galleryImages = [
    ...(project.cover_url ? [{ url: project.cover_url, alt: project.title }] : []),
    ...project.media
      .filter((m) => m.kind === "image" && m.url !== project.cover_url)
      .map((m) => ({ url: m.url, alt: m.alt })),
  ];
  const categoryTags = project.tags.filter((t) => t.kind === "category" || t.kind === "domain");
  const commentCount = comments.reduce((acc, c) => acc + 1 + c.replies.length, 0);
  const creatorIds = [
    ...new Set([project.owner_id, ...project.members.map((m) => m.id)]),
  ];

  const uploadedDate = project.published_at ?? project.submitted_at ?? project.created_at;
  const readinessText = isVerified
    ? latestReview?.total_score
      ? `${Math.round(latestReview.total_score)}% Verified`
      : "100% Verified"
    : statusLabel(project.status);
  const verifiedByText = isVerified
    ? reviewerName || "Build-X Admin Review Panel"
    : project.status === "under_review" || project.status === "submitted"
      ? reviewerName || "Pending Admin Review"
      : "Not yet submitted";

  const isDirectVideo = !!project.video_url && /\.(mp4|webm)(\?|$)/i.test(project.video_url);
  const embedVideoUrl = toEmbedVideoUrl(project.video_url);

  const handleWatchDemo = () => {
    setActiveTab("video");
    document.getElementById("project-tabs")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const handleInspectTeam = () => {
    setActiveTab("team");
    document.getElementById("project-tabs")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const handleJumpComments = () => {
    document.getElementById("discussion")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <div className="mx-auto grid w-full max-w-6xl gap-6 pb-8">
      {/* Top navigation bar matching reference screenshot */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-wrap items-center gap-2 text-xs sm:text-sm">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => router.back()}
            className="border-border bg-card h-8 rounded-full px-3 text-xs font-medium shadow-2xs"
          >
            <ArrowLeft className="size-3.5" aria-hidden />
            Back
          </Button>
          <nav aria-label="Breadcrumb" className="text-muted-foreground flex min-w-0 items-center gap-1.5">
            <span>/</span>
            <Link
              href={isPublished ? "/explore" : "/projects"}
              className="hover:text-foreground transition-colors"
            >
              Projects
            </Link>
            {project.department ? (
              <>
                <span>/</span>
                <span className="font-medium">{project.department.code}</span>
              </>
            ) : null}
            <span>/</span>
            <span className="text-foreground truncate font-semibold">{project.title}</span>
          </nav>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {canEdit ? (
            <Button asChild size="sm" variant="outline" className="h-8 rounded-lg">
              <Link href={`/projects/${project.id}/edit`}>
                <Edit3 className="size-3.5" aria-hidden /> Edit draft
              </Link>
            </Button>
          ) : null}
          {canSubmit ? (
            <SubmitProjectButton
              projectId={project.id}
              resubmit={project.status === "revision_required"}
            />
          ) : null}
          <Link
            href={`/guidance?project=${encodeURIComponent(project.id)}`}
            className="text-accent-brand inline-flex items-center gap-1 text-xs font-semibold hover:underline sm:text-sm"
          >
            Request Admin Guidance for Similar Build
            <ArrowRight className="size-3.5" aria-hidden />
          </Link>
        </div>
      </div>

      {/* Reviewer revision notice if revision required */}
      {project.status === "revision_required" && latestReview && isMember ? (
        <div className="border-warning/50 bg-warning/5 rounded-2xl border p-5">
          <h2 className="text-sm font-semibold">Revision requested by reviewer</h2>
          {latestReview.feedback ? (
            <p className="text-muted-foreground mt-1.5 text-sm whitespace-pre-line">
              {latestReview.feedback}
            </p>
          ) : null}
          {Array.isArray(latestReview.required_changes) && latestReview.required_changes.length ? (
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
              {(latestReview.required_changes as string[]).map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      {/* Top Two-Column Hero: Gallery Left, Verification & Action Card Right */}
      <div className="grid items-start gap-6 lg:grid-cols-12">
        <div className="min-w-0 lg:col-span-7">
          <ProjectGallery
            title={project.title}
            images={galleryImages}
            videoUrl={project.video_url}
            isVerified={isVerified}
            statusText={statusLabel(project.status)}
            onWatchDemo={handleWatchDemo}
          />
        </div>

        <div className="bg-card border-border flex min-w-0 flex-col gap-5 rounded-2xl border p-5 shadow-xs sm:p-6 lg:col-span-5">
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              {project.department ? (
                <span className="bg-accent-brand/10 text-accent-brand rounded-md px-2.5 py-0.5 text-xs font-semibold">
                  {project.department.code}
                </span>
              ) : null}
              {categoryTags.map((t) => (
                <span
                  key={t.slug}
                  className="bg-muted text-muted-foreground rounded-md px-2.5 py-0.5 text-xs font-medium"
                >
                  {t.name}
                </span>
              ))}
              <span className="bg-muted text-muted-foreground rounded-md px-2.5 py-0.5 text-xs font-medium">
                {project.kind === "team"
                  ? `Team (${Math.max(project.members.length, 1)})`
                  : "Individual"}
              </span>
            </div>

            <h1 className="text-foreground text-2xl font-bold tracking-tight sm:text-3xl">
              {project.title}
            </h1>
            <p className="text-muted-foreground text-sm leading-relaxed">{project.tagline}</p>
          </div>

          <div className="grid gap-2.5">
            <div className="grid grid-cols-2 gap-2.5">
              <div className="border-border/70 bg-muted/40 rounded-xl border p-3.5">
                <p className="text-muted-foreground flex items-center gap-1.5 text-xs">
                  <Calendar className="size-3.5" aria-hidden />
                  Uploaded
                </p>
                <p className="text-foreground mt-1 text-sm font-semibold">
                  {formatDate(uploadedDate, "medium")}
                </p>
              </div>
              <div className="border-border/70 bg-muted/40 rounded-xl border p-3.5">
                <p className="text-muted-foreground flex items-center gap-1.5 text-xs">
                  <ShieldCheck className="size-3.5" aria-hidden />
                  Readiness
                </p>
                <p
                  className={cn(
                    "mt-1 text-sm font-semibold",
                    isVerified ? "text-success" : "text-foreground",
                  )}
                >
                  {readinessText}
                </p>
              </div>
            </div>

            <div className="border-border/70 bg-muted/40 rounded-xl border p-3.5">
              <p className="text-muted-foreground text-xs">
                {isVerified ? "Verified By" : "Verification Status"}
              </p>
              <p className="text-foreground mt-1 text-sm font-semibold">{verifiedByText}</p>
            </div>
          </div>

          {/* Interactive Action Stats Row: Upvote, Comments, Save, Follow */}
          <div className="grid grid-cols-4 gap-2">
            <UpvoteButton
              projectId={project.id}
              initialCount={project.upvote_count}
              initialUpvoted={initialUpvoted}
              variantStyle="heartTile"
              disabled={!isPublished}
              className="w-full"
            />

            <Button
              type="button"
              variant="outline"
              onClick={handleJumpComments}
              className="border-border/80 bg-background h-10 w-full rounded-xl px-2 text-xs font-medium tabular-nums sm:text-sm"
            >
              <MessageSquare className="text-muted-foreground size-4 shrink-0" aria-hidden />
              <span>{commentCount}</span>
            </Button>

            <Button
              type="button"
              variant="outline"
              aria-pressed={saved}
              onClick={toggleSaved}
              className={cn(
                "border-border/80 bg-background h-10 w-full rounded-xl px-2 text-xs font-medium transition-colors sm:text-sm",
                saved &&
                  "border-accent-brand/40 bg-accent-brand/10 text-accent-brand hover:bg-accent-brand/15",
              )}
            >
              <Bookmark className={cn("size-4 shrink-0", saved && "fill-current")} aria-hidden />
              <span>{saved ? "Saved" : "Save"}</span>
            </Button>

            {followTargetId !== viewerId ? (
              <Button
                type="button"
                variant="outline"
                disabled={followAction.isPending}
                aria-pressed={followingOwner}
                onClick={() => {
                  setFollowingOwner((prev) => !prev);
                  followAction.execute({ targetUserId: followTargetId });
                }}
                className={cn(
                  "border-border/80 bg-background h-10 w-full rounded-xl px-2 text-xs font-medium sm:text-sm",
                  followingOwner && "bg-secondary text-secondary-foreground",
                )}
              >
                {followingOwner ? (
                  <>
                    <UserCheck className="size-4 shrink-0" aria-hidden />
                    <span>Following</span>
                  </>
                ) : (
                  <>
                    <UserPlus className="size-4 shrink-0" aria-hidden />
                    <span>Follow</span>
                  </>
                )}
              </Button>
            ) : (
              <Button
                type="button"
                variant="outline"
                onClick={handleInspectTeam}
                className="border-border/80 bg-background h-10 w-full rounded-xl px-2 text-xs font-medium sm:text-sm"
              >
                <Users className="size-4 shrink-0" aria-hidden />
                <span>Team</span>
              </Button>
            )}
          </div>

          {/* Primary CTA Buttons */}
          <div className="grid grid-cols-2 gap-3">
            {project.repo_url ? (
              <Button
                asChild
                className="bg-primary text-primary-foreground hover:bg-primary/90 h-11 rounded-xl font-semibold"
              >
                <a href={project.repo_url} target="_blank" rel="noopener noreferrer">
                  <GitBranch className="size-4" aria-hidden />
                  Source Code
                </a>
              </Button>
            ) : (
              <Button disabled className="h-11 rounded-xl font-semibold">
                <GitBranch className="size-4" aria-hidden />
                Source Code
              </Button>
            )}

            {project.demo_url ? (
              <Button
                asChild
                className="bg-accent-brand hover:bg-accent-brand/90 h-11 rounded-xl font-semibold text-white"
              >
                <a href={project.demo_url} target="_blank" rel="noopener noreferrer">
                  <ExternalLink className="size-4" aria-hidden />
                  Live Demo
                </a>
              </Button>
            ) : (
              <Button
                type="button"
                onClick={handleWatchDemo}
                className="bg-accent-brand hover:bg-accent-brand/90 h-11 rounded-xl font-semibold text-white"
              >
                <Video className="size-4" aria-hidden />
                {project.video_url ? "Watch Demo" : "No Live Demo"}
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* Middle Tabbed Details Card */}
      <div id="project-tabs" className="bg-card border-border rounded-2xl border shadow-xs">
        <div
          role="tablist"
          aria-label="Project details sections"
          className="border-border flex items-center gap-6 overflow-x-auto border-b px-6"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "overview"}
            onClick={() => setActiveTab("overview")}
            className={cn(
              "inline-flex shrink-0 items-center gap-2 border-b-2 py-4 text-sm font-medium transition-colors",
              activeTab === "overview"
                ? "border-accent-brand text-accent-brand font-semibold"
                : "text-muted-foreground hover:text-foreground border-transparent",
            )}
          >
            <FileText className="size-4" aria-hidden />
            Project Overview &amp; Architecture
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "video"}
            onClick={() => setActiveTab("video")}
            className={cn(
              "inline-flex shrink-0 items-center gap-2 border-b-2 py-4 text-sm font-medium transition-colors",
              activeTab === "video"
                ? "border-accent-brand text-accent-brand font-semibold"
                : "text-muted-foreground hover:text-foreground border-transparent",
            )}
          >
            <Video className="size-4" aria-hidden />
            Interactive Demo Video
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "team"}
            onClick={() => setActiveTab("team")}
            className={cn(
              "inline-flex shrink-0 items-center gap-2 border-b-2 py-4 text-sm font-medium transition-colors",
              activeTab === "team"
                ? "border-accent-brand text-accent-brand font-semibold"
                : "text-muted-foreground hover:text-foreground border-transparent",
            )}
          >
            <Users className="size-4" aria-hidden />
            Team Members ({project.members.length})
          </button>
        </div>

        {activeTab === "overview" ? (
          <div className="grid gap-6 p-6 lg:grid-cols-12">
            <div className="space-y-6 lg:col-span-8">
              <div className="space-y-2">
                <h2 className="text-foreground text-base font-bold">Problem Statement</h2>
                <p className="text-muted-foreground text-sm leading-relaxed whitespace-pre-line">
                  {project.problem?.trim() ||
                    "Problem statement details have not been added yet for this submission."}
                </p>
              </div>

              <div className="space-y-2">
                <h2 className="text-foreground text-base font-bold">
                  Technical Abstract &amp; Solution
                </h2>
                <p className="text-muted-foreground text-sm leading-relaxed whitespace-pre-line">
                  {project.solution?.trim() || project.tagline}
                </p>
                {project.impact?.trim() ? (
                  <div className="pt-2">
                    <h3 className="text-foreground text-sm font-semibold">Impact &amp; Outcomes</h3>
                    <p className="text-muted-foreground mt-1 text-sm leading-relaxed whitespace-pre-line">
                      {project.impact}
                    </p>
                  </div>
                ) : null}
              </div>

              {project.techs.length ? (
                <div className="space-y-2.5">
                  <h2 className="text-foreground text-base font-bold">Technologies &amp; Stack</h2>
                  <div className="flex flex-wrap gap-2">
                    {project.techs.map((tech) => (
                      <span
                        key={tech}
                        className="border-accent-brand/20 bg-accent-brand/10 text-accent-brand inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold"
                      >
                        <Code2 className="size-3.5" aria-hidden />
                        {tech}
                      </span>
                    ))}
                  </div>
                </div>
              ) : null}

              {project.links.length ? (
                <div className="space-y-2.5">
                  <h2 className="text-foreground text-base font-bold">Additional Resources</h2>
                  <div className="flex flex-wrap gap-2">
                    {project.links.map((l) => (
                      <Button key={l.id} asChild variant="outline" size="sm" className="rounded-xl">
                        <a href={l.url} target="_blank" rel="noopener noreferrer">
                          {l.label} <ExternalLink className="size-3.5" aria-hidden />
                        </a>
                      </Button>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>

            <div className="space-y-4 lg:col-span-4">
              <div className="border-border/80 bg-background rounded-xl border p-4">
                <h3 className="text-foreground text-sm font-bold">
                  Repository &amp; Verification Metrics
                </h3>
                <dl className="mt-3 space-y-2.5 text-sm">
                  <div className="flex items-center justify-between">
                    <dt className="text-muted-foreground">Project Upvotes</dt>
                    <dd className="text-foreground inline-flex items-center gap-1.5 font-semibold tabular-nums">
                      <Eye className="text-muted-foreground size-3.5" aria-hidden />
                      {project.upvote_count}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between">
                    <dt className="text-muted-foreground">Creator Followers</dt>
                    <dd className="text-foreground font-semibold tabular-nums">
                      {projectFollowerCount}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between">
                    <dt className="text-muted-foreground">Academic Year</dt>
                    <dd className="text-foreground font-semibold">{academicYearLabel}</dd>
                  </div>
                </dl>
              </div>

              <div className="border-accent-brand/20 bg-accent-brand/5 rounded-xl border p-4">
                <div className="text-accent-brand flex items-center gap-2 text-sm font-bold">
                  <Layers className="size-4" aria-hidden />
                  Team Attribution
                </div>
                <p className="text-muted-foreground mt-2 text-xs leading-relaxed">
                  Built collaboratively by {project.members.length} verified student contributor(s).
                  Switch to the Team Members tab to follow individual creators.
                </p>
                <button
                  type="button"
                  onClick={handleInspectTeam}
                  className="text-accent-brand mt-3 inline-flex items-center gap-1 text-xs font-semibold hover:underline"
                >
                  Inspect Team Profiles
                  <ArrowRight className="size-3.5" aria-hidden />
                </button>
              </div>

              {isMember && history.length ? (
                <div className="border-border/80 bg-background rounded-xl border p-4">
                  <h3 className="text-foreground mb-3 text-sm font-bold">Status History</h3>
                  <Timeline
                    items={history.map((h) => ({
                      id: h.id,
                      title: statusLabel(h.to_status),
                      description: h.note ?? undefined,
                      at: h.created_at,
                      tone: TONE[h.to_status] ?? "default",
                    }))}
                  />
                </div>
              ) : null}
            </div>
          </div>
        ) : null}

        {activeTab === "video" ? (
          <div className="grid gap-4 p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <PlayCircle className="text-accent-brand size-5" aria-hidden />
                <h2 className="text-foreground text-base font-bold">Interactive Demo Video</h2>
              </div>
              {project.video_url ? (
                <Button asChild variant="outline" size="sm" className="rounded-xl">
                  <a href={project.video_url} target="_blank" rel="noopener noreferrer">
                    Open Video in New Tab <ExternalLink className="size-3.5" aria-hidden />
                  </a>
                </Button>
              ) : null}
            </div>

            {isDirectVideo && project.video_url ? (
              <video
                controls
                preload="metadata"
                className="aspect-video w-full rounded-xl bg-black"
                src={project.video_url}
              >
                Your browser does not support video playback.
              </video>
            ) : embedVideoUrl ? (
              <iframe
                src={embedVideoUrl}
                title={`${project.title} demo video`}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                className="aspect-video w-full rounded-xl border-0 bg-black"
              />
            ) : project.video_url ? (
              <div className="border-border bg-muted/30 flex flex-col items-center justify-center rounded-xl border border-dashed p-10 text-center">
                <Video className="text-accent-brand mb-3 size-8" aria-hidden />
                <p className="text-sm font-semibold">External Demo Recording Available</p>
                <p className="text-muted-foreground mt-1 max-w-md text-xs">
                  This project links to an external demo video walkthrough.
                </p>
                <Button asChild className="bg-accent-brand hover:bg-accent-brand/90 mt-4 rounded-xl text-white">
                  <a href={project.video_url} target="_blank" rel="noopener noreferrer">
                    Launch Demo Video <ExternalLink className="size-3.5" aria-hidden />
                  </a>
                </Button>
              </div>
            ) : (
              <div className="border-border bg-muted/30 flex flex-col items-center justify-center rounded-xl border border-dashed p-10 text-center">
                <Video className="text-muted-foreground mb-3 size-8" aria-hidden />
                <p className="text-sm font-semibold">No Demo Video Uploaded Yet</p>
                <p className="text-muted-foreground mt-1 max-w-md text-xs">
                  You can inspect the screenshots above or open the repository / live deployment links.
                </p>
              </div>
            )}
          </div>
        ) : null}

        {activeTab === "team" ? (
          <div className="grid gap-4 p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-foreground text-base font-bold">
                  Project Team &amp; Contributors ({project.members.length})
                </h2>
                <p className="text-muted-foreground text-xs">
                  Follow student builders to stay updated on their campus projects.
                </p>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              {project.members.map((m) => (
                <div
                  key={m.id}
                  className="border-border/80 bg-background flex items-center justify-between gap-3 rounded-xl border p-4"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <Avatar className="size-10 shrink-0">
                      {m.avatarUrl ? <AvatarImage src={m.avatarUrl} alt="" /> : null}
                      <AvatarFallback className="text-xs">{initials(m.name)}</AvatarFallback>
                    </Avatar>
                    <div className="min-w-0">
                      <p className="text-foreground truncate text-sm font-semibold">{m.name}</p>
                      <p className="text-muted-foreground truncate text-xs">
                        {m.rollNumber ? formatStudentTag(m.name, m.rollNumber) : null}
                        {m.rollNumber ? " · " : ""}
                        {m.roleLabel ?? (m.role === "lead" ? "Team Lead" : "Team Member")}
                        {m.department ? ` · ${m.department.code}` : ""}
                      </p>
                    </div>
                  </div>
                  {m.id !== viewerId ? (
                    <FollowMemberButton
                      targetUserId={m.id}
                      initialFollowing={followingSet.has(m.id)}
                    />
                  ) : (
                    <Badge variant="outline" className="shrink-0 text-[10px]">
                      You
                    </Badge>
                  )}
                </div>
              ))}
            </div>

            {invites.length ? (
              <div className="border-border/80 mt-2 rounded-xl border p-4">
                <h3 className="mb-2.5 text-sm font-semibold">Pending &amp; Sent Team Invitations</h3>
                <ul className="grid gap-2 text-xs sm:grid-cols-2">
                  {invites.map((inv) => (
                    <li
                      key={inv.id}
                      className="flex items-center justify-between gap-2 rounded-lg border p-2.5"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium">{inv.invitee_name || inv.email}</p>
                        <p className="text-muted-foreground truncate">
                          {inv.role_label || "Team Member"} · {inv.email}
                        </p>
                      </div>
                      <StatusBadge status={inv.status} />
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      {/* Bottom Project Discussion Section */}
      <ProjectComments
        projectId={project.id}
        viewerId={viewerId}
        viewerProfile={viewerProfile}
        creatorIds={creatorIds}
        comments={comments}
      />
    </div>
  );
}
