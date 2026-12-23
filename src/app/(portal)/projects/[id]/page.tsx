"use client";

import { ConfirmDialog } from "@/components/blocks/confirm-dialog";
import { EmptyState } from "@/components/blocks/states";
import { statusLabel } from "@/components/blocks/status-badge";
import { Timeline } from "@/components/blocks/timeline";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/misc";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/input";
import { toast } from "@/components/ui/sonner";
import { useStudentStore } from "@/lib/student-store";
import type { StudentComment } from "@/lib/types";
import {
  cn,
  formatDate,
  formatStudentTag,
  initials,
  isProjectEditableStatus,
  timeAgo,
  toEmbedVideoUrl,
} from "@/lib/utils";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpDown,
  Bookmark,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Code2,
  Edit3,
  Expand,
  ExternalLink,
  Eye,
  FileText,
  FolderKanban,
  GitBranch,
  Heart,
  Info,
  Layers,
  Mail,
  MessageSquare,
  PlayCircle,
  Reply,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  Trophy,
  UserCheck,
  UserPlus,
  Users,
  Video,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { use, useMemo, useState } from "react";

const TONE: Record<string, "default" | "success" | "warning" | "danger" | "info"> = {
  submitted: "info",
  under_review: "info",
  in_progress: "info",
  unverified: "warning",
  revision_required: "warning",
  approved: "success",
  published: "success",
  featured: "success",
  rejected: "danger",
};

