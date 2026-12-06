import { requireAccess } from "@buildx/auth/server";
import { getProfile } from "@buildx/db/queries/people";
import { listMyProjects } from "@buildx/db/queries/projects";
import { createClient } from "@buildx/db/server";
import { PageHeader } from "@buildx/ui/blocks/page-header";
import { StatCard } from "@buildx/ui/blocks/stat-card";
import { StatusBadge } from "@buildx/ui/blocks/status-badge";
import { Avatar, AvatarFallback, AvatarImage } from "@buildx/ui/components/misc";
import { Badge } from "@buildx/ui/components/badge";
import { Button } from "@buildx/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@buildx/ui/components/card";
import { formatDate, initials } from "@buildx/utils";
import {
  Award,
  Briefcase,
  Edit3,
  ExternalLink,
  FolderKanban,
  GitBranch,
  Globe,
  Mail,
  Rocket,
  Users,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "My Profile" };

export default async function ProfilePage() {
  const access = await requireAccess();
  const supabase = await createClient();

  const [
    profile,
    myProjects,
    { data: certs },
    { count: followingCount },
    { count: followersCount },
    { data: allSkills },
    { data: mySkillLinks },
  ] = await Promise.all([
    getProfile(supabase, access.userId),
    listMyProjects(supabase, access.userId),
    supabase
      .from("certificates")
      .select("id, code, title, issued_at, status")
      .eq("recipient_id", access.userId)
      .eq("status", "valid")
      .order("issued_at", { ascending: false })
      .limit(4),
    supabase
      .from("connections")
      .select("id", { count: "exact", head: true })
      .eq("follower_id", access.userId)
      .eq("kind", "follow")
      .eq("status", "accepted"),
    supabase
      .from("connections")
      .select("id", { count: "exact", head: true })
      .eq("following_id", access.userId)
      .eq("kind", "follow")
      .eq("status", "accepted"),
    supabase.from("skills").select("id, name"),
    supabase.from("profile_skills").select("skill_id").eq("profile_id", access.userId),
  ]);

  let deptLabel: string | null = null;
  if (profile?.department_id) {
    const { data: dept } = await supabase
      .from("departments")
      .select("code, name")
      .eq("id", profile.department_id)
      .maybeSingle();
    if (dept) deptLabel = `${dept.code} — ${dept.name}`;
  }

  const skillNameById = new Map((allSkills ?? []).map((s) => [s.id, s.name]));
  const skills = (mySkillLinks ?? [])
    .map((l) => skillNameById.get(l.skill_id))
    .filter((n): n is string => !!n);

  const displayName = profile?.full_name ?? access.email;
  const publishedCount = myProjects.filter(
    (p) => p.status === "published" || p.status === "featured",
  ).length;
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://buildxsvce.me";

  return (
    <div className="grid max-w-5xl gap-6">
      <PageHeader
        title="My Profile"
        description="Your verified Build-X student identity, skills, projects, and achievements."
        actions={
          <Button asChild size="sm">
            <Link href="/settings/profile">
              <Edit3 className="size-4" aria-hidden /> Edit Profile
            </Link>
          </Button>
        }
      />

      <Card>
        <CardContent className="grid gap-6 pt-6 sm:grid-cols-[auto_1fr]">
          <Avatar className="size-24">
            {profile?.avatar_url ? (
              <AvatarImage src={profile.avatar_url} alt={displayName} />
            ) : null}
            <AvatarFallback className="text-2xl">{initials(displayName)}</AvatarFallback>
          </Avatar>

          <div className="min-w-0 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <h2 className="text-2xl font-semibold tracking-tight">{displayName}</h2>
                <p className="text-muted-foreground text-sm">
                  {profile?.handle ? `@${profile.handle}` : "No handle set"}
                  {deptLabel ? ` · ${deptLabel}` : ""}
                  {profile?.graduation_year ? ` · Class of ${profile.graduation_year}` : ""}
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {profile?.open_to_collab ? (
                  <Badge variant="success">Open to collaborate</Badge>
                ) : null}
                <Badge variant="outline" className="capitalize">
                  {profile?.visibility ?? "campus"} visibility
                </Badge>
              </div>
            </div>

            {profile?.bio ? (
              <p className="text-sm leading-relaxed">{profile.bio}</p>
            ) : (
              <p className="text-muted-foreground text-sm">
                Add a short bio from Edit Profile so teammates know what you build.
              </p>
            )}

            <div className="text-muted-foreground flex flex-wrap items-center gap-x-5 gap-y-2 text-xs">
              <span className="inline-flex items-center gap-1.5">
                <Mail className="size-3.5" aria-hidden />
                {profile?.email ?? access.email}
              </span>
              {profile?.roll_number ? (
                <span>
                  Roll No: <span className="text-foreground font-mono">{profile.roll_number}</span>
                </span>
              ) : null}
            </div>

            {skills.length ? (
              <div className="flex flex-wrap gap-1.5">
                {skills.map((sk) => (
                  <Badge key={sk} variant="secondary">
                    {sk}
                  </Badge>
                ))}
              </div>
            ) : null}

            <div className="flex flex-wrap gap-2 pt-1">
              {profile?.github_url ? (
                <Button asChild size="sm" variant="outline">
                  <a href={profile.github_url} target="_blank" rel="noopener noreferrer">
                    <GitBranch className="size-3.5" aria-hidden /> GitHub
                  </a>
                </Button>
              ) : null}
              {profile?.linkedin_url ? (
                <Button asChild size="sm" variant="outline">
                  <a href={profile.linkedin_url} target="_blank" rel="noopener noreferrer">
                    <Briefcase className="size-3.5" aria-hidden /> LinkedIn
                  </a>
                </Button>
              ) : null}
              {profile?.portfolio_url ? (
                <Button asChild size="sm" variant="outline">
                  <a href={profile.portfolio_url} target="_blank" rel="noopener noreferrer">
                    <Globe className="size-3.5" aria-hidden /> Portfolio
                  </a>
                </Button>
              ) : null}
              {profile?.handle && profile.visibility === "public" ? (
                <Button asChild size="sm" variant="ghost">
                  <a
                    href={`${siteUrl}/u/${profile.handle}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Public showcase <ExternalLink className="size-3.5" aria-hidden />
                  </a>
                </Button>
              ) : null}
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatCard label="Total Projects" value={myProjects.length} icon={FolderKanban} />
        <StatCard label="Verified / Published" value={publishedCount} icon={Rocket} />
        <StatCard
          label="Networking"
          value={`${followingCount ?? 0} / ${followersCount ?? 0}`}
          hint="Following / Followers"
          icon={Users}
        />
        <StatCard label="Certificates" value={certs?.length ?? 0} icon={Award} />
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="text-base">Recent Projects</CardTitle>
              <Link href="/projects" className="text-primary text-xs hover:underline">
                View all
              </Link>
            </div>
            <CardDescription>Owned and team collaborations</CardDescription>
          </CardHeader>
          <CardContent>
            {myProjects.length === 0 ? (
              <p className="text-muted-foreground text-sm">No projects yet.</p>
            ) : (
              <ul className="grid gap-2.5">
                {myProjects.slice(0, 4).map((p) => (
                  <li key={p.id}>
                    <Link
                      href={`/projects/${p.id}`}
                      className="hover:bg-accent flex items-center justify-between gap-2 rounded-lg border p-3 transition-colors"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">{p.title}</p>
                        <p className="text-muted-foreground text-xs">{p.myRoleLabel}</p>
                      </div>
                      <StatusBadge status={p.status} />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="text-base">Certificates</CardTitle>
              <Link href="/certificates" className="text-primary text-xs hover:underline">
                View all
              </Link>
            </div>
            <CardDescription>Earned Build-X credentials</CardDescription>
          </CardHeader>
          <CardContent>
            {!certs?.length ? (
              <p className="text-muted-foreground text-sm">No certificates earned yet.</p>
            ) : (
              <ul className="grid gap-2.5">
                {certs.map((c) => (
                  <li key={c.id} className="rounded-lg border p-3 text-sm">
                    <p className="font-medium">{c.title}</p>
                    <p className="text-muted-foreground mt-0.5 text-xs">
                      Issued {formatDate(c.issued_at)} · <span className="font-mono">{c.code}</span>
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
