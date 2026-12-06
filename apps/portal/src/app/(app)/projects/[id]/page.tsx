import { requireAccess } from "@buildx/auth/server";
import { listProjectComments } from "@buildx/db/queries/portal";
import { getProjectById, getStatusHistory } from "@buildx/db/queries/projects";
import { createClient } from "@buildx/db/server";
import { PROJECT_TRANSITIONS } from "@buildx/validators";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ProjectDetailView } from "./project-detail-view";

export async function generateMetadata({ params }: PageProps<"/projects/[id]">): Promise<Metadata> {
  const { id } = await params;
  const project = await getProjectById(await createClient(), id).catch(() => null);
  return { title: project?.title ?? "Project" };
}

export default async function ProjectPage({ params }: PageProps<"/projects/[id]">) {
  const { id } = await params;
  const access = await requireAccess();
  const supabase = await createClient();
  const project = await getProjectById(supabase, id).catch(() => null);
  if (!project) notFound();

  const isPublished = project.status === "published" || project.status === "featured";
  const isMember =
    project.members.some((m) => m.id === access.userId) || project.owner_id === access.userId;

  const leadMember =
    project.members.find((m) => m.role === "lead") ?? project.members[0] ?? null;
  const followTargetId = leadMember?.id ?? project.owner_id;

  const [
    history,
    { data: reviews },
    comments,
    { data: myUpvote },
    { data: followingRows },
    { data: invites },
    { data: viewerProfileRow },
    { data: academicYearRow },
    { count: followerCount },
    { data: reviewerProfile },
  ] = await Promise.all([
    isMember ? getStatusHistory(supabase, id) : Promise.resolve([]),
    isMember
      ? supabase
          .from("project_reviews")
          .select("id, reviewer_id, decision, feedback, required_changes, total_score, created_at")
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
    supabase
      .from("profiles")
      .select("id, full_name, roll_number, avatar_url")
      .eq("id", access.userId)
      .maybeSingle(),
    project.academic_year_id
      ? supabase
          .from("academic_years")
          .select("label")
          .eq("id", project.academic_year_id)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    supabase
      .from("connections")
      .select("id", { count: "exact", head: true })
      .eq("following_id", followTargetId)
      .eq("kind", "follow")
      .eq("status", "accepted"),
    project.assigned_reviewer_id
      ? supabase
          .from("profiles")
          .select("full_name")
          .eq("id", project.assigned_reviewer_id)
          .maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  const followingIds = (followingRows ?? []).map((r) => r.following_id);
  const latestReview = reviews?.[0] ?? null;
  const canEdit =
    isMember && (project.status === "draft" || project.status === "revision_required");
  const canSubmit = isMember && PROJECT_TRANSITIONS[project.status].includes("submitted");

  return (
    <ProjectDetailView
      project={project}
      viewerId={access.userId}
      viewerProfile={{
        id: access.userId,
        fullName: viewerProfileRow?.full_name ?? access.email ?? "BuildX Student",
        rollNumber: viewerProfileRow?.roll_number ?? null,
        avatarUrl: viewerProfileRow?.avatar_url ?? null,
      }}
      comments={comments}
      history={history}
      latestReview={latestReview}
      invites={(invites ?? []).map((inv) => ({
        id: inv.id,
        email: inv.email,
        invitee_name: inv.invitee_name,
        role_label: inv.role_label,
        status: inv.status,
      }))}
      followingIds={followingIds}
      initialUpvoted={!!myUpvote}
      isMember={isMember}
      canEdit={canEdit}
      canSubmit={canSubmit}
      academicYearLabel={academicYearRow?.label ?? "2024-25"}
      reviewerName={reviewerProfile?.full_name ?? null}
      projectFollowerCount={followerCount ?? 0}
    />
  );
}