function CommentNode({
  comment,
  projectId,
  viewerId,
  creatorIds,
  isReply = false,
}: {
  comment: StudentComment;
  projectId: string;
  viewerId: string;
  creatorIds: string[];
  isReply?: boolean;
}) {
  const { actions } = useStudentStore();
  const [replyOpen, setReplyOpen] = useState(false);
  const [replyBody, setReplyBody] = useState("");

  const authorTag = formatStudentTag(comment.author.name, comment.author.rollNumber);
  const isCreator = creatorIds.includes(comment.author.id);
  const isMine = comment.author.id === viewerId;
  const authorHref = isMine ? "/profile" : `/profile/${comment.author.id}`;

  return (
    <div className={cn("grid gap-3", isReply && "border-border/70 border-l-2 pl-4")}>
      <div className="flex items-start gap-3">
        <Link href={authorHref} className="shrink-0">
          <Avatar className="size-9 shrink-0">
            {comment.author.avatarUrl ? (
              <AvatarImage src={comment.author.avatarUrl} alt={comment.author.name} />
            ) : null}
            <AvatarFallback className="text-xs">{initials(comment.author.name)}</AvatarFallback>
          </Avatar>
        </Link>
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <Link href={authorHref} className="text-foreground hover:text-accent-brand font-semibold hover:underline">
              {authorTag}
            </Link>
            {isCreator ? (
              <span className="bg-accent-brand/10 text-accent-brand rounded-md px-2 py-0.5 text-[11px] font-semibold">
                Project Creator
              </span>
            ) : comment.author.departmentCode ? (
              <Badge variant="secondary" className="px-1.5 py-0 text-[10px]">
                {comment.author.departmentCode}
              </Badge>
            ) : null}
            <span className="text-muted-foreground">{timeAgo(comment.createdAt)}</span>
          </div>
          <p className="text-foreground/90 text-sm leading-relaxed whitespace-pre-line">
            {comment.body}
          </p>
          <div className="flex flex-wrap items-center gap-4 pt-1">
            <button
              type="button"
              onClick={() => actions.toggleCommentLike(projectId, comment.id)}
              aria-pressed={comment.likedByMe}
              className={cn(
                "inline-flex items-center gap-1.5 text-xs font-medium transition-colors",
                comment.likedByMe ? "text-danger" : "text-muted-foreground hover:text-foreground",
              )}
            >
              <Heart className={cn("size-3.5", comment.likedByMe && "fill-current")} aria-hidden />
              <span>{comment.likeCount}</span>
            </button>

            {!isReply ? (
              <button
                type="button"
                onClick={() => setReplyOpen((o) => !o)}
                className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-xs font-medium"
              >
                <Reply className="size-3.5" aria-hidden />
                Reply
              </button>
            ) : null}

            {isMine ? (
              <ConfirmDialog
                trigger={
                  <button
                    type="button"
                    className="text-muted-foreground hover:text-danger inline-flex items-center gap-1 text-xs font-medium"
                  >
                    <Trash2 className="size-3.5" aria-hidden />
                    Delete
                  </button>
                }
                title="Delete comment?"
                description="This removes your comment from the discussion."
                confirmLabel="Delete"
                onConfirm={() => {
                  actions.deleteComment(projectId, comment.id);
                  toast.success("Comment deleted.");
                }}
              />
            ) : null}
          </div>

          {replyOpen ? (
            <form
              className="mt-2 grid gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (!replyBody.trim()) return;
                actions.addComment(projectId, replyBody, comment.id);
                setReplyBody("");
                setReplyOpen(false);
                toast.success("Reply posted.");
              }}
            >
              <Textarea
                rows={2}
                maxLength={2000}
                value={replyBody}
                onChange={(e) => setReplyBody(e.target.value)}
                placeholder={`Reply to ${authorTag}…`}
              />
              <div className="flex justify-end gap-2">
                <Button type="button" variant="ghost" size="sm" onClick={() => setReplyOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" size="sm" disabled={!replyBody.trim()}>
                  Post reply
                </Button>
              </div>
            </form>
          ) : null}
        </div>
      </div>

      {comment.replies.length ? (
        <div className="ml-8 grid gap-3 pt-1">
          {comment.replies.map((r) => (
            <CommentNode
              key={r.id}
              comment={r}
              projectId={projectId}
              viewerId={viewerId}
              creatorIds={creatorIds}
              isReply
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}

export default function ProjectDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const { state, actions } = useStudentStore();

  const [selectedSlide, setSelectedSlide] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<
    "overview" | "video" | "team" | "achievements"
  >("overview");
  const [commentBody, setCommentBody] = useState("");
  const [sortBy, setSortBy] = useState<"top" | "newest">("top");

  const project = state.projects.find((p) => p.id === id);

  const comments = useMemo(
    () => (project ? (state.commentsByProject[project.id] ?? []) : []),
    [project, state.commentsByProject],
  );

  const sortedComments = useMemo(() => {
    const list = [...comments];
    if (sortBy === "top") {
      list.sort(
        (a, b) =>
          b.likeCount - a.likeCount ||
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      );
    } else {
      list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    }
    return list;
  }, [comments, sortBy]);

  if (!project) {
    return (
      <EmptyState
        icon={FolderKanban}
        title="Project not found"
        description="This project could not be loaded."
        action={
          <Button asChild>
            <Link href="/explore">Browse Explore Projects</Link>
          </Button>
        }
      />
    );
  }

  const isPublished = project.status === "published" || project.status === "featured";
  const isVerified = isPublished || project.status === "approved";
  const isMember =
    project.ownerId === state.viewer.id ||
    project.members.some((m) => m.id === state.viewer.id);
  const canEdit = isMember && isProjectEditableStatus(project.status);
  const canDelete = project.ownerId === state.viewer.id && isProjectEditableStatus(project.status);
  const canSubmit =
    isMember && (project.status === "draft" || project.status === "revision_required");

  const images = (() => {
    const raw = project.images.length
      ? project.images
      : project.coverUrl
        ? [{ url: project.coverUrl, alt: project.title }]
        : [];
    if (!project.coverUrl) return raw;
    const rest = raw.filter((img) => img.url !== project.coverUrl);
    return [{ url: project.coverUrl, alt: `${project.title} cover photo` }, ...rest];
  })();
  const safeSlide = Math.min(selectedSlide, Math.max(0, images.length - 1));
  const currentImg = images[safeSlide];

  const leadMember = project.members.find((m) => m.role === "lead") ?? project.members[0] ?? null;
  const followTargetId = leadMember?.id ?? project.ownerId;
  const leadPeer = state.peers.find((p) => p.id === followTargetId);
  const isFollowingLead = leadPeer?.isFollowing ?? false;
  const isSaved = state.savedProjectIds.includes(project.id);

  const commentCount = comments.reduce((acc, c) => acc + 1 + c.replies.length, 0);
  const creatorIds = [...new Set([project.ownerId, ...project.members.map((m) => m.id)])];
  const viewerTag = formatStudentTag(state.viewer.fullName, state.viewer.rollNumber);

  const uploadedDate = project.publishedAt ?? project.submittedAt ?? project.createdAt;
  const readinessText = isVerified
    ? project.readinessScore
      ? `${project.readinessScore}% Verified`
      : "100% Verified"
    : statusLabel(project.status);
  const verifiedByText = isVerified
    ? project.verifiedBy || "Build-X Admin Review Panel"
    : project.status === "in_progress" ||
        project.status === "under_review" ||
        project.status === "submitted"
      ? "In Admin Review"
      : project.status === "revision_required"
        ? "Revision Required by Admin"
        : project.status === "unverified" || project.status === "rejected"
          ? "Unverified — Awaiting Admin Review"
          : "Draft";

  const isDirectVideo = !!project.videoUrl && /\.(mp4|webm)(\?|$)/i.test(project.videoUrl);
  const embedVideoUrl = toEmbedVideoUrl(project.videoUrl);

  return (
    <div className="mx-auto grid w-full max-w-6xl gap-6 pb-8">
      {/* Top Bar */}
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
            <span>/</span>
            <span className="font-medium">{project.departmentCode}</span>
            <span>/</span>
            <span className="text-foreground truncate font-semibold">{project.title}</span>
          </nav>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {canEdit ? (
            <Button asChild size="sm" variant="outline" className="h-8 rounded-lg">
              <Link href={`/projects/${project.id}/edit`}>
                <Edit3 className="size-3.5" aria-hidden /> Edit Project
              </Link>
            </Button>
          ) : null}
          {canDelete ? (
            <ConfirmDialog
              title={`Delete "${project.title}"?`}
              description="This permanently deletes the project from Supabase and removes its uploaded cover and showcase images from Cloudflare R2. This action cannot be undone."
              confirmLabel="Delete Project"
              onConfirm={async () => {
                const res = await actions.deleteProject(project.id);
                if (res.ok) {
                  toast.success(`"${project.title}" deleted permanently.`);
                  router.push("/projects");
                } else {
                  toast.error(res.error ?? "Unable to delete project.");
                }
              }}
              trigger={
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="text-destructive border-destructive/30 hover:bg-destructive/10 hover:text-destructive h-8 rounded-lg"
                >
                  <Trash2 className="size-3.5" aria-hidden /> Delete
                </Button>
              }
            />
          ) : null}
          {canSubmit ? (
            <Button
              type="button"
              size="sm"
              onClick={() => {
                actions.submitProject(project.id);
                toast.success(`"${project.title}" uploaded to Unverified projects.`);
              }}
            >
              Upload Project
            </Button>
          ) : null}
          <Link
            href="/projects/new?mode=guidance"
            className="text-accent-brand inline-flex items-center gap-1 text-xs font-semibold hover:underline sm:text-sm"
          >
            Request Admin Guidance for Similar Build
            <ArrowRight className="size-3.5" aria-hidden />
          </Link>
        </div>
      </div>

      {/* Reviewer revision notice */}
      {project.status === "revision_required" && project.latestReview && isMember ? (
        <div className="border-warning/50 bg-warning/5 rounded-2xl border p-5">
          <h2 className="text-sm font-semibold">Revision requested by reviewer</h2>
          <p className="text-muted-foreground mt-1.5 text-sm whitespace-pre-line">
            {project.latestReview.feedback}
          </p>
          {project.latestReview.requiredChanges.length ? (
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
              {project.latestReview.requiredChanges.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      {/* Hero Split */}
      <div className="grid items-start gap-6 lg:grid-cols-12">
        {/* Left Gallery Showcase — Flipkart/Amazon-style thumbnail column beside main viewer */}
        <div className="bg-card border-border min-w-0 rounded-2xl border p-3 shadow-xs sm:p-4 lg:col-span-7">
          <div className="flex flex-col-reverse gap-3 md:flex-row">
            {/* Vertical thumbnail strip beside the cover preview (horizontal on mobile) */}
            <div className="flex shrink-0 flex-row items-center gap-2 overflow-x-auto pb-1 md:w-24 md:flex-col md:items-stretch md:overflow-x-visible md:pb-0">
              {images.length > 0 ? (
                <div className="bg-muted text-muted-foreground hidden rounded-lg px-2 py-1 text-center text-[11px] font-semibold tabular-nums md:block">
                  {images.length} {images.length === 1 ? "Photo" : "Photos"}
                </div>
              ) : null}

              {images.map((img, i) => (
                <button
                  key={`${img.url}-${i}`}
                  type="button"
                  onClick={() => setSelectedSlide(i)}
                  onMouseEnter={() => setSelectedSlide(i)}
                  aria-label={`View image ${i + 1} of ${images.length}${i === 0 ? " (Cover photo)" : ""}`}
                  aria-current={i === safeSlide ? "true" : undefined}
                  className={cn(
                    "relative h-14 w-20 shrink-0 overflow-hidden rounded-xl border-2 transition md:h-16 md:w-full",
                    i === safeSlide
                      ? "border-accent-brand ring-accent-brand/25 ring-2"
                      : "border-border opacity-75 hover:opacity-100",
                  )}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={img.url} alt="" className="size-full object-cover" />
                  {i === 0 ? (
                    <span className="bg-background/90 text-foreground absolute bottom-1 left-1 rounded px-1 py-0.5 text-[9px] font-semibold shadow-2xs">
                      Cover
                    </span>
                  ) : null}
                </button>
              ))}

              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setActiveTab("video");
                  document
                    .getElementById("project-tabs")
                    ?.scrollIntoView({ behavior: "smooth", block: "start" });
                }}
                className="border-accent-brand/30 bg-accent-brand/10 text-accent-brand hover:bg-accent-brand/15 hover:text-accent-brand h-14 shrink-0 flex-col gap-1 rounded-xl px-3 text-[11px] font-semibold md:mt-auto md:h-auto md:w-full md:py-2.5"
              >
                <Video className="size-4" aria-hidden />
                <span>Demo Video</span>
              </Button>
            </div>

            {/* Main Selected Showcase Frame */}
            <div className="relative aspect-[16/9] min-w-0 flex-1 overflow-hidden rounded-xl bg-slate-950">
              {currentImg ? (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={currentImg.url}
                    alt={currentImg.alt || project.title}
                    className="size-full object-cover"
                  />
                  {images.length > 0 ? (
                    <span className="absolute bottom-3 left-3 rounded-lg bg-black/65 px-2.5 py-1 text-xs font-medium text-white tabular-nums backdrop-blur-xs">
                      {safeSlide + 1} / {images.length}
                      {safeSlide === 0 ? " · Cover" : ""}
                    </span>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => setLightboxOpen(true)}
                    className="absolute right-3 bottom-3 inline-flex items-center gap-1.5 rounded-lg bg-black/65 px-2.5 py-1.5 text-xs font-medium text-white backdrop-blur-xs transition hover:bg-black/80"
                  >
                    <Expand className="size-3.5" aria-hidden />
                    <span className="hidden sm:inline">Full view</span>
                  </button>
                </>
              ) : (
                <div className="from-hero-from via-hero-via to-hero-to flex size-full flex-col items-center justify-center bg-gradient-to-br p-6 text-center text-white">
                  <Sparkles className="mb-2 size-8 text-white/80" aria-hidden />
                  <p className="text-lg font-semibold">{project.title}</p>
                </div>
              )}

              <div className="pointer-events-none absolute top-3 left-3">
                {isVerified ? (
                  <span className="bg-success inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold text-white shadow-sm">
                    <ShieldCheck className="size-3.5" aria-hidden />
                    Admin Verified
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-black/70 px-3 py-1 text-xs font-semibold text-white">
                    {statusLabel(project.status)}
                  </span>
                )}
              </div>

              {images.length > 1 ? (
                <>
                  <button
                    type="button"
                    aria-label="Previous image"
                    onClick={() => setSelectedSlide((i) => (i - 1 + images.length) % images.length)}
                    className="absolute top-1/2 left-3 flex size-8 -translate-y-1/2 items-center justify-center rounded-full bg-black/60 text-white shadow-sm backdrop-blur-xs transition hover:bg-black/80"
                  >
                    <ChevronLeft className="size-4" aria-hidden />
                  </button>
                  <button
                    type="button"
                    aria-label="Next image"
                    onClick={() => setSelectedSlide((i) => (i + 1) % images.length)}
                    className="absolute top-1/2 right-3 flex size-8 -translate-y-1/2 items-center justify-center rounded-full bg-black/60 text-white shadow-sm backdrop-blur-xs transition hover:bg-black/80"
                  >
                    <ChevronRight className="size-4" aria-hidden />
                  </button>
                </>
              ) : null}
            </div>
          </div>
        </div>

        {/* Right Summary Card */}
        <div className="bg-card border-border flex min-w-0 flex-col gap-5 rounded-2xl border p-5 shadow-xs sm:p-6 lg:col-span-5">
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="bg-accent-brand/10 text-accent-brand rounded-md px-2.5 py-0.5 text-xs font-semibold">
                {project.departmentCode}
              </span>
              {project.tags.map((t) => (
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

          <div className="grid grid-cols-4 gap-2">
            <Button
              type="button"
              variant="outline"
              aria-pressed={project.upvotedByMe}
              onClick={() => actions.toggleUpvote(project.id)}
              className={cn(
                "border-border/80 bg-background h-10 w-full rounded-xl px-2 font-medium tabular-nums transition-colors",
                project.upvotedByMe &&
                  "border-danger/40 bg-danger/5 text-danger hover:bg-danger/10",
              )}
            >
              <Heart
                className={cn(
                  "text-danger size-4 shrink-0",
                  project.upvotedByMe && "fill-current",
                )}
                aria-hidden
              />
              <span>{project.upvoteCount}</span>
            </Button>

            <Button
              type="button"
              variant="outline"
              onClick={() =>
                document.getElementById("discussion")?.scrollIntoView({ behavior: "smooth" })
              }
              className="border-border/80 bg-background h-10 w-full rounded-xl px-2 text-xs font-medium tabular-nums sm:text-sm"
            >
              <MessageSquare className="text-muted-foreground size-4 shrink-0" aria-hidden />
              <span>{commentCount}</span>
            </Button>

            <Button
              type="button"
              variant="outline"
              aria-pressed={isSaved}
              onClick={() => {
                const next = actions.toggleSaveProject(project.id);
                toast.success(
                  next ? "Project saved to bookmarks." : "Removed from saved projects.",
                );
              }}
              className={cn(
                "border-border/80 bg-background h-10 w-full rounded-xl px-2 text-xs font-medium sm:text-sm",
                isSaved &&
                  "border-accent-brand/40 bg-accent-brand/10 text-accent-brand hover:bg-accent-brand/15",
              )}
            >
              <Bookmark className={cn("size-4 shrink-0", isSaved && "fill-current")} aria-hidden />
              <span>{isSaved ? "Saved" : "Save"}</span>
            </Button>

            {leadPeer && followTargetId !== state.viewer.id ? (
              <Button
                type="button"
                variant="outline"
                aria-pressed={isFollowingLead}
                onClick={() => {
                  const next = actions.toggleFollowPeer(followTargetId);
                  toast.success(
                    next
                      ? `Following ${leadPeer.fullName}`
                      : `Unfollowed ${leadPeer.fullName}`,
                  );
                }}
                className={cn(
                  "border-border/80 bg-background h-10 w-full rounded-xl px-2 text-xs font-medium sm:text-sm",
                  isFollowingLead && "bg-secondary text-secondary-foreground",
                )}
              >
                {isFollowingLead ? (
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
                onClick={() => {
                  setActiveTab("team");
                  document
                    .getElementById("project-tabs")
                    ?.scrollIntoView({ behavior: "smooth" });
                }}
                className="border-border/80 bg-background h-10 w-full rounded-xl px-2 text-xs font-medium sm:text-sm"
              >
                <Users className="size-4 shrink-0" aria-hidden />
                <span>Team</span>
              </Button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            {project.repoUrl ? (
              <Button
                asChild
                className="bg-primary text-primary-foreground hover:bg-primary/90 h-11 rounded-xl font-semibold"
              >
                <a href={project.repoUrl} target="_blank" rel="noopener noreferrer">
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

            {project.demoUrl ? (
              <Button
                asChild
                className="bg-accent-brand hover:bg-accent-brand/90 h-11 rounded-xl font-semibold text-white"
              >
                <a href={project.demoUrl} target="_blank" rel="noopener noreferrer">
                  <ExternalLink className="size-4" aria-hidden />
                  Live Demo
                </a>
              </Button>
            ) : (
              <Button
                type="button"
                onClick={() => setActiveTab("video")}
                className="bg-accent-brand hover:bg-accent-brand/90 h-11 rounded-xl font-semibold text-white"
              >
                <Video className="size-4" aria-hidden />
                {project.videoUrl ? "Watch Demo" : "No Live Demo"}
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

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "achievements"}
            onClick={() => setActiveTab("achievements")}
            className={cn(
              "inline-flex shrink-0 items-center gap-2 border-b-2 py-4 text-sm font-medium transition-colors",
              activeTab === "achievements"
                ? "border-accent-brand text-accent-brand font-semibold"
                : "text-muted-foreground hover:text-foreground border-transparent",
            )}
          >
            <Trophy className="size-4" aria-hidden />
            Achievements ({project.achievements?.length ?? 0})
          </button>
        </div>

        {activeTab === "overview" ? (
          <div className="grid gap-6 p-6 lg:grid-cols-12">
            <div className="space-y-6 lg:col-span-8">
              <div className="space-y-2">
                <h2 className="text-foreground text-base font-bold">Problem Statement</h2>
                <p className="text-muted-foreground text-sm leading-relaxed whitespace-pre-line">
                  {project.problem}
                </p>
              </div>

              <div className="space-y-2">
                <h2 className="text-foreground text-base font-bold">
                  Technical Abstract &amp; Solution
                </h2>
                <p className="text-muted-foreground text-sm leading-relaxed whitespace-pre-line">
                  {project.solution}
                </p>
                {project.impact ? (
                  <div className="pt-2">
                    <h3 className="text-foreground text-sm font-semibold">Impact &amp; Outcomes</h3>
                    <p className="text-muted-foreground mt-1 text-sm leading-relaxed whitespace-pre-line">
                      {project.impact}
                    </p>
                  </div>
                ) : null}
              </div>

              {project.members.length ? (
                <div className="space-y-3">
                  <h2 className="text-foreground text-base font-bold">Project Contact</h2>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {project.members.map((member) => {
                      const isViewer = member.id === state.viewer.id;
                      const email = isViewer ? state.viewer.email : member.email;
                      const linkedinUrl = isViewer
                        ? state.viewer.linkedinUrl
                        : member.linkedinUrl;
                      const githubUrl = isViewer ? state.viewer.githubUrl : member.githubUrl;

                      return (
                        <div
                          key={member.id}
                          className="border-border/80 bg-background grid gap-3 rounded-xl border p-3"
                        >
                          <Link
                            href={isViewer ? "/profile" : `/profile/${member.id}`}
                            className="group flex min-w-0 items-center gap-2.5"
                          >
                            <Avatar className="size-8 shrink-0">
                              {member.avatarUrl ? (
                                <AvatarImage src={member.avatarUrl} alt={member.name} />
                              ) : null}
                              <AvatarFallback className="text-[11px]">
                                {initials(member.name)}
                              </AvatarFallback>
                            </Avatar>
                            <div className="min-w-0">
                              <p className="group-hover:text-accent-brand truncate text-sm font-semibold group-hover:underline">
                                {member.name}
                              </p>
                              <p className="text-muted-foreground truncate text-xs">
                                {member.roleLabel}
                                {member.departmentCode ? ` · ${member.departmentCode}` : ""}
                              </p>
                            </div>
                          </Link>
                          <div className="flex flex-wrap gap-2">
                            {email ? (
                              <a
                                href={`mailto:${email}`}
                                className="border-border bg-muted/40 hover:bg-accent inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium"
                              >
                                <Mail className="size-3.5" aria-hidden />
                                Email
                              </a>
                            ) : null}
                            {linkedinUrl ? (
                              <a
                                href={linkedinUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="border-border bg-muted/40 hover:bg-accent inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium"
                              >
                                <ExternalLink className="size-3.5" aria-hidden />
                                LinkedIn
                              </a>
                            ) : null}
                            {githubUrl ? (
                              <a
                                href={githubUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="border-border bg-muted/40 hover:bg-accent inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium"
                              >
                                <GitBranch className="size-3.5" aria-hidden />
                                GitHub
                              </a>
                            ) : null}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : null}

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
                      {project.upvoteCount}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between">
                    <dt className="text-muted-foreground">Comments</dt>
                    <dd className="text-foreground font-semibold tabular-nums">{commentCount}</dd>
                  </div>
                  <div className="flex items-center justify-between">
                    <dt className="text-muted-foreground">Academic Year</dt>
                    <dd className="text-foreground font-semibold">{project.academicYearLabel}</dd>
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
                  onClick={() => setActiveTab("team")}
                  className="text-accent-brand mt-3 inline-flex items-center gap-1 text-xs font-semibold hover:underline"
                >
                  Inspect Team Profiles
                  <ArrowRight className="size-3.5" aria-hidden />
                </button>
              </div>

              {isMember && project.history.length ? (
                <div className="border-border/80 bg-background rounded-xl border p-4">
                  <h3 className="text-foreground mb-3 text-sm font-bold">Status History</h3>
                  <Timeline
                    items={project.history.map((h) => ({
                      id: h.id,
                      title: statusLabel(h.toStatus),
                      description: h.note ?? undefined,
                      at: h.createdAt,
                      tone: TONE[h.toStatus] ?? "default",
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
              {project.videoUrl ? (
                <Button asChild variant="outline" size="sm" className="rounded-xl">
                  <a href={project.videoUrl} target="_blank" rel="noopener noreferrer">
                    Open Video in New Tab <ExternalLink className="size-3.5" aria-hidden />
                  </a>
                </Button>
              ) : null}
            </div>

            {isDirectVideo && project.videoUrl ? (
              <video
                controls
                preload="metadata"
                className="aspect-video w-full rounded-xl bg-black"
                src={project.videoUrl}
              />
            ) : embedVideoUrl ? (
              <iframe
                src={embedVideoUrl}
                title={`${project.title} demo video`}
                allow="autoplay; fullscreen; picture-in-picture"
                allowFullScreen
                className="aspect-video w-full rounded-xl border-0 bg-black"
              />
            ) : (
              <div className="border-border bg-muted/30 flex flex-col items-center justify-center rounded-xl border border-dashed p-10 text-center">
                <Video className="text-muted-foreground mb-3 size-8" aria-hidden />
                <p className="text-sm font-semibold">No Demo Video Uploaded Yet</p>
                <p className="text-muted-foreground mt-1 max-w-md text-xs">
                  Explore the showcase screenshots above or open the repository link.
                </p>
              </div>
            )}
          </div>
        ) : null}

        {activeTab === "team" ? (
          <div className="grid gap-4 p-6">
            <h2 className="text-foreground text-base font-bold">
              Project Team &amp; Contributors ({project.members.length})
            </h2>
            <div className="grid gap-3 sm:grid-cols-2">
              {project.members.map((m) => {
                const peerMatch = state.peers.find((p) => p.id === m.id);
                return (
                  <div
                    key={m.id}
                    className="border-border/80 bg-background flex items-center justify-between gap-3 rounded-xl border p-4"
                  >
                    <Link
                      href={m.id === state.viewer.id ? "/profile" : `/profile/${m.id}`}
                      className="group flex min-w-0 items-center gap-3"
                    >
                      <Avatar className="size-10 shrink-0">
                        {m.avatarUrl ? <AvatarImage src={m.avatarUrl} alt={m.name} /> : null}
                        <AvatarFallback className="text-xs">{initials(m.name)}</AvatarFallback>
                      </Avatar>
                      <div className="min-w-0">
                        <p className="text-foreground group-hover:text-accent-brand truncate text-sm font-semibold group-hover:underline">
                          {m.name}
                        </p>
                        <p className="text-muted-foreground truncate text-xs">
                          {formatStudentTag(m.name, m.rollNumber)} · {m.roleLabel}
                          {m.departmentCode ? ` · ${m.departmentCode}` : ""}
                        </p>
                      </div>
                    </Link>
                    {m.id === state.viewer.id ? (
                      <Badge variant="outline" className="shrink-0 text-[10px]">
                        You
                      </Badge>
                    ) : peerMatch ? (
                      <Button
                        type="button"
                        size="sm"
                        variant={peerMatch.isFollowing ? "secondary" : "outline"}
                        onClick={() => actions.toggleFollowPeer(peerMatch.id)}
                      >
                        {peerMatch.isFollowing ? "Following" : "Follow"}
                      </Button>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </div>
        ) : null}

        {activeTab === "achievements" ? (
          <div className="grid gap-4 p-6">
            <h2 className="flex items-center gap-2 text-foreground text-base font-bold">
              <Trophy className="text-accent-brand size-4" aria-hidden />
              Project Achievements
            </h2>
            {project.achievements?.length ? (
              <div className="grid gap-3 sm:grid-cols-2">
                {project.achievements.map((achievement) => (
                  <article
                    key={achievement.id}
                    className="border-border/80 bg-background grid gap-2 rounded-xl border p-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <h3 className="text-sm font-semibold">{achievement.title}</h3>
                      {achievement.receivedAt ? (
                        <Badge variant="secondary">{formatDate(achievement.receivedAt)}</Badge>
                      ) : null}
                    </div>
                    {achievement.description ? (
                      <p className="text-muted-foreground text-sm leading-relaxed">
                        {achievement.description}
                      </p>
                    ) : null}
                    {achievement.awardedBy ? (
                      <p className="text-muted-foreground text-xs">
                        Awarded by {achievement.awardedBy}
                      </p>
                    ) : null}
                  </article>
                ))}
              </div>
            ) : (
              <p className="text-muted-foreground rounded-xl border border-dashed p-4 text-sm">
                No project achievements have been added yet.
              </p>
            )}
          </div>
        ) : null}
      </div>

      {/* Bottom Project Discussion Section */}
      <section
        id="discussion"
        aria-labelledby="discussion-heading"
        className="bg-card border-border grid min-w-0 gap-5 rounded-2xl border p-6 shadow-xs"
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="bg-accent-brand/10 text-accent-brand flex size-10 shrink-0 items-center justify-center rounded-xl">
              <MessageSquare className="size-5" aria-hidden />
            </div>
            <div>
              <h2 id="discussion-heading" className="text-lg font-bold tracking-tight">
                Project Discussion <span className="text-accent-brand">({commentCount})</span>
              </h2>
              <p className="text-muted-foreground mt-0.5 text-sm">
                Share your thoughts, appreciate the work and suggest improvements to help fellow
                students innovate.
              </p>
            </div>
          </div>

          <label className="relative inline-flex items-center">
            <ArrowUpDown
              className="text-muted-foreground pointer-events-none absolute left-3 size-3.5"
              aria-hidden
            />
            <select
              aria-label="Sort comments"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as "top" | "newest")}
              className="border-border bg-background text-foreground h-9 rounded-xl border pr-3 pl-8 text-xs font-medium shadow-2xs focus:outline-none"
            >
              <option value="top">Top Comments</option>
              <option value="newest">Newest First</option>
            </select>
          </label>
        </div>

        <form
          className="border-border/90 bg-background grid gap-3 rounded-2xl border p-4 sm:p-5"
          onSubmit={(e) => {
            e.preventDefault();
            if (!commentBody.trim()) return;
            actions.addComment(project.id, commentBody);
            setCommentBody("");
            toast.success("Comment posted.");
          }}
        >
          <div className="flex items-center gap-2.5">
            <Avatar className="size-8 shrink-0">
              {state.viewer.avatarUrl ? <AvatarImage src={state.viewer.avatarUrl} alt="" /> : null}
              <AvatarFallback className="text-xs">{initials(state.viewer.fullName)}</AvatarFallback>
            </Avatar>
            <span className="text-foreground text-sm font-semibold">{viewerTag}</span>
            {isMember ? (
              <span className="bg-accent-brand/10 text-accent-brand rounded-md px-2 py-0.5 text-[11px] font-semibold">
                Project Creator
              </span>
            ) : null}
          </div>

          <Textarea
            rows={3}
            maxLength={2000}
            value={commentBody}
            onChange={(e) => setCommentBody(e.target.value)}
            placeholder="Share constructive feedback, ask technical questions, or suggest improvements..."
            aria-label="Add a comment"
            className="border-border/80 bg-muted/30 min-h-24 resize-y rounded-xl"
          />

          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-muted-foreground flex items-center gap-1.5 text-xs">
              <Info className="size-3.5 shrink-0" aria-hidden />
              <span>
                Your registered name and roll number (
                <strong className="text-foreground font-semibold">{viewerTag}</strong>) will be
                visible to authenticated Build-X students. Plain text only — GIFs, stickers, and
                media attachments are disabled.
              </span>
            </p>
            <div className="ml-auto flex items-center gap-3">
              <span className="text-muted-foreground text-xs tabular-nums">
                {commentBody.length}/2000
              </span>
              <Button
                type="submit"
                size="sm"
                disabled={!commentBody.trim()}
                className="bg-accent-brand hover:bg-accent-brand/90 rounded-xl text-white"
              >
                <Send className="size-3.5" aria-hidden />
                Post Comment
              </Button>
            </div>
          </div>
        </form>

        {sortedComments.length === 0 ? (
          <p className="text-muted-foreground rounded-xl border border-dashed p-6 text-center text-sm">
            No comments yet. Be the first to appreciate this build or suggest an improvement!
          </p>
        ) : (
          <div className="divide-border/70 grid gap-5 divide-y pt-1">
            {sortedComments.map((c) => (
              <div key={c.id} className="pt-5 first:pt-0">
                <CommentNode
                  comment={c}
                  projectId={project.id}
                  viewerId={state.viewer.id}
                  creatorIds={creatorIds}
                />
              </div>
            ))}
          </div>
        )}
      </section>

      {currentImg ? (
        <Dialog open={lightboxOpen} onOpenChange={setLightboxOpen}>
          <DialogContent className="sm:max-w-4xl">
            <DialogHeader>
              <DialogTitle>
                {project.title} — Image {safeSlide + 1} of {images.length}
              </DialogTitle>
            </DialogHeader>
            <div className="bg-muted flex max-h-[75vh] items-center justify-center overflow-hidden rounded-lg">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={currentImg.url}
                alt={currentImg.alt || project.title}
                className="max-h-[75vh] w-auto object-contain"
              />
            </div>
          </DialogContent>
        </Dialog>
      ) : null}
    </div>
  );
}
