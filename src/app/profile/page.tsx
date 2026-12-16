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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "@/components/ui/sonner";
import {
  addSkillName,
  loadEducation,
  removeSkillAt,
  saveEducation,
  toSkillItems,
} from "@/lib/profile-details";
import { useStudentStore } from "@/lib/student-store";
import type { Education } from "@/lib/types";
import { formatDate, formatStudentTag, initials } from "@/lib/utils";
import {
  Award,
  Briefcase,
  Edit3,
  FolderKanban,
  GitBranch,
  Globe,
  GraduationCap,
  Mail,
  Plus,
  Rocket,
  Users,
  X,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";

export default function ProfilePage() {
  const { state, actions, taxonomy } = useStudentStore();
  const profile = state.viewer;
  const [educationData, setEducationData] = useState<{
    studentId: string;
    education: Education | null;
  } | null>(null);
  const education =
    profile.education ??
    (educationData?.studentId === profile.id ? educationData.education : null);
  const [educationDialogOpen, setEducationDialogOpen] = useState(false);
  const [institutionName, setInstitutionName] = useState("");
  const [passOutYear, setPassOutYear] = useState("");
  const [cgpa, setCgpa] = useState("");
  const [skillDialogOpen, setSkillDialogOpen] = useState(false);
  const [newSkillName, setNewSkillName] = useState("");

  useEffect(() => {
    if (!profile.id) return;
    let active = true;
    const studentId = profile.id;
    void Promise.resolve()
      .then(() => loadEducation(studentId))
      .then((savedEducation) => {
        if (active) setEducationData({ studentId, education: savedEducation });
      })
      .catch((error: unknown) => {
        if (!active) return;
        console.error("Unable to load saved education details.", error);
        toast.error("Unable to load saved education details.");
      });
    return () => {
      active = false;
    };
  }, [profile.id]);

  const openEducationEditor = () => {
    setInstitutionName(education?.institutionName ?? "");
    setPassOutYear(education?.passOutYear.toString() ?? "");
    setCgpa(education?.cgpa.toString() ?? "");
    setEducationDialogOpen(true);
  };

  const handleEducationSave = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmedInstitution = institutionName.trim();
    const parsedYear = Number(passOutYear);
    const parsedCgpa = Number(cgpa);
    const latestAllowedYear = new Date().getFullYear() + 10;

    if (!trimmedInstitution) {
      toast.error("Enter your school or institution name.");
      return;
    }
    if (!passOutYear.trim()) {
      toast.error("Enter your pass out year.");
      return;
    }
    if (!Number.isInteger(parsedYear) || parsedYear < 1900 || parsedYear > latestAllowedYear) {
      toast.error(`Enter a valid pass out year between 1900 and ${latestAllowedYear}.`);
      return;
    }
    if (!cgpa.trim()) {
      toast.error("Enter your CGPA.");
      return;
    }
    if (!Number.isFinite(parsedCgpa) || parsedCgpa < 0 || parsedCgpa > 10) {
      toast.error("Enter a valid CGPA between 0 and 10.");
      return;
    }

    const nextEducation = {
      institutionName: trimmedInstitution,
      passOutYear: parsedYear,
      cgpa: parsedCgpa,
    };
    try {
      saveEducation(profile.id, nextEducation);
      actions.updateProfile({ education: nextEducation });
      setEducationData({ studentId: profile.id, education: nextEducation });
      setEducationDialogOpen(false);
      toast.success("Education details saved.");
    } catch (error) {
      console.error("Unable to save education details.", error);
      toast.error("Unable to save education details. Please try again.");
    }
  };

  const handleAddSkill = () => {
    const result = addSkillName(profile.skills, newSkillName);
    if (result.error === "empty") {
      toast.error("Enter a skill name.");
      return;
    }
    if (result.error === "duplicate") {
      toast.error("That skill is already in your profile.");
      return;
    }
    actions.updateProfile({ skills: result.skills });
    setNewSkillName("");
    setSkillDialogOpen(false);
    toast.success("Skill added.");
  };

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

            <div className="grid gap-1.5 pt-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-muted-foreground text-xs font-semibold tracking-wider uppercase">
                  Skills
                </p>
                <Button size="sm" variant="outline" onClick={() => setSkillDialogOpen(true)}>
                  <Plus className="size-3.5" aria-hidden /> Add Skill
                </Button>
              </div>
              {profile.skills.length === 0 ? (
                <p className="text-muted-foreground py-1 text-sm">
                  No skills added yet. Add the skills you would like to share.
                </p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {toSkillItems(profile.skills).map((skill, index) => (
                    <Badge key={skill.id} variant="secondary" className="pr-1">
                      {skill.name}
                      <button
                        type="button"
                        aria-label={`Remove ${skill.name}`}
                        className="text-muted-foreground hover:text-foreground ml-1 rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        onClick={() => {
                          actions.updateProfile({
                            skills: removeSkillAt(profile.skills, index),
                          });
                          toast.success(`${skill.name} removed.`);
                        }}
                      >
                        <X className="size-3" aria-hidden />
                      </button>
                    </Badge>
                  ))}
                </div>
              )}
            </div>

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

      <Card>
        <CardHeader className="flex flex-row items-start justify-between gap-4">
          <div className="space-y-1">
            <CardTitle className="flex items-center gap-2 text-base">
              <GraduationCap className="text-primary size-4" aria-hidden />
              Education
            </CardTitle>
            <CardDescription>Your school or institution details</CardDescription>
          </div>
          <Button size="sm" variant="outline" onClick={openEducationEditor}>
            <Edit3 className="size-3.5" aria-hidden />
            {education ? "Edit Education" : "Add Education"}
          </Button>
        </CardHeader>
        <CardContent>
          {education ? (
            <dl className="grid gap-4 sm:grid-cols-3">
              <div className="min-w-0">
                <dt className="text-muted-foreground text-xs">School / Institution</dt>
                <dd className="mt-1 truncate text-sm font-medium">{education.institutionName}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground text-xs">Pass Out Year</dt>
                <dd className="mt-1 text-sm font-medium">{education.passOutYear}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground text-xs">CGPA</dt>
                <dd className="mt-1 text-sm font-medium">{education.cgpa}</dd>
              </div>
            </dl>
          ) : (
            <p className="text-muted-foreground py-2 text-sm">
              No education details added yet.
            </p>
          )}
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

      <Dialog open={educationDialogOpen} onOpenChange={setEducationDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{education ? "Edit Education" : "Add Education"}</DialogTitle>
            <DialogDescription>
              Add your school or institution, pass out year, and CGPA.
            </DialogDescription>
          </DialogHeader>
          <form id="education-form" className="grid gap-4" onSubmit={handleEducationSave}>
            <div className="grid gap-2">
              <Label htmlFor="institution-name">School / Institution Name</Label>
              <Input
                id="institution-name"
                autoComplete="organization"
                maxLength={120}
                required
                value={institutionName}
                onChange={(event) => setInstitutionName(event.target.value)}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="pass-out-year">Pass Out Year</Label>
              <Input
                id="pass-out-year"
                type="number"
                min={1900}
                max={new Date().getFullYear() + 10}
                step={1}
                required
                value={passOutYear}
                onChange={(event) => setPassOutYear(event.target.value)}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="cgpa">CGPA</Label>
              <Input
                id="cgpa"
                type="number"
                min={0}
                max={10}
                step="0.01"
                required
                value={cgpa}
                onChange={(event) => setCgpa(event.target.value)}
              />
            </div>
          </form>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setEducationDialogOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" form="education-form">
              Save Education
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={skillDialogOpen} onOpenChange={setSkillDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add a Skill</DialogTitle>
            <DialogDescription>
              Enter any technical or non-technical skill you want to share.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-2">
            <Label htmlFor="new-skill-name">Skill Name</Label>
            <Input
              id="new-skill-name"
              autoComplete="off"
              maxLength={80}
              placeholder="e.g. Public Speaking"
              value={newSkillName}
              onChange={(event) => setNewSkillName(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  handleAddSkill();
                }
              }}
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setSkillDialogOpen(false)}>
              Cancel
            </Button>
            <Button type="button" onClick={handleAddSkill}>
              Add Skill
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
