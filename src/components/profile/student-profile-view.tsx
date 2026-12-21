"use client";

import { StatCard } from "@/components/blocks/stat-card";
import { StatusBadge } from "@/components/blocks/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/misc";
import {
  formatEducationBatch,
  formatEducationScore,
  formatEducationTitle,
  normalizeEducationEntries,
} from "@/lib/profile-details";
import type {
  DepartmentOption,
  StudentCertificate,
  StudentProfile,
  StudentProject,
} from "@/lib/types";
import { formatDate, formatStudentTag, initials } from "@/lib/utils";
import {
  Award,
  Briefcase,
  Building2,
  Edit3,
  FolderKanban,
  GitBranch,
  Globe,
  GraduationCap,
  Mail,
  Rocket,
  UserCheck,
  UserPlus,
  Users,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";

export type ProfileOrganizationMembership = {
  id: string;
  name: string;
  roleTitle: string;
};

export function StudentProfileView({
  profile,
  projects,
  certificates,
  departments,
  followingCount,
  followersCount,
  isOwnProfile,
  isFollowing = false,
  followsYou = false,
  isRegisteredProfile = true,
  organizations = [],
  onToggleFollow,
  followPending = false,
}: {
  profile: StudentProfile;
  projects: StudentProject[];
  certificates: StudentCertificate[];
  departments: DepartmentOption[];
  followingCount: number;
  followersCount: number;
  isOwnProfile: boolean;
  isFollowing?: boolean;
  followsYou?: boolean;
  isRegisteredProfile?: boolean;
  organizations?: ProfileOrganizationMembership[];
  onToggleFollow?: () => void;
  followPending?: boolean;
}) {
  const [showAllProjects, setShowAllProjects] = useState(false);
  const [showAllCertificates, setShowAllCertificates] = useState(false);

  const publishedCount = projects.filter((p) =>
    ["approved", "published", "featured"].includes(p.status),
  ).length;
  const dept = departments.find((d) => d.code === profile.departmentCode);
  const educations = normalizeEducationEntries(profile.education);

  const branchDisplay = dept
    ? `${dept.code} (${dept.name})`
    : profile.departmentCode
      ? profile.departmentCode
      : "";

  const yearDisplay = [
    profile.studyYear ? `Year ${profile.studyYear}` : null,
    profile.graduationYear ? `Class of ${profile.graduationYear}` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="grid w-full gap-6">
      {/* 1. User Details Header Card */}
      <Card className="overflow-hidden">
        <div className="relative h-32 bg-gradient-to-r from-[var(--hero-from)] via-[var(--hero-via)] to-[var(--hero-to)] sm:h-40">
          <div className="absolute top-4 right-4 flex items-center gap-2">
            {isOwnProfile ? (
              <Button
                asChild
                size="sm"
                className="bg-white/95 font-semibold text-[var(--hero-via)] hover:bg-white"
              >
                <Link href="/settings/profile">
                  <Edit3 className="size-4" aria-hidden /> Edit Profile
                </Link>
              </Button>
            ) : isRegisteredProfile && onToggleFollow ? (
              <Button
                type="button"
                size="sm"
                disabled={followPending}
                onClick={onToggleFollow}
                className={
                  isFollowing
                    ? "bg-white/95 font-semibold text-[var(--hero-via)] hover:bg-white"
                    : "bg-accent-brand hover:bg-accent-brand/90 font-semibold text-white"
                }
              >
                {isFollowing ? (
                  <>
                    <UserCheck className="size-4" aria-hidden /> Following
                  </>
                ) : (
                  <>
                    <UserPlus className="size-4" aria-hidden /> Follow
                  </>
                )}
              </Button>
            ) : null}
          </div>
        </div>

        <CardContent className="grid gap-5 px-6 pb-6">
          <div className="-mt-14 flex flex-wrap items-end justify-between gap-4 sm:-mt-16">
            <Avatar className="border-card bg-card size-24 border-4 shadow-md sm:size-28">
              {profile.avatarUrl ? (
                <AvatarImage src={profile.avatarUrl} alt={profile.fullName} />
              ) : null}
              <AvatarFallback className="text-2xl font-bold">
                {initials(profile.fullName)}
              </AvatarFallback>
            </Avatar>

            <div className="flex flex-wrap gap-1.5 pt-16 sm:pt-0">
              {followsYou && !isOwnProfile ? (
                <Badge variant="outline">Follows you</Badge>
              ) : null}
              {isOwnProfile ? (
                <Badge variant="outline" className="capitalize">
                  {profile.visibility === "private"
                    ? "Details hidden from other students"
                    : "Details visible to college students"}
                </Badge>
              ) : null}
            </div>
          </div>

          <div className="grid gap-3">
            {/* First: Only username / student name */}
            <div>
              <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{profile.fullName}</h1>
              <p className="text-muted-foreground mt-0.5 text-sm">@{profile.handle}</p>
            </div>

            {/* Bio placed directly between student name and details below */}
            {profile.bio ? (
              <p className="max-w-3xl text-sm leading-relaxed">{profile.bio}</p>
            ) : null}

            {/* Branch */}
            {branchDisplay ? (
              <p className="text-foreground text-sm font-medium">{branchDisplay}</p>
            ) : null}

            {/* Year */}
            {yearDisplay ? (
              <p className="text-muted-foreground text-sm">{yearDisplay}</p>
            ) : null}

            {organizations.length > 0 ? (
              <div className="grid gap-1.5 pt-1">
                <p className="text-muted-foreground text-xs font-semibold tracking-wider uppercase">
                  Organizations
                </p>
                <div className="flex flex-wrap gap-2">
                  {organizations.map((org) => (
                    <Link
                      key={`${org.id}-${org.roleTitle}`}
                      href={`/organizations/${org.id}`}
                      className="border-border bg-muted/40 hover:bg-accent inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition"
                    >
                      <Building2 className="text-accent-brand size-3.5" aria-hidden />
                      <span>{org.name}</span>
                      <span className="text-muted-foreground">· {org.roleTitle}</span>
                    </Link>
                  ))}
                </div>
              </div>
            ) : null}

            {/* Skills selected by user */}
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

            {/* Last of student descriptions: Email, Roll Number, Student ID */}
            {(profile.email || profile.rollNumber) ? (
              <div className="text-muted-foreground flex flex-wrap items-center gap-x-5 gap-y-2 border-t pt-3 text-xs">
                {profile.email ? (
                  <a
                    href={`mailto:${profile.email}`}
                    className="hover:text-foreground inline-flex items-center gap-1.5"
                  >
                    <Mail className="size-3.5" aria-hidden />
                    {profile.email}
                  </a>
                ) : null}
                {profile.rollNumber ? (
                  <span>
                    Roll No: <span className="text-foreground font-mono">{profile.rollNumber}</span>
                  </span>
                ) : null}
                {profile.rollNumber ? (
                  <span>
                    Student ID:{" "}
                    <span className="text-foreground font-semibold">
                      {formatStudentTag(profile.fullName, profile.rollNumber)}
                    </span>
                  </span>
                ) : null}
              </div>
            ) : null}

            {(profile.githubUrl ||
              profile.linkedinUrl ||
              profile.portfolioUrl ||
              (!isOwnProfile && profile.email)) ? (
              <div className="flex flex-wrap gap-2 pt-1">
                {!isOwnProfile && profile.email ? (
                  <Button asChild size="sm" variant="outline">
                    <a href={`mailto:${profile.email}`}>
                      <Mail className="size-3.5" aria-hidden /> Email
                    </a>
                  </Button>
                ) : null}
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

      {/* 2. Metrics Row: Projects, Verified Projects, Networking, Certificates */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatCard label="Total Projects" value={projects.length} icon={FolderKanban} />
        <StatCard label="Verified / Published" value={publishedCount} icon={Rocket} />
        <StatCard
          label="Networking"
          value={`${followingCount} / ${followersCount}`}
          hint="Following / Followers"
          icon={Users}
        />
        <StatCard label="Certificates" value={certificates.length} icon={Award} />
      </div>
      {/* 3. Education Details — Stacked line-by-line below Certificates */}
      <Card className="w-full">
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <CardTitle className="flex items-center gap-2 text-base">
              <GraduationCap className="text-primary size-4" aria-hidden />
              Education Details
            </CardTitle>
          </div>
          <CardDescription>Academic qualifications and grades</CardDescription>
        </CardHeader>
        <CardContent>
          {educations.length === 0 ? (
            <p className="text-muted-foreground py-2 text-sm">
              {isOwnProfile ? (
                <>
                  No education details added yet.{" "}
                  <Link
                    href="/settings/profile"
                    className="text-accent-brand font-medium hover:underline"
                  >
                    Add your education details
                  </Link>
                  .
                </>
              ) : (
                "No education details shared yet."
              )}
            </p>
          ) : (
            <div className="divide-y">
              {educations.map((edu) => {
                const scoreText = formatEducationScore(edu);
                return (
                  <div key={edu.id} className="grid gap-1 py-3.5 first:pt-0 last:pb-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-foreground text-sm font-semibold">
                        {formatEducationTitle(edu)}
                      </p>
                      <Badge variant="outline" className="text-[11px] font-semibold">
                        {edu.level}
                      </Badge>
                    </div>
                    <p className="text-muted-foreground text-sm">
                      {edu.startYear ? `Batch: ${formatEducationBatch(edu)}` : formatEducationBatch(edu)}
                    </p>
                    {scoreText ? (
                      <p className="text-foreground text-sm font-medium">{scoreText}</p>
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
      {/* 4. Recent Projects */}
      <Card className="w-full">
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="text-base">Recent Projects ({projects.length})</CardTitle>
            <div className="flex items-center gap-2">
              {projects.length > 3 ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="text-primary h-auto px-2 py-1 text-xs font-medium"
                  onClick={() => setShowAllProjects((prev) => !prev)}
                >
                  {showAllProjects ? "Show less" : `View all (${projects.length})`}
                </Button>
              ) : null}
              {isOwnProfile ? (
                <Link href="/projects" className="text-primary text-xs font-medium hover:underline">
                  Manage
                </Link>
              ) : null}
            </div>
          </div>
          <CardDescription>
            {isOwnProfile
              ? "Owned builds and team collaborations"
              : "Verified and published builds contributed to on Build-X"}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {projects.length === 0 ? (
            <p className="text-muted-foreground py-4 text-sm">
              {isOwnProfile ? (
                <>
                  No projects uploaded yet.{" "}
                  <Link href="/projects/new" className="text-accent-brand font-medium hover:underline">
                    Upload your first project
                  </Link>
                  .
                </>
              ) : (
                "No verified or published projects showcased yet."
              )}
            </p>
          ) : (
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {(showAllProjects ? projects : projects.slice(0, 3)).map((p) => (
                <li key={p.id}>
                  <Link
                    href={`/projects/${p.id}`}
                    className="hover:bg-accent flex h-full items-start justify-between gap-3 rounded-xl border p-4 transition-colors"
                  >
                    <div className="min-w-0 space-y-1">
                      <p className="truncate text-sm font-semibold">{p.title}</p>
                      <p className="text-muted-foreground line-clamp-2 text-xs">{p.tagline}</p>
                      <p className="text-muted-foreground pt-1 text-[11px]">
                        {p.members.find((m) => m.id === profile.id)?.roleLabel ??
                          p.members[0]?.roleLabel ??
                          "Author"}{" "}
                        · {p.departmentCode}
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

      {/* 5. Certificates */}
      <Card className="w-full">
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="text-base">Certificates ({certificates.length})</CardTitle>
            <div className="flex items-center gap-2">
              {certificates.length > 3 ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="text-primary h-auto px-2 py-1 text-xs font-medium"
                  onClick={() => setShowAllCertificates((prev) => !prev)}
                >
                  {showAllCertificates ? "Show less" : `View all (${certificates.length})`}
                </Button>
              ) : null}
              {isOwnProfile ? (
                <Link href="/certificates" className="text-primary text-xs font-medium hover:underline">
                  Manage
                </Link>
              ) : null}
            </div>
          </div>
          <CardDescription>Earned Build-X credentials</CardDescription>
        </CardHeader>
        <CardContent>
          {certificates.length === 0 ? (
            <p className="text-muted-foreground py-4 text-sm">No certificates earned yet.</p>
          ) : (
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {(showAllCertificates ? certificates : certificates.slice(0, 3)).map((c) => {
                const body = (
                  <>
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
                  </>
                );

                return (
                  <li key={c.id}>
                    {isOwnProfile ? (
                      <Link
                        href="/certificates"
                        className="hover:bg-accent block h-full rounded-xl border p-4 text-sm transition-colors"
                      >
                        {body}
                      </Link>
                    ) : (
                      <div className="block h-full rounded-xl border p-4 text-sm">{body}</div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>


    </div>
  );
}
