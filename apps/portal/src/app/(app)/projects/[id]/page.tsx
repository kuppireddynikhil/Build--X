import { requireAccess } from "@buildx/auth/server";
import { listProjectComments } from "@buildx/db/queries/portal";
import { getProjectById, getStatusHistory } from "@buildx/db/queries/projects";
import { createClient } from "@buildx/db/server";
import { PageHeader } from "@buildx/ui/blocks/page-header";
import { StatusBadge, statusLabel } from "@buildx/ui/blocks/status-badge";
import { Timeline, UserAvatarStack } from "@buildx/ui/blocks/timeline";
import { Avatar, AvatarFallback, AvatarImage } from "@buildx/ui/components/misc";
import { Badge } from "@buildx/ui/components/badge";
import { Button } from "@buildx/ui/components/button";
import { Card, CardContent, CardHeader, CardTitle } from "@buildx/ui/components/card";
import { formatDate, initials } from "@buildx/utils";
import { PROJECT_TRANSITIONS } from "@buildx/validators";
import { BadgeCheck, Edit3, ExternalLink, GitBranch, Globe, PlayCircle, Users } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FollowMemberButton } from "./follow-member-button";
import { ProjectComments } from "./project-comments";
import { ProjectGallery } from "./project-gallery";
import { SubmitProjectButton } from "./submit-button";
import { UpvoteButton } from "./upvote/upvote-button";

export async function generateMetadata({ params }: PageProps<"/projects/[id]">): Promise<Metadata> {
  const { id } = await params;
  const project = await getProjectById(await createClient(), id).catch(() => null);
  return { title: project?.title ?? "Project" };
}

const TONE: Record<string, "default" | "success" | "warning" | "danger" | "info"> = {
  submitted: "info",
  under_review: "info",
  revision_required: "warning",
  approved: "success",
  published: "success",
  featured: "success",
  rejected: "danger",
};

