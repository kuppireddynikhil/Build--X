"use client";

import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { Input, Textarea } from "@/components/ui/input";
import { toast } from "@/components/ui/sonner";
import { uploadImageFile } from "@/lib/storage/client-upload";
import { useStudentStore } from "@/lib/student-store";
import type { ProjectKind, StudentProject } from "@/lib/types";
import { cn, isValidEmailLookupPrefix } from "@/lib/utils";
import {
  CheckCircle2,
  ImagePlus,
  Lightbulb,
  Loader2,
  Lock,
  Plus,
  Save,
  Search,
  ShieldCheck,
  Trash2,
  Trophy,
  Upload,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

const selectClass =
  "h-10 w-full min-w-0 max-w-full rounded-lg border bg-background px-3 text-sm shadow-2xs focus-visible:outline-2 focus-visible:outline-ring";

type TeamMemberDraft = {
  userId?: string;
  name: string;
  rollNumber: string;
  roleLabel: string;
  email?: string;
};

type ProfileLookupMatch = {
  id: string;
  fullName: string;
  rollNumber: string;
  username: string;
  email: string;
  departmentCode: string | null;
};

const MAX_TEAM_COLLABORATORS = 4;

export function ProjectEditorForm({ initial }: { initial?: StudentProject }) {
  const router = useRouter();
  const { state, taxonomy, actions } = useStudentStore();

  const [title, setTitle] = useState(initial?.title ?? "");
  const [departmentCode, setDepartmentCode] = useState(
    initial?.departmentCode ?? state.viewer.departmentCode ?? "CSE",
  );
  const [categorySlug, setCategorySlug] = useState(
    initial?.tags[0]?.slug ?? taxonomy.categories[0]?.slug ?? "ai-ml",
  );
  const [tagline, setTagline] = useState(initial?.tagline ?? "");
  const [problem, setProblem] = useState(initial?.problem ?? "");
  const [solution, setSolution] = useState(initial?.solution ?? "");
  const [techs, setTechs] = useState<string[]>(initial?.techs ?? ["React", "TypeScript"]);
  const [newTech, setNewTech] = useState("");
  const [kind, setKind] = useState<ProjectKind>(initial?.kind ?? "team");
  const [collaborators, setCollaborators] = useState<TeamMemberDraft[]>(() => {
    if (!initial?.members?.length) return [];
    return initial.members
      .filter((m) => m.id !== state.viewer.id && m.role !== "lead")
      .slice(0, MAX_TEAM_COLLABORATORS)
      .map((m) => ({
        userId: m.id,
        name: m.name,
        rollNumber: m.rollNumber ?? "",
        roleLabel: m.roleLabel || "Collaborator",
        email: m.email ?? undefined,
      }));
  });
  const [memberEmailQuery, setMemberEmailQuery] = useState("");
  const [lookupResults, setLookupResults] = useState<ProfileLookupMatch[]>([]);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupAttempted, setLookupAttempted] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [achievements, setAchievements] = useState(
    initial?.achievements ?? [],
  );
  const [repoUrl, setRepoUrl] = useState(initial?.repoUrl ?? "");
  const [demoUrl, setDemoUrl] = useState(initial?.demoUrl ?? "");
  const [videoUrl, setVideoUrl] = useState(initial?.videoUrl ?? "");
  const [coverUrl, setCoverUrl] = useState(initial?.coverUrl ?? "");
  const [showcaseUrls, setShowcaseUrls] = useState<string[]>(() => {
    if (!initial?.images?.length) return [];
    const cover = initial.coverUrl ?? "";
    return initial.images
      .map((img) => img.url)
      .filter((url) => url && url !== cover)
      .slice(0, 3);
  });
  const [uploadingCover, setUploadingCover] = useState(false);
  const [uploadingShowcase, setUploadingShowcase] = useState(false);
  const [saving, setSaving] = useState(false);

  const isUploadingMedia = uploadingCover || uploadingShowcase;
  const step1Done = title.trim().length >= 3 && tagline.trim().length >= 10;
  const step2Done = problem.trim().length >= 15 || solution.trim().length >= 15;
  const step3Done = kind === "solo" || collaborators.length >= 1;
  const step4Done = Boolean(coverUrl) && showcaseUrls.length >= 2 && showcaseUrls.length <= 3;

  const cleanMemberQuery = memberEmailQuery.trim().toLowerCase();
  const canQueryMemberEmail =
    kind === "team" &&
    collaborators.length < MAX_TEAM_COLLABORATORS &&
    isValidEmailLookupPrefix(cleanMemberQuery);

  useEffect(() => {
    if (!canQueryMemberEmail) return;

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setLookupLoading(true);
      setLookupError(null);
      try {
        const res = await fetch(
          `/api/profiles/lookup?email=${encodeURIComponent(cleanMemberQuery)}`,
          {
            signal: controller.signal,
            cache: "no-store",
          },
        );
        const data = (await res.json().catch(() => null)) as
          | { ok?: boolean; error?: string; members?: ProfileLookupMatch[] }
          | null;
        if (!controller.signal.aborted) {
          if (!res.ok || !data?.ok) {
            setLookupResults([]);
            setLookupError(data?.error ?? `Lookup failed (HTTP ${res.status}).`);
          } else {
            setLookupResults(Array.isArray(data.members) ? data.members : []);
            setLookupError(null);
          }
          setLookupAttempted(true);
        }
      } catch {
        if (!controller.signal.aborted) {
          setLookupResults([]);
          setLookupError("Network error while searching teammate email.");
          setLookupAttempted(true);
        }
      } finally {
        if (!controller.signal.aborted) {
          setLookupLoading(false);
        }
      }
    }, 250);

    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [canQueryMemberEmail, cleanMemberQuery]);

  const handleSelectCollaborator = (match: ProfileLookupMatch) => {
    if (collaborators.length >= MAX_TEAM_COLLABORATORS) {
      toast.error(`Maximum of ${MAX_TEAM_COLLABORATORS} team collaborators allowed.`);
      return;
    }
    if (
      match.id === state.viewer.id ||
      collaborators.some(
        (m) =>
          (m.userId && m.userId === match.id) ||
          (m.email && m.email.toLowerCase() === match.email.toLowerCase()),
      )
    ) {
      toast.info(`${match.fullName} is already included in this team.`);
      return;
    }
    setCollaborators((prev) => [
      ...prev,
      {
        userId: match.id,
        name: match.fullName,
        rollNumber: match.rollNumber,
        roleLabel: "Collaborator",
        email: match.email,
      },
    ]);
    setMemberEmailQuery("");
    setLookupResults([]);
    setLookupAttempted(false);
  };

  const handleCoverUpload = async (file: File | undefined) => {
    if (!file) return;
    setUploadingCover(true);
    try {
      const uploaded = await uploadImageFile(file, "project-cover");
      if (!uploaded.ok) {
        toast.error(uploaded.error);
        return;
      }
      setCoverUrl(uploaded.url);
      if (uploaded.warning) {
        toast.warning(uploaded.warning);
      } else {
        toast.success("Cover photo uploaded to Cloudflare R2.");
      }
    } finally {
      setUploadingCover(false);
    }
  };

  const handleShowcaseUpload = async (files: FileList | null) => {
    if (!files?.length) return;
    const remainingSlots = 3 - showcaseUrls.length;
    if (remainingSlots <= 0) {
      toast.error("You can upload at most 3 project showcase photos.");
      return;
    }

    const picked = Array.from(files).slice(0, remainingSlots);
    if (files.length > remainingSlots) {
      toast.warning(`Only ${remainingSlots} showcase slot(s) remaining (maximum 3).`);
    }

    setUploadingShowcase(true);
    try {
      const added: string[] = [];
      for (const file of picked) {
        const uploaded = await uploadImageFile(file, "project-gallery");
        if (!uploaded.ok) {
          toast.error(uploaded.error);
          continue;
        }
        if (uploaded.warning) {
          toast.warning(uploaded.warning);
        }
        added.push(uploaded.url);
      }
      if (added.length) {
        setShowcaseUrls((prev) => [...prev, ...added].slice(0, 3));
        toast.success(`${added.length} showcase photo(s) uploaded.`);
      }
    } finally {
      setUploadingShowcase(false);
    }
  };

  const addTech = () => {
    const clean = newTech.trim();
    if (!clean) return;
    if (techs.length >= 8) {
      toast.error("Maximum 8 technology tags allowed.");
      return;
    }
    if (!techs.some((t) => t.toLowerCase() === clean.toLowerCase())) {
      setTechs((prev) => [...prev, clean]);
    }
    setNewTech("");
  };

  const handleSave = async (intent: "draft" | "submit") => {
    if (saving) return;
    if (isUploadingMedia) {
      toast.error("Please wait for photo uploads to complete.");
      return;
    }
    if (!title.trim()) {
      toast.error("Please enter a project title first.");
      return;
    }
    if (intent === "submit") {
      if (tagline.trim().length < 10) {
        toast.error("Short summary must be at least 10 characters to submit for verification.");
        return;
      }
      if (problem.trim().length < 10 && solution.trim().length < 10) {
        toast.error("Please describe the problem or technical abstract before submitting.");
        return;
      }
      if (kind === "team" && collaborators.length < 1) {
        toast.error("Search and select at least 1 team member by email (or switch to Individual).");
        return;
      }
      if (!coverUrl) {
        toast.error("Please upload 1 Cover Photo for your project.");
        return;
      }
      if (showcaseUrls.length < 2 || showcaseUrls.length > 3) {
        toast.error("Please upload 2 to 3 Project Showcase Photos below the cover photo.");
        return;
      }
    }

    const cleanTitle = title.trim();
    const galleryImages = [
      ...(coverUrl ? [{ url: coverUrl, alt: `${cleanTitle} cover photo` }] : []),
      ...showcaseUrls.map((url, idx) => ({
        url,
        alt: `${cleanTitle} showcase photo ${idx + 1}`,
      })),
    ];

    setSaving(true);
    try {
      const res = await actions.saveProject(
        {
          title: cleanTitle,
          departmentCode,
          categorySlug,
          tagline: tagline.trim() || "Draft engineering project on Build-X",
          problem: problem.trim(),
          solution: solution.trim(),
          kind,
          techs,
          teamMembers: kind === "team" ? collaborators : [],
          achievements: achievements.filter((achievement) => achievement.title.trim()),
          repoUrl,
          demoUrl,
          videoUrl,
          coverUrl: coverUrl || showcaseUrls[0] || undefined,
          images: galleryImages.length ? galleryImages : undefined,
        },
        intent,
        initial?.id,
      );

      if (!res.ok || !res.id) {
        toast.error(res.error ?? "Unable to save project.");
        return;
      }

      if (intent === "draft") {
        toast.success("Project saved as draft. You can continue anytime from Home or Your Projects.");
        router.push("/projects");
      } else {
        toast.success("Project uploaded as Unverified. Admin review will update its status.");
        router.push(`/projects/${res.id}`);
      }
    } finally {
      setSaving(false);
    }
  };

  const steps = [
    { num: 1, label: "Project Identity & Stack", done: step1Done, href: "#section-1" },
    { num: 2, label: "Problem & Abstract", done: step2Done, href: "#section-2" },
    { num: 3, label: "Team Attribution", done: step3Done, href: "#section-3" },
    { num: 4, label: "Media & Verification", done: step4Done, href: "#section-5" },
  ];

  return (
    <div className="grid min-w-0 items-start gap-6 lg:grid-cols-[290px_minmax(0,1fr)]">
      {/* Left Workflow Checklist Sidebar */}
      <aside className="bg-card border-border grid min-w-0 gap-4 rounded-2xl border p-5 shadow-xs lg:sticky lg:top-20">
        <div>
          <p className="text-muted-foreground text-[11px] font-semibold tracking-wider uppercase">
            Workflow Checklist
          </p>
          <h2 className="mt-1 text-base font-bold">Submission Steps</h2>
        </div>

        <nav aria-label="Submission steps" className="grid gap-2.5">
          {steps.map((s) => (
            <a
              key={s.num}
              href={s.href}
              className="border-border/80 hover:border-accent-brand/40 flex items-center gap-3 rounded-xl border p-3 text-sm font-medium transition-colors"
            >
              <span
                className={cn(
                  "flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-bold",
                  s.done
                    ? "bg-accent-brand text-white"
                    : "bg-primary text-primary-foreground",
                )}
              >
                {s.done ? <CheckCircle2 className="size-3.5" aria-hidden /> : s.num}
              </span>
              <span className="truncate">{s.label}</span>
            </a>
          ))}
        </nav>

        <div className="border-accent-brand/20 bg-accent-brand/5 rounded-xl border p-4">
          <div className="text-accent-brand flex items-center gap-1.5 text-xs font-bold">
            <Lightbulb className="size-4" aria-hidden />
            Admin Pro Tip
          </div>
          <p className="text-muted-foreground mt-1.5 text-xs leading-relaxed">
            Projects with clear problem statements, architecture tags, and working repository links
            complete Admin Verification in under 24 hours.
          </p>
        </div>
      </aside>

      {/* Right Multi-Section Form Card */}
      <form
        className="bg-card border-border grid w-full min-w-0 gap-8 overflow-x-clip rounded-2xl border p-6 shadow-xs sm:p-8"
        onSubmit={(e) => {
          e.preventDefault();
          void handleSave("submit");
        }}
      >
        <section id="section-1" className="grid gap-4">
          <h2 className="text-base font-bold">1. Project Identity &amp; Classification</h2>

          <FormField label="Project Title" htmlFor="p-title" required>
            <Input
              id="p-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Smart Campus Energy Grid"
              required
            />
          </FormField>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Department" htmlFor="p-dept">
              <select
                id="p-dept"
                className={selectClass}
                value={departmentCode}
                onChange={(e) => setDepartmentCode(e.target.value)}
              >
                {taxonomy.departments.map((d) => (
                  <option key={d.code} value={d.code}>
                    {d.code}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField label="Category" htmlFor="p-cat">
              <select
                id="p-cat"
                className={selectClass}
                value={categorySlug}
                onChange={(e) => setCategorySlug(e.target.value)}
              >
                {taxonomy.categories.map((c) => (
                  <option key={c.slug} value={c.slug}>
                    {c.name}
                  </option>
                ))}
              </select>
            </FormField>
          </div>

          <FormField
            label="Short Summary"
            htmlFor="p-tagline"
            hint={`${tagline.length}/220`}
            required
          >
            <Input
              id="p-tagline"
              maxLength={220}
              value={tagline}
              onChange={(e) => setTagline(e.target.value)}
              placeholder="One-sentence pitch explaining what your project builds and solves..."
            />
          </FormField>
        </section>

        <section id="section-2" className="grid gap-4 border-t pt-6">
          <h2 className="text-base font-bold">2. Problem Statement, Abstract &amp; Tech Stack</h2>

          <FormField label="Problem Statement" htmlFor="p-problem" hint={`${problem.length}/600`}>
            <Textarea
              id="p-problem"
              rows={3}
              maxLength={600}
              value={problem}
              onChange={(e) => setProblem(e.target.value)}
              placeholder="What campus or industry pain point does this project address?"
            />
          </FormField>

          <FormField
            label="Technical Abstract & Architecture"
            htmlFor="p-solution"
            hint={`${solution.length}/1600`}
          >
            <Textarea
              id="p-solution"
              rows={4}
              maxLength={1600}
              value={solution}
              onChange={(e) => setSolution(e.target.value)}
              placeholder="Describe sensors, ML models, APIs, datasets, and benchmarks..."
            />
          </FormField>

          <div className="grid gap-2">
            <label htmlFor="p-tech" className="text-sm font-medium">
              Technology Tags (up to 8)
            </label>
            {techs.length ? (
              <div className="flex flex-wrap gap-2">
                {techs.map((t) => (
                  <span
                    key={t}
                    className="bg-accent-brand/10 text-accent-brand inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold"
                  >
                    {t}
                    <button
                      type="button"
                      aria-label={`Remove ${t}`}
                      onClick={() => setTechs((prev) => prev.filter((item) => item !== t))}
                      className="hover:text-foreground"
                    >
                      <X className="size-3" aria-hidden />
                    </button>
                  </span>
                ))}
              </div>
            ) : null}

            <div className="flex gap-2">
              <Input
                id="p-tech"
                value={newTech}
                onChange={(e) => setNewTech(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addTech();
                  }
                }}
                placeholder="Add tech tag (e.g. PyTorch, ESP32, Docker)..."
              />
              <Button type="button" onClick={addTech} className="shrink-0">
                Add Tag
              </Button>
            </div>
          </div>
        </section>

        <section id="section-3" className="grid gap-4 border-t pt-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-bold">3. Team Attribution</h2>
            <div className="bg-muted inline-flex rounded-lg p-1 text-xs font-medium">
              <button
                type="button"
                onClick={() => setKind("solo")}
                className={cn(
                  "rounded-md px-3 py-1 transition",
                  kind === "solo"
                    ? "bg-card text-foreground shadow-2xs"
                    : "text-muted-foreground",
                )}
              >
                Individual
              </button>
              <button
                type="button"
                onClick={() => setKind("team")}
                className={cn(
                  "rounded-md px-3 py-1 transition",
                  kind === "team"
                    ? "bg-card text-foreground shadow-2xs"
                    : "text-muted-foreground",
                )}
              >
                Team (2–5)
              </button>
            </div>
          </div>

          {kind === "team" ? (
            <div className="grid gap-4">
              {/* Fixed Team Lead (3 fields only: Name, Email, Role) */}
              <div className="border-border/80 bg-muted/25 grid gap-3 rounded-xl border p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
                    <Lock className="text-muted-foreground size-3.5" aria-hidden />
                    Team Lead (Fixed)
                  </span>
                  <span className="bg-accent-brand/10 text-accent-brand rounded-full px-2 py-0.5 text-[11px] font-semibold">
                    Project Owner
                  </span>
                </div>
                <div className="grid min-w-0 gap-3 sm:grid-cols-3">
                  <FormField label="Name" htmlFor="lead-name">
                    <Input
                      id="lead-name"
                      value={state.viewer.fullName}
                      readOnly
                      disabled
                      className="bg-muted/60 cursor-not-allowed"
                    />
                  </FormField>
                  <FormField label="Email" htmlFor="lead-email">
                    <Input
                      id="lead-email"
                      type="email"
                      value={state.viewer.email}
                      readOnly
                      disabled
                      className="bg-muted/60 cursor-not-allowed"
                    />
                  </FormField>
                  <FormField label="Role" htmlFor="lead-role">
                    <Input
                      id="lead-role"
                      value="Team Lead"
                      readOnly
                      disabled
                      className="bg-muted/60 cursor-not-allowed"
                    />
                  </FormField>
                </div>
              </div>

              {/* Email-only Team Collaborator Search Bar (max 4 collaborators) */}
              <div className="grid gap-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label htmlFor="team-member-email-search" className="text-sm font-medium">
                    Add Team Member by Email
                  </label>
                  <span className="text-muted-foreground text-xs tabular-nums">
                    {collaborators.length} / {MAX_TEAM_COLLABORATORS} collaborators added (max 5 total)
                  </span>
                </div>

                {collaborators.length < MAX_TEAM_COLLABORATORS ? (
                  <div className="relative w-full min-w-0">
                    <div className="relative w-full min-w-0">
                      <Search
                        className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
                        aria-hidden
                      />
                      <Input
                        id="team-member-email-search"
                        type="search"
                        inputMode="email"
                        value={memberEmailQuery}
                        onChange={(e) => {
                          setMemberEmailQuery(e.target.value);
                          setLookupAttempted(false);
                          setLookupError(null);
                        }}
                        placeholder="Enter college email prefix (e.g. 2024csm, 2024csm.r1, or full email)"
                        className="pr-9 pl-9"
                        autoComplete="off"
                      />
                      {lookupLoading ? (
                        <Loader2
                          className="text-muted-foreground absolute top-1/2 right-3 size-4 -translate-y-1/2 animate-spin"
                          aria-hidden
                        />
                      ) : null}
                    </div>

                    {cleanMemberQuery.length > 0 && !canQueryMemberEmail ? (
                      <p className="text-muted-foreground mt-1.5 text-xs">
                        Specify the branch after the batch year (e.g.{" "}
                        <span className="font-mono">2024csm</span> or{" "}
                        <span className="font-mono">2024csm.r1</span>) or include{" "}
                        <span className="font-mono">@</span> to filter teammates.
                      </p>
                    ) : null}

                    {canQueryMemberEmail && (lookupResults.length > 0 || lookupAttempted || lookupError) ? (
                      <div
                        role="listbox"
                        aria-label="Matching team members by email"
                        className="bg-popover border-border mt-1.5 max-h-72 w-full max-w-full overflow-x-hidden overflow-y-auto rounded-xl border shadow-md"
                      >
                        {lookupError ? (
                          <p className="text-destructive px-3.5 py-2.5 text-xs font-medium">
                            {lookupError}
                          </p>
                        ) : lookupResults.length === 0 ? (
                          <p className="text-muted-foreground px-3.5 py-2.5 text-xs">
                            No registered Build-X account found matching &ldquo;{cleanMemberQuery}&rdquo;.
                          </p>
                        ) : (
                          <>
                            <div className="bg-muted/60 text-muted-foreground sticky top-0 z-10 border-b px-3.5 py-1.5 text-[11px] font-medium backdrop-blur-xs">
                              {lookupResults.length} matching teammate{lookupResults.length === 1 ? "" : "s"} — select a name to add
                            </div>
                            {lookupResults.map((match) => {
                              const alreadyAdded = collaborators.some(
                                (c) =>
                                  (c.userId && c.userId === match.id) ||
                                  (c.email && c.email.toLowerCase() === match.email.toLowerCase()),
                              );
                              return (
                                <button
                                  key={match.id}
                                  type="button"
                                  role="option"
                                  aria-selected={alreadyAdded}
                                  disabled={alreadyAdded}
                                  onClick={() => handleSelectCollaborator(match)}
                                  className="hover:bg-accent disabled:bg-muted/40 flex w-full min-w-0 items-center justify-between gap-3 border-b px-3.5 py-2.5 text-left transition last:border-b-0 disabled:cursor-not-allowed disabled:opacity-60"
                                >
                                  <div className="min-w-0 flex-1">
                                    <p className="truncate text-sm font-semibold">{match.fullName}</p>
                                    <p className="text-muted-foreground truncate text-xs">
                                      {match.email}
                                      {match.rollNumber ? ` · ${match.rollNumber}` : ""}
                                      {match.departmentCode ? ` · ${match.departmentCode}` : ""}
                                    </p>
                                  </div>
                                  <span className="text-accent-brand shrink-0 text-xs font-semibold">
                                    {alreadyAdded ? "Added" : "Select"}
                                  </span>
                                </button>
                              );
                            })}
                          </>
                        )}
                      </div>
                    ) : null}
                  </div>
                ) : (
                  <p className="border-border bg-muted/30 text-muted-foreground rounded-lg border px-3 py-2 text-xs">
                    Maximum of {MAX_TEAM_COLLABORATORS} collaborators reached (5 total team members including Team Lead). Remove a member to add someone else.
                  </p>
                )}
              </div>

              {/* Selected Team Collaborators (Name & Roll Number locked from DB; Role editable) */}
              {collaborators.length > 0 ? (
                <div className="grid gap-2.5">
                  {collaborators.map((member, idx) => (
                    <div
                      key={member.userId ?? `${member.name}-${idx}`}
                      className="border-border/80 bg-muted/20 grid min-w-0 items-end gap-3 rounded-xl border p-3.5 sm:grid-cols-[minmax(0,1fr)_160px_minmax(0,1fr)_auto]"
                    >
                      <FormField label="Member Name" htmlFor={`collab-name-${idx}`}>
                        <Input
                          id={`collab-name-${idx}`}
                          value={member.name}
                          readOnly
                          disabled
                          className="bg-muted/60 cursor-not-allowed"
                        />
                      </FormField>
                      <FormField label="Roll Number" htmlFor={`collab-roll-${idx}`}>
                        <Input
                          id={`collab-roll-${idx}`}
                          value={member.rollNumber || "—"}
                          readOnly
                          disabled
                          className="bg-muted/60 cursor-not-allowed"
                        />
                      </FormField>
                      <FormField label="Role in Project" htmlFor={`collab-role-${idx}`}>
                        <Input
                          id={`collab-role-${idx}`}
                          value={member.roleLabel}
                          onChange={(e) =>
                            setCollaborators((prev) =>
                              prev.map((m, i) =>
                                i === idx ? { ...m, roleLabel: e.target.value } : m,
                              ),
                            )
                          }
                          placeholder="e.g. Frontend Developer"
                        />
                      </FormField>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={`Remove ${member.name}`}
                        onClick={() =>
                          setCollaborators((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="text-danger hover:text-danger"
                      >
                        <Trash2 className="size-4" aria-hidden />
                      </Button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-muted-foreground rounded-xl border border-dashed px-3.5 py-3 text-xs">
                  No team collaborators selected yet. Search by registered email above and select a teammate&apos;s name to add them.
                </p>
              )}
            </div>
          ) : (
            <div className="border-border/80 bg-muted/30 rounded-xl border p-4 text-sm">
              Attributed solely to{" "}
              <span className="font-semibold">
                {state.viewer.fullName} ({state.viewer.rollNumber})
              </span>
              .
            </div>
          )}
        </section>

        <section id="section-4" className="grid gap-4 border-t pt-6">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold">
              <Trophy className="size-4" aria-hidden /> 4. Project Achievements
            </h2>
            <p className="text-muted-foreground mt-1 text-sm">
              Add awards, competition results, or other milestones this project has earned.
            </p>
          </div>

          {achievements.map((achievement, index) => (
            <div key={achievement.id} className="border-border/80 grid min-w-0 gap-3 rounded-xl border p-3 sm:grid-cols-[minmax(0,1fr)_180px_auto]">
              <div className="grid min-w-0 gap-2">
                <Input
                  aria-label="Achievement title"
                  value={achievement.title}
                  onChange={(e) =>
                    setAchievements((current) =>
                      current.map((item, i) =>
                        i === index ? { ...item, title: e.target.value } : item,
                      ),
                    )
                  }
                  placeholder="Achievement title"
                />
                <Input
                  aria-label="Achievement description"
                  value={achievement.description}
                  onChange={(e) =>
                    setAchievements((current) =>
                      current.map((item, i) =>
                        i === index ? { ...item, description: e.target.value } : item,
                      ),
                    )
                  }
                  placeholder="Short description (optional)"
                />
              </div>
              <Input
                type="date"
                aria-label="Achievement date"
                value={achievement.receivedAt}
                onChange={(e) =>
                  setAchievements((current) =>
                    current.map((item, i) =>
                      i === index ? { ...item, receivedAt: e.target.value } : item,
                    ),
                  )
                }
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Remove achievement"
                onClick={() =>
                  setAchievements((current) => current.filter((_, i) => i !== index))
                }
                className="text-danger hover:text-danger"
              >
                <Trash2 className="size-4" aria-hidden />
              </Button>
            </div>
          ))}

          <Button
            type="button"
            variant="outline"
            className="w-fit"
            onClick={() =>
              setAchievements((current) => [
                ...current,
                {
                  id: `achievement-${crypto.randomUUID()}`,
                  title: "",
                  description: "",
                  receivedAt: new Date().toISOString().slice(0, 10),
                },
              ])
            }
          >
            <Plus className="size-4" aria-hidden /> Add Achievement
          </Button>
        </section>

        <section id="section-5" className="grid gap-4 border-t pt-6">
          <h2 className="text-base font-bold">5. Repository Links &amp; Cover Preview</h2>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="GitHub Repository URL" htmlFor="p-repo">
              <Input
                id="p-repo"
                type="url"
                value={repoUrl}
                onChange={(e) => setRepoUrl(e.target.value)}
                placeholder="https://github.com/..."
              />
            </FormField>
            <FormField label="Deployed Demo URL (optional)" htmlFor="p-demo">
              <Input
                id="p-demo"
                type="url"
                value={demoUrl}
                onChange={(e) => setDemoUrl(e.target.value)}
                placeholder="https://my-build.campus.dev"
              />
            </FormField>
          </div>

          <FormField
            label="Demo Video Link (Upload Drive link)"
            htmlFor="p-video"
            description="Upload your demo video to Google Drive, enable link access ('Anyone with the link'), and paste the Drive URL here (YouTube and Loom links are also supported)."
          >
            <Input
              id="p-video"
              type="url"
              value={videoUrl}
              onChange={(e) => setVideoUrl(e.target.value)}
              placeholder="https://drive.google.com/file/d/.../view"
            />
          </FormField>

          <div className="grid gap-5 border-t pt-4">
            {/* Cover Photo Upload (1 photo) */}
            <div className="grid gap-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-sm font-semibold">
                    Upload Cover Photo <span className="text-destructive">*</span>
                  </span>
                  <p className="text-muted-foreground text-xs">
                    Primary thumbnail shown on cards and first in the project gallery (PNG, JPG, JPEG, WebP up to 5 MB).
                  </p>
                </div>
                <span className="bg-muted text-muted-foreground rounded-full px-2.5 py-0.5 text-[11px] font-medium">
                  {coverUrl ? "1 / 1 Uploaded" : "0 / 1 Required"}
                </span>
              </div>

              {coverUrl ? (
                <div className="border-border bg-muted/20 relative overflow-hidden rounded-xl border sm:max-w-md">
                  <div className="aspect-video w-full overflow-hidden">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={coverUrl}
                      alt="Uploaded project cover photo"
                      className="size-full object-cover"
                    />
                  </div>
                  <div className="bg-background/90 flex items-center justify-between gap-2 border-t px-3 py-2">
                    <span className="text-xs font-medium">Cover Photo</span>
                    <div className="flex items-center gap-2">
                      <label className="border-border hover:bg-accent inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition">
                        {uploadingCover ? (
                          <Loader2 className="size-3.5 animate-spin" aria-hidden />
                        ) : (
                          <Upload className="size-3.5" aria-hidden />
                        )}
                        Replace
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          disabled={uploadingCover}
                          className="sr-only"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            e.target.value = "";
                            void handleCoverUpload(file);
                          }}
                        />
                      </label>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="text-destructive hover:text-destructive h-7 px-2 text-xs"
                        onClick={() => setCoverUrl("")}
                      >
                        <Trash2 className="size-3.5" aria-hidden /> Remove
                      </Button>
                    </div>
                  </div>
                </div>
              ) : (
                <label
                  className={cn(
                    "border-border bg-muted/20 hover:bg-muted/40 flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-6 py-8 text-center transition",
                    uploadingCover && "pointer-events-none opacity-60",
                  )}
                >
                  {uploadingCover ? (
                    <Loader2 className="text-accent-brand size-7 animate-spin" aria-hidden />
                  ) : (
                    <Upload className="text-accent-brand size-7" aria-hidden />
                  )}
                  <div className="space-y-0.5">
                    <p className="text-sm font-semibold">
                      {uploadingCover ? "Uploading Cover Photo to R2..." : "Click to Upload Cover Photo"}
                    </p>
                    <p className="text-muted-foreground text-xs">
                      Stored securely in Cloudflare R2 · Recommended 16:9 landscape
                    </p>
                  </div>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    disabled={uploadingCover}
                    className="sr-only"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = "";
                      void handleCoverUpload(file);
                    }}
                  />
                </label>
              )}
            </div>

            {/* Project Detail Showcase Photos (2 to 3 images -> 3 to 4 total with cover) */}
            <div className="grid gap-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-sm font-semibold">
                    Upload Project Showcase Photos (2–3 Photos) <span className="text-destructive">*</span>
                  </span>
                  <p className="text-muted-foreground text-xs">
                    Upload 2 to 3 additional screenshots, hardware photos, or diagrams for the project gallery (3 to 4 total photos including Cover Photo).
                  </p>
                </div>
                <span className="bg-muted text-muted-foreground rounded-full px-2.5 py-0.5 text-[11px] font-medium tabular-nums">
                  {showcaseUrls.length} / 3 Showcase · {(coverUrl ? 1 : 0) + showcaseUrls.length} Total
                </span>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                {showcaseUrls.map((url, idx) => (
                  <div
                    key={`${url}-${idx}`}
                    className="border-border bg-muted/20 relative overflow-hidden rounded-xl border"
                  >
                    <div className="aspect-video w-full overflow-hidden">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={url}
                        alt={`Project showcase photo ${idx + 1}`}
                        className="size-full object-cover"
                      />
                    </div>
                    <div className="bg-background/90 flex items-center justify-between border-t px-2.5 py-1.5">
                      <span className="text-muted-foreground text-xs font-medium">
                        Showcase #{idx + 1}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setShowcaseUrls((prev) => prev.filter((_, itemIdx) => itemIdx !== idx))
                        }
                        aria-label={`Remove showcase photo ${idx + 1}`}
                        className="text-destructive hover:bg-destructive/10 inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-xs font-medium transition"
                      >
                        <X className="size-3.5" aria-hidden /> Remove
                      </button>
                    </div>
                  </div>
                ))}

                {showcaseUrls.length < 3 ? (
                  <label
                    className={cn(
                      "border-border bg-muted/20 hover:bg-muted/40 flex aspect-video cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed p-4 text-center transition",
                      uploadingShowcase && "pointer-events-none opacity-60",
                    )}
                  >
                    {uploadingShowcase ? (
                      <Loader2 className="text-accent-brand size-6 animate-spin" aria-hidden />
                    ) : (
                      <ImagePlus className="text-accent-brand size-6" aria-hidden />
                    )}
                    <div className="space-y-0.5">
                      <p className="text-xs font-semibold">
                        {uploadingShowcase
                          ? "Uploading Showcase..."
                          : `Add Showcase Photo (${showcaseUrls.length}/3)`}
                      </p>
                      <p className="text-muted-foreground text-[11px]">
                        Select up to {3 - showcaseUrls.length} image(s)
                      </p>
                    </div>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      multiple
                      disabled={uploadingShowcase}
                      className="sr-only"
                      onChange={(e) => {
                        const fileList = e.target.files;
                        void handleShowcaseUpload(fileList).then(() => {
                          e.target.value = "";
                        });
                      }}
                    />
                  </label>
                ) : null}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-3 border-t pt-4">
            <Button
              type="button"
              variant="outline"
              disabled={isUploadingMedia || saving}
              onClick={() => void handleSave("draft")}
            >
              {saving ? (
                <Loader2 className="size-4 animate-spin" aria-hidden />
              ) : (
                <Save className="size-4" aria-hidden />
              )}
              Save as Draft
            </Button>
            <Button
              type="submit"
              disabled={isUploadingMedia || saving}
              className="bg-accent-brand hover:bg-accent-brand/90 text-white"
            >
              {saving ? (
                <Loader2 className="size-4 animate-spin" aria-hidden />
              ) : (
                <ShieldCheck className="size-4" aria-hidden />
              )}
              Upload Project
            </Button>
          </div>
        </section>
      </form>
    </div>
  );
}
