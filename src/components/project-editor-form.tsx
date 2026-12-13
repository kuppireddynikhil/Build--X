"use client";

import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { Input, Textarea } from "@/components/ui/input";
import { toast } from "@/components/ui/sonner";
import { uploadImageFile } from "@/lib/storage/client-upload";
import { useStudentStore } from "@/lib/student-store";
import type { ProjectKind, StudentProject } from "@/lib/types";
import { cn } from "@/lib/utils";
import {
  CheckCircle2,
  ImagePlus,
  Lightbulb,
  Loader2,
  Plus,
  Save,
  ShieldCheck,
  Trash2,
  Trophy,
  Upload,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

const selectClass =
  "h-10 w-full rounded-lg border bg-background px-3 text-sm shadow-2xs focus-visible:outline-2 focus-visible:outline-ring";

type TeamMemberDraft = {
  name: string;
  rollNumber: string;
  roleLabel: string;
  email: string;
  linkedinUrl: string;
  githubUrl: string;
};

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
  const [teamMembers, setTeamMembers] = useState<TeamMemberDraft[]>(
    initial?.members.length
      ? initial.members.map((m) => ({
          name: m.name,
          rollNumber: m.rollNumber ?? "",
          roleLabel: m.roleLabel,
          email: m.email ?? "",
          linkedinUrl: m.linkedinUrl ?? "",
          githubUrl: m.githubUrl ?? "",
        }))
      : [
          {
            name: state.viewer.fullName,
            rollNumber: state.viewer.rollNumber,
            roleLabel: "Team Lead",
            email: state.viewer.email,
            linkedinUrl: state.viewer.linkedinUrl,
            githubUrl: state.viewer.githubUrl,
          },
          {
            name: "P. Harsha",
            rollNumber: "22B81A6614",
            roleLabel: "Co-Developer",
            email: "",
            linkedinUrl: "",
            githubUrl: "",
          },
        ],
  );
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

  const isUploadingMedia = uploadingCover || uploadingShowcase;
  const step1Done = title.trim().length >= 3 && tagline.trim().length >= 10;
  const step2Done = problem.trim().length >= 15 || solution.trim().length >= 15;
  const step3Done = kind === "solo" || teamMembers.length >= 2;
  const step4Done = Boolean(coverUrl) && showcaseUrls.length >= 2 && showcaseUrls.length <= 3;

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

  const handleSave = (intent: "draft" | "submit") => {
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

    const id = actions.saveProject(
      {
        title: cleanTitle,
        departmentCode,
        categorySlug,
        tagline: tagline.trim() || "Draft engineering project on Build-X",
        problem: problem.trim(),
        solution: solution.trim(),
        kind,
        techs,
        teamMembers: kind === "team" ? teamMembers.filter((m) => m.name.trim()) : [],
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

    if (intent === "draft") {
      toast.success("Project saved as draft. You can continue anytime from Home or Your Projects.");
      router.push("/projects");
    } else {
      toast.success("Project uploaded as Unverified. Admin review will update its status.");
      router.push(`/projects/${id}`);
    }
  };

  const steps = [
    { num: 1, label: "Project Identity & Stack", done: step1Done, href: "#section-1" },
    { num: 2, label: "Problem & Abstract", done: step2Done, href: "#section-2" },
    { num: 3, label: "Team Attribution", done: step3Done, href: "#section-3" },
    { num: 4, label: "Media & Verification", done: step4Done, href: "#section-5" },
  ];

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[290px_minmax(0,1fr)]">
      {/* Left Workflow Checklist Sidebar */}
      <aside className="bg-card border-border grid gap-4 rounded-2xl border p-5 shadow-xs lg:sticky lg:top-20">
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
        className="bg-card border-border grid gap-8 rounded-2xl border p-6 shadow-xs sm:p-8"
        onSubmit={(e) => {
          e.preventDefault();
          handleSave("submit");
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
            <div className="grid gap-2.5">
              {teamMembers.map((member, idx) => (
                <div
                  key={idx}
                  className="border-border/80 bg-muted/20 grid items-start gap-2 rounded-xl border p-3 sm:grid-cols-[1fr_140px_1fr_auto]"
                >
                  <div className="grid gap-2">
                    <Input
                      value={member.name}
                      aria-label="Collaborator name"
                      onChange={(e) =>
                        setTeamMembers((prev) =>
                          prev.map((m, i) => (i === idx ? { ...m, name: e.target.value } : m)),
                        )
                      }
                      placeholder="Full Name"
                    />
                    <Input
                      value={member.email}
                      type="email"
                      aria-label="Collaborator email"
                      onChange={(e) =>
                        setTeamMembers((prev) =>
                          prev.map((m, i) => (i === idx ? { ...m, email: e.target.value } : m)),
                        )
                      }
                      placeholder="Campus Email"
                    />
                  </div>
                  <div className="grid gap-2">
                    <Input
                      value={member.rollNumber}
                      aria-label="Roll number"
                      onChange={(e) =>
                        setTeamMembers((prev) =>
                          prev.map((m, i) => (i === idx ? { ...m, rollNumber: e.target.value } : m)),
                        )
                      }
                      placeholder="Roll Number"
                    />
                    <Input
                      value={member.linkedinUrl}
                      type="url"
                      aria-label="Collaborator LinkedIn"
                      onChange={(e) =>
                        setTeamMembers((prev) =>
                          prev.map((m, i) => (i === idx ? { ...m, linkedinUrl: e.target.value } : m)),
                        )
                      }
                      placeholder="LinkedIn URL"
                    />
                  </div>
                  <div className="grid gap-2">
                    <Input
                      value={member.roleLabel}
                      aria-label="Role label"
                      onChange={(e) =>
                        setTeamMembers((prev) =>
                          prev.map((m, i) => (i === idx ? { ...m, roleLabel: e.target.value } : m)),
                        )
                      }
                      placeholder="Role (e.g. Co-Developer)"
                    />
                    <Input
                      value={member.githubUrl}
                      type="url"
                      aria-label="Collaborator GitHub"
                      onChange={(e) =>
                        setTeamMembers((prev) =>
                          prev.map((m, i) => (i === idx ? { ...m, githubUrl: e.target.value } : m)),
                        )
                      }
                      placeholder="GitHub URL"
                    />
                  </div>
                  {idx > 0 ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label="Remove collaborator"
                      onClick={() =>
                        setTeamMembers((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="text-danger hover:text-danger"
                    >
                      <Trash2 className="size-4" aria-hidden />
                    </Button>
                  ) : (
                    <span className="text-muted-foreground hidden px-2 text-xs sm:inline">Lead</span>
                  )}
                </div>
              ))}

              {teamMembers.length < 5 ? (
                <button
                  type="button"
                  onClick={() =>
                    setTeamMembers((prev) => [
                      ...prev,
                      {
                        name: "",
                        rollNumber: "",
                        roleLabel: "Collaborator",
                        email: "",
                        linkedinUrl: "",
                        githubUrl: "",
                      },
                    ])
                  }
                  className="text-accent-brand inline-flex w-fit items-center gap-1.5 text-xs font-semibold hover:underline"
                >
                  <Plus className="size-3.5" aria-hidden />
                  Add Team Collaborator ({teamMembers.length}/5)
                </button>
              ) : null}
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
            <div key={achievement.id} className="border-border/80 grid gap-3 rounded-xl border p-3 sm:grid-cols-[1fr_180px_auto]">
              <div className="grid gap-2">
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
              disabled={isUploadingMedia}
              onClick={() => handleSave("draft")}
            >
              <Save className="size-4" aria-hidden />
              Save as Draft
            </Button>
            <Button
              type="submit"
              disabled={isUploadingMedia}
              className="bg-accent-brand hover:bg-accent-brand/90 text-white"
            >
              <ShieldCheck className="size-4" aria-hidden />
              Upload Project
            </Button>
          </div>
        </section>
      </form>
    </div>
  );
}
