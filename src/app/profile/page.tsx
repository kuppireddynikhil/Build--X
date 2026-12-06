"use client";

import { PageHeader } from "@/components/blocks/page-header";
import { StatCard } from "@/components/blocks/stat-card";
import { StatusBadge } from "@/components/blocks/status-badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/misc";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useStudentStore } from "@/lib/student-store";
import { formatDate, formatStudentTag, initials } from "@/lib/utils";
import {
  Award,
  Briefcase,
  Edit3,
  FolderKanban,
  GitBranch,
  Globe,
  Mail,
  Rocket,
  Users,
} from "lucide-react";
import Link from "next/link";

export default function ProfilePage() {
  const { state, taxonomy } = useStudentStore();
  const profile = state.viewer;

  const myProjects = state.projects.filter(
    (p) => p.ownerId === profile.id || p.members.some((m) => m.id === profile.id),
  );
  const publishedCount = myProjects.filter(
    (p) => p.status === "published" || p.status === "featured",
  ).length;
  const followingCount = state.peers.filter((p) => p.isFollowing).length;
  const followersCount = state.peers.filter((p) => p.followsYou).length;
  const dept = taxonomy.departments.find((d) => d.code === profile.departmentCode);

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
            {profile.avatarUrl ? <AvatarImage src={profile.avatarUrl} alt={profile.fullName} /> : null}
            <AvatarFallback className="text-2xl">{initials(profile.fullName)}</AvatarFallback>
          </Avatar>

          <div className="min-w-0 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <h2 className="text-2xl font-semibold tracking-tight">{profile.fullName}</h2>
                <p className="text-muted-foreground text-sm">
                  @{profile.handle}
                  {dept ? ` · ${dept.code} — ${dept.name}` : ""}
                  {profile.graduationYear ? ` · Class of ${profile.graduationYear}` : ""}
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {profile.openToCollab ? (
                  <Badge variant="success">Open to collaborate</Badge>
                ) : null}
                <Badge variant="outline" className="capitalize">
                  {profile.visibility} visibility
                </Badge>
              </div>
            </div>

            <p className="text-sm leading-relaxed">{profile.bio}</p>

            <div className="text-muted-foreground flex flex-wrap items-center gap-x-5 gap-y-2 text-xs">
              <span className="inline-flex items-center gap-1.5">
                <Mail className="size-3.5" aria-hidden />
                {profile.email}
              </span>
              <span>
                Roll No: <span className="text-foreground font-mono">{profile.rollNumber}</span>
              </span>
              <span>
                Student Tag:{" "}
                <span className="text-foreground font-semibold">
                  {formatStudentTag(profile.fullName, profile.rollNumber)}
                </span>
              </span>
            </div>

            {profile.skills.length ? (
              <div className="flex flex-wrap gap-1.5">
                {profile.skills.map((sk) => (
                  <Badge key={sk} variant="secondary">
                    {sk}
                  </Badge>
                ))}
              </div>
            ) : null}

            <div className="flex flex-wrap gap-2 pt-1">
              {profile.githubUrl ? (
                <Button asChild size="sm" variant="outline">
                  <a href={profile.githubUrl} target="_blank" rel="noopener noreferrer">
                    <GitBranch className="size-3.5" aria-hidden /> GitHub
                  </a>
                </Button>
              ) : null}
              {profile.linkedinUrl ? (
                <Button asChild size="sm" variant="outline">
                  <a href={profile.linkedinUrl} target="_blank" rel="noopener noreferrer">
                    <Briefcase className="size-3.5" aria-hidden /> LinkedIn
                  </a>
                </Button>
              ) : null}
              {profile.portfolioUrl ? (
                <Button asChild size="sm" variant="outline">
                  <a href={profile.portfolioUrl} target="_blank" rel="noopener noreferrer">
                    <Globe className="size-3.5" aria-hidden /> Portfolio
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
          value={`${followingCount} / ${followersCount}`}
          hint="Following / Followers"
          icon={Users}
        />
        <StatCard label="Certificates" value={state.certificates.length} icon={Award} />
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
            <ul className="grid gap-2.5">
              {myProjects.slice(0, 4).map((p) => (
                <li key={p.id}>
                  <Link
                    href={`/projects/${p.id}`}
                    className="hover:bg-accent flex items-center justify-between gap-2 rounded-lg border p-3 transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{p.title}</p>
                      <p className="text-muted-foreground text-xs">
                        {p.members[0]?.roleLabel ?? "Author"}
                      </p>
                    </div>
                    <StatusBadge status={p.status} />
                  </Link>
                </li>
              ))}
            </ul>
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
            <ul className="grid gap-2.5">
              {state.certificates.slice(0, 4).map((c) => (
                <li key={c.id} className="rounded-lg border p-3 text-sm">
                  <p className="font-medium">{c.title}</p>
                  <p className="text-muted-foreground mt-0.5 text-xs">
                    Issued {formatDate(c.issuedAt)} · <span className="font-mono">{c.code}</span>
                  </p>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
