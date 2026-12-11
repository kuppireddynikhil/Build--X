"use client";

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
    <div className="grid w-full gap-6">
      {/* LinkedIn-style Full-Width Profile Header Card */}
      <Card className="overflow-hidden">
        <div className="relative h-32 bg-gradient-to-r from-[var(--hero-from)] via-[var(--hero-via)] to-[var(--hero-to)] sm:h-40">
          <div className="absolute top-4 right-4">
            <Button
              asChild
              size="sm"
              className="bg-white/95 font-semibold text-[var(--hero-via)] hover:bg-white"
            >
              <Link href="/settings/profile">
                <Edit3 className="size-4" aria-hidden /> Edit Profile
              </Link>
            </Button>
          </div>
        </div>

        <CardContent className="grid gap-5 px-6 pb-6">
          {/* Avatar overlapping the banner, with user details stacked cleanly below */}
          <div className="-mt-14 flex items-end justify-between gap-4 sm:-mt-16">
            <Avatar className="border-card bg-card size-24 border-4 shadow-md sm:size-28">
              {profile.avatarUrl ? (
                <AvatarImage src={profile.avatarUrl} alt={profile.fullName} />
              ) : null}
              <AvatarFallback className="text-2xl font-bold">
                {initials(profile.fullName)}
              </AvatarFallback>
            </Avatar>

            <div className="flex flex-wrap gap-1.5 pt-16 sm:pt-0">
              {profile.openToCollab ? (
                <Badge variant="success">Open to collaborate</Badge>
              ) : null}
              <Badge variant="outline" className="capitalize">
                {profile.visibility} visibility
              </Badge>
            </div>
          </div>

          <div className="grid gap-3">
            <div>
              <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{profile.fullName}</h1>
              <p className="text-muted-foreground mt-0.5 text-sm">
                @{profile.handle}
                {dept ? ` · ${dept.code} — ${dept.name}` : ""}
                {profile.studyYear ? ` · Year ${profile.studyYear}` : ""}
                {profile.graduationYear ? ` · Class of ${profile.graduationYear}` : ""}
              </p>
            </div>

            {profile.bio ? (
              <p className="max-w-3xl text-sm leading-relaxed">{profile.bio}</p>
            ) : null}

            <div className="text-muted-foreground flex flex-wrap items-center gap-x-5 gap-y-2 text-xs">
              <span className="inline-flex items-center gap-1.5">
                <Mail className="size-3.5" aria-hidden />
                {profile.email}
              </span>
              {profile.rollNumber ? (
                <span>
                  Roll No: <span className="text-foreground font-mono">{profile.rollNumber}</span>
                </span>
              ) : null}
              <span>
                Student Tag:{" "}
                <span className="text-foreground font-semibold">
                  {formatStudentTag(profile.fullName, profile.rollNumber)}
                </span>
              </span>
            </div>

            {profile.skills.length ? (
              <div className="grid gap-1.5 pt-1">
                <p className="text-muted-foreground text-xs font-semibold tracking-wider uppercase">
                  Skills
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {profile.skills.map((sk) => (
                    <Badge key={sk} variant="secondary">
                      {sk}
                    </Badge>
                  ))}
                </div>
              </div>
            ) : null}

            {(profile.githubUrl || profile.linkedinUrl || profile.portfolioUrl) ? (
              <div className="flex flex-wrap gap-2 pt-2">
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
            ) : null}
          </div>
        </CardContent>
      </Card>

      {/* Full-Width Metrics Row */}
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

      {/* Recent Projects — One Complete Full-Width Row */}
      <Card className="w-full">
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <CardTitle className="text-base">Recent Projects</CardTitle>
            <Link href="/projects" className="text-primary text-xs font-medium hover:underline">
              View all
            </Link>
          </div>
          <CardDescription>Owned builds and team collaborations</CardDescription>
        </CardHeader>
        <CardContent>
          {myProjects.length === 0 ? (
            <p className="text-muted-foreground py-4 text-sm">
              No projects uploaded yet.{" "}
              <Link href="/projects/new" className="text-accent-brand font-medium hover:underline">
                Upload your first project
              </Link>
              .
            </p>
          ) : (
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {myProjects.slice(0, 6).map((p) => (
                <li key={p.id}>
                  <Link
                    href={`/projects/${p.id}`}
                    className="hover:bg-accent flex h-full items-start justify-between gap-3 rounded-xl border p-4 transition-colors"
                  >
                    <div className="min-w-0 space-y-1">
                      <p className="truncate text-sm font-semibold">{p.title}</p>
                      <p className="text-muted-foreground line-clamp-2 text-xs">{p.tagline}</p>
                      <p className="text-muted-foreground pt-1 text-[11px]">
                        {p.members[0]?.roleLabel ?? "Author"} · {p.departmentCode}
                      </p>
                    </div>
                    <StatusBadge status={p.status} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      {/* Certificates — Full-Width Row Below Recent Projects */}
      <Card className="w-full">
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <CardTitle className="text-base">Certificates</CardTitle>
            <Link href="/certificates" className="text-primary text-xs font-medium hover:underline">
              View all
            </Link>
          </div>
          <CardDescription>Earned Build-X credentials</CardDescription>
        </CardHeader>
        <CardContent>
          {state.certificates.length === 0 ? (
            <p className="text-muted-foreground py-4 text-sm">No certificates earned yet.</p>
          ) : (
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {state.certificates.map((c) => (
                <li key={c.id}>
                  <Link
                    href="/certificates"
                    className="hover:bg-accent block h-full rounded-xl border p-4 text-sm transition-colors"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="bg-primary/10 text-primary flex size-8 items-center justify-center rounded-lg">
                        <Award className="size-4" aria-hidden />
                      </span>
                      <StatusBadge status={c.status} />
                    </div>
                    <p className="mt-3 font-semibold">{c.title}</p>
                    <p className="text-muted-foreground mt-1 text-xs">
                      Issued {formatDate(c.issuedAt)} · <span className="font-mono">{c.code}</span>
                    </p>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