export default async function ProjectPage({ params }: PageProps<"/projects/[id]">) {
  const { id } = await params;
  const access = await requireAccess();
  const supabase = await createClient();
  const project = await getProjectById(supabase, id).catch(() => null);
  if (!project) notFound();

  const isPublished = project.status === "published" || project.status === "featured";
  const isMember =
    project.members.some((m) => m.id === access.userId) || project.owner_id === access.userId;

  const [
    history,
    { data: reviews },
    comments,
    { data: myUpvote },
    { data: followingRows },
    { data: invites },
  ] = await Promise.all([
    isMember ? getStatusHistory(supabase, id) : Promise.resolve([]),
    isMember
      ? supabase
          .from("project_reviews")
          .select("id, decision, feedback, required_changes, total_score, created_at")
          .eq("project_id", id)
          .order("created_at", { ascending: false })
          .limit(1)
      : Promise.resolve({ data: null }),
    listProjectComments(supabase, id, access.userId).catch(() => []),
    isPublished
      ? supabase
          .from("project_upvotes")
          .select("id")
          .eq("project_id", id)
          .eq("profile_id", access.userId)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    supabase
      .from("connections")
      .select("following_id")
      .eq("follower_id", access.userId)
      .eq("kind", "follow")
      .eq("status", "accepted"),
    isMember && project.team_id
      ? supabase
          .from("team_invites")
          .select("id, email, invitee_name, role_label, status, expires_at")
          .eq("project_id", id)
          .order("created_at", { ascending: false })
      : Promise.resolve({ data: null }),
  ]);

  const followingSet = new Set((followingRows ?? []).map((r) => r.following_id));
  const latestReview = reviews?.[0];
  const canEdit =
    isMember && (project.status === "draft" || project.status === "revision_required");
  const canSubmit = isMember && PROJECT_TRANSITIONS[project.status].includes("submitted");
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://buildxsvce.me";

  const galleryImages = [
    ...(project.cover_url ? [{ url: project.cover_url, alt: project.title }] : []),
    ...project.media
      .filter((m) => m.kind === "image" && m.url !== project.cover_url)
      .map((m) => ({ url: m.url, alt: m.alt })),
  ];
  const categoryTags = project.tags.filter((t) => t.kind === "category" || t.kind === "domain");
  const lead = project.members.find((m) => m.role === "lead") ?? project.members[0];

  return (
    <div className="grid gap-6">
      <PageHeader
        title={project.title}
        description={project.tagline}
        breadcrumbs={[
          {
            label: isPublished ? "Explore Projects" : "Your Projects",
            href: isPublished ? "/explore" : "/projects",
          },
          { label: project.title },
        ]}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {isPublished ? (
              <Badge variant="success" className="gap-1">
                <BadgeCheck className="size-3.5" aria-hidden /> Verified
              </Badge>
            ) : (
              <StatusBadge status={project.status} />
            )}
            {canEdit ? (
              <Button asChild size="sm" variant="outline">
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
            {isPublished ? (
              <Button asChild size="sm" variant="outline">
                <a href={`${siteUrl}/projects/${project.slug}`} target="_blank" rel="noreferrer">
                  Public showcase <ExternalLink className="size-3.5" aria-hidden />
                </a>
              </Button>
            ) : null}
          </div>
        }
      />

      <div className="flex flex-wrap items-center gap-2">
        {project.department ? (
          <Badge variant="secondary">
            {project.department.code} — {project.department.name}
          </Badge>
        ) : null}
        <Badge variant="outline" className="gap-1 capitalize">
          <Users className="size-3" aria-hidden />
          {project.kind === "team" ? "Team Project" : "Individual Project"}
        </Badge>
        {categoryTags.map((t) => (
          <Badge key={t.slug} variant="outline">
            {t.name}
          </Badge>
        ))}
        {project.published_at ? (
          <span className="text-muted-foreground text-xs">
            Published {formatDate(project.published_at, "long")}
          </span>
        ) : null}
      </div>

      {project.status === "revision_required" && latestReview && isMember ? (
        <Card className="border-warning/50 bg-warning/5">
          <CardHeader>
            <CardTitle>Revision requested by reviewer</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-3 text-sm">
            {latestReview.feedback ? (
              <p className="whitespace-pre-line">{latestReview.feedback}</p>
            ) : null}
            {Array.isArray(latestReview.required_changes) &&
            latestReview.required_changes.length ? (
              <ul className="list-disc pl-5">
                {(latestReview.required_changes as string[]).map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
            ) : null}
          </CardContent>
        </Card>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="grid content-start gap-6 lg:col-span-2">
          <ProjectGallery
            title={project.title}
            images={galleryImages}
            videoUrl={project.video_url}
          />

          <div className="flex flex-wrap items-center gap-3">
            {project.repo_url ? (
              <Button asChild variant="outline" size="sm">
                <a href={project.repo_url} target="_blank" rel="noopener noreferrer">
                  <GitBranch className="size-4" aria-hidden /> GitHub Repository
                </a>
              </Button>
            ) : null}
            {project.demo_url ? (
              <Button asChild size="sm">
                <a href={project.demo_url} target="_blank" rel="noopener noreferrer">
                  <Globe className="size-4" aria-hidden /> Live Deployment
                </a>
              </Button>
            ) : null}
            {project.video_url ? (
              <Button asChild variant="outline" size="sm">
                <a href={project.video_url} target="_blank" rel="noopener noreferrer">
                  <PlayCircle className="size-4" aria-hidden /> Demo Video
                </a>
              </Button>
            ) : null}
            {isPublished ? (
              <div className="ml-auto">
                <UpvoteButton
                  projectId={project.id}
                  initialCount={project.upvote_count}
                  initialUpvoted={!!myUpvote}
                />
              </div>
            ) : null}
          </div>

          {project.problem ? (
            <Card>
              <CardHeader>
                <CardTitle>Problem Statement</CardTitle>
              </CardHeader>
              <CardContent className="text-sm leading-relaxed whitespace-pre-line">
                {project.problem}
              </CardContent>
            </Card>
          ) : null}

          {project.solution || project.tagline ? (
            <Card>
              <CardHeader>
                <CardTitle>Abstract & Solution</CardTitle>
              </CardHeader>
              <CardContent className="grid gap-3 text-sm leading-relaxed whitespace-pre-line">
                <p className="text-muted-foreground">{project.tagline}</p>
                {project.solution ? <p>{project.solution}</p> : null}
              </CardContent>
            </Card>
          ) : null}

          {project.impact ? (
            <Card>
              <CardHeader>
                <CardTitle>Impact & Outcomes</CardTitle>
              </CardHeader>
              <CardContent className="text-sm leading-relaxed whitespace-pre-line">
                {project.impact}
              </CardContent>
            </Card>
          ) : null}

          {project.links.length ? (
            <Card>
              <CardHeader>
                <CardTitle>Additional Links</CardTitle>
              </CardHeader>
              <CardContent className="flex flex-wrap gap-2">
                {project.links.map((l) => (
                  <Button key={l.id} asChild variant="outline" size="sm">
                    <a href={l.url} target="_blank" rel="noopener noreferrer">
                      {l.label} <ExternalLink className="size-3.5" aria-hidden />
                    </a>
                  </Button>
                ))}
              </CardContent>
            </Card>
          ) : null}

          <Card>
            <CardContent className="pt-6">
              <ProjectComments
                projectId={project.id}
                viewerId={access.userId}
                comments={comments}
              />
            </CardContent>
          </Card>
        </div>

        <aside className="grid content-start gap-6">
          <Card>
            <CardHeader>
              <CardTitle>{project.kind === "team" ? "Team Members" : "Creator"}</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4">
              {project.members.length > 1 ? (
                <UserAvatarStack
                  users={project.members.map((m) => ({
                    id: m.id,
                    name: m.name,
                    avatarUrl: m.avatarUrl,
                  }))}
                />
              ) : null}
              <ul className="grid gap-3">
                {project.members.map((m) => (
                  <li
                    key={m.id}
                    className="flex items-center justify-between gap-2 rounded-lg border p-3"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <Avatar className="size-9 shrink-0">
                        {m.avatarUrl ? <AvatarImage src={m.avatarUrl} alt="" /> : null}
                        <AvatarFallback className="text-xs">{initials(m.name)}</AvatarFallback>
                      </Avatar>
                      <div className="min-w-0">
                        {m.handle ? (
                          <a
                            href={`${siteUrl}/u/${m.handle}`}
                            target="_blank"
                            rel="noreferrer"
                            className="block truncate text-sm font-medium hover:underline"
                          >
                            {m.name}
                          </a>
                        ) : (
                          <p className="truncate text-sm font-medium">{m.name}</p>
                        )}
                        <p className="text-muted-foreground truncate text-xs">
                          {m.roleLabel ?? (m.role === "lead" ? "Team Lead" : "Team Member")}
                          {m.department ? ` · ${m.department.code}` : ""}
                        </p>
                      </div>
                    </div>
                    {m.id !== access.userId ? (
                      <FollowMemberButton
                        targetUserId={m.id}
                        initialFollowing={followingSet.has(m.id)}
                      />
                    ) : (
                      <Badge variant="outline" className="shrink-0 text-[10px]">
                        You
                      </Badge>
                    )}
                  </li>
                ))}
              </ul>
              {lead ? (
                <p className="text-muted-foreground text-xs">
                  Project lead: <span className="text-foreground font-medium">{lead.name}</span>
                </p>
              ) : null}
            </CardContent>
          </Card>

          {invites?.length ? (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Team Invitations</CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="grid gap-2 text-xs">
                  {invites.map((inv) => (
                    <li
                      key={inv.id}
                      className="flex items-center justify-between gap-2 rounded-md border p-2.5"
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
              </CardContent>
            </Card>
          ) : null}

          {project.techs.length ? (
            <Card>
              <CardHeader>
                <CardTitle>Technologies Used</CardTitle>
              </CardHeader>
              <CardContent className="flex flex-wrap gap-1.5">
                {project.techs.map((t) => (
                  <Badge key={t} variant="secondary">
                    {t}
                  </Badge>
                ))}
              </CardContent>
            </Card>
          ) : null}

          {isMember && history.length ? (
            <Card>
              <CardHeader>
                <CardTitle>Status History</CardTitle>
              </CardHeader>
              <CardContent>
                <Timeline
                  items={history.map((h) => ({
                    id: h.id,
                    title: statusLabel(h.to_status),
                    description: h.note ?? undefined,
                    at: h.created_at,
                    tone: TONE[h.to_status] ?? "default",
                  }))}
                />
              </CardContent>
            </Card>
          ) : null}
        </aside>
      </div>
    </div>
  );
}
