"use client";

import { FileUploader } from "@buildx/ui/blocks/file-uploader";
import { StatusBadge } from "@buildx/ui/blocks/status-badge";
import { Badge } from "@buildx/ui/components/badge";
import { Button } from "@buildx/ui/components/button";
import { Card, CardContent } from "@buildx/ui/components/card";
import { FormField } from "@buildx/ui/components/form-field";
import { Input, Textarea } from "@buildx/ui/components/input";
import { toast } from "@buildx/ui/components/sonner";
import { cn } from "@buildx/ui/lib/utils";
import { isAllowedEmailDomain } from "@buildx/utils";
import { Check, Lightbulb, Plus, Save, ShieldCheck, Trash2, X } from "lucide-react";
import { useAction } from "next-safe-action/hooks";
import { useState } from "react";
import { fieldError, firstError } from "@/lib/action-errors";
import { presignUploadAction } from "@/lib/actions/uploads";
import { createProjectAction, revokeTeamInviteAction, updateProjectAction } from "../actions";

const selectClass =
  "h-9 w-full min-w-0 rounded-md border bg-background px-3 text-sm shadow-xs focus-visible:outline-2 focus-visible:outline-ring";

type DeptOption = { id: string; label: string };
type TaxonomyOption = { slug: string; name: string };
type TeammateDraft = { name: string; roleLabel: string; email: string; departmentId: string };
type UploadedImage = { url: string; storageKey?: string; alt?: string };

export type ProjectFormInitial = {
  id: string;
  title: string;
  tagline: string;
  problem: string;
  solution: string;
  impact: string;
  departmentId: string;
  kind: "solo" | "team";
  repoUrl: string;
  demoUrl: string;
  videoUrl: string;
  coverUrl: string;
  categories: string[];
  tags: string[];
  techStack: string[];
  images: UploadedImage[];
  existingMembers: { id: string; name: string; role: string; roleLabel: string | null }[];
  pendingInvites: {
    id: string;
    email: string;
    inviteeName: string | null;
    roleLabel: string | null;
    status: string;
  }[];
};

const STEPS = [
  { id: "step-identity", num: 1, label: "Project Identity & Stack" },
  { id: "step-problem", num: 2, label: "Problem & Abstract" },
  { id: "step-team", num: 3, label: "Team Attribution" },
  { id: "step-media", num: 4, label: "Media & Verification" },
] as const;

export function NewProjectForm({
  departments,
  categories,
  techStacks,
  allowedDomains,
  currentUser,
  initial,
}: {
  departments: DeptOption[];
  categories: TaxonomyOption[];
  techStacks: TaxonomyOption[];
  allowedDomains: string[];
  currentUser: {
    name: string;
    email: string;
    rollNumber: string | null;
    departmentId: string | null;
    departmentLabel: string | null;
  };
  initial?: ProjectFormInitial;
}) {
  const isEdit = !!initial;
  const [kind, setKind] = useState<"solo" | "team">(initial?.kind ?? "team");
  const [title, setTitle] = useState(initial?.title ?? "");
  const [tagline, setTagline] = useState(initial?.tagline ?? "");
  const [problem, setProblem] = useState(initial?.problem ?? "");
  const [solution, setSolution] = useState(initial?.solution ?? "");
  const [impact, setImpact] = useState(initial?.impact ?? "");
  const [departmentId, setDepartmentId] = useState(
    initial?.departmentId ?? currentUser.departmentId ?? "",
  );
  const [primaryCategory, setPrimaryCategory] = useState(
    initial?.categories[0] ?? categories[0]?.slug ?? "",
  );
  const [selectedTechs, setSelectedTechs] = useState<string[]>(initial?.techStack ?? []);
  const [techInput, setTechInput] = useState("");
  const [teammates, setTeammates] = useState<TeammateDraft[]>(
    isEdit
      ? []
      : [
          {
            name: "",
            roleLabel: "Co-Developer",
            email: "",
            departmentId: currentUser.departmentId ?? "",
          },
        ],
  );
  const [images, setImages] = useState<UploadedImage[]>(initial?.images ?? []);
  const [coverUrl, setCoverUrl] = useState<string>(initial?.coverUrl ?? "");
  const [videoUrl, setVideoUrl] = useState<string>(initial?.videoUrl ?? "");
  const [clientError, setClientError] = useState<string | null>(null);
  const [submitMode, setSubmitMode] = useState<"draft" | "submit">("draft");
  const [activeStep, setActiveStep] = useState<string>("step-identity");

  const createAction = useAction(createProjectAction);
  const updateAction = useAction(updateProjectAction);
  const revokeInvite = useAction(revokeTeamInviteAction, {
    onSuccess: () => toast.success("Invite revoked."),
    onError: ({ error }) => toast.error(firstError(error) ?? "Could not revoke invite."),
  });

  const activeResult = isEdit ? updateAction.result : createAction.result;
  const isPending = createAction.isPending || updateAction.isPending;
  const fe = (k: string) => fieldError(activeResult, k);

  const handlePresign = async (
    uploadKind: "projectImage" | "projectVideo",
    file: { name: string; type: string; size: number },
  ) => {
    const res = await presignUploadAction({ kind: uploadKind, ...file });
    if (!res?.data) {
      throw new Error(firstError(res) ?? "Upload could not be started.");
    }
    return { uploadUrl: res.data.uploadUrl, key: res.data.key, publicUrl: res.data.publicUrl };
  };

  const addTechTag = (raw: string) => {
    const clean = raw.trim();
    if (!clean) return;
    if (selectedTechs.length >= 12) {
      toast.error("Maximum 12 technology tags allowed.");
      return;
    }
    if (!selectedTechs.some((t) => t.toLowerCase() === clean.toLowerCase())) {
      setSelectedTechs((prev) => [...prev, clean]);
    }
    setTechInput("");
  };

  const addTeammateRow = () => {
    const existingCount = isEdit ? (initial?.existingMembers.length ?? 1) : 1;
    const maxExtra = Math.max(0, 5 - existingCount);
    if (teammates.length >= maxExtra) {
      toast.error("Team size cannot exceed 5 members including Team Lead.");
      return;
    }
    setTeammates((prev) => [
      ...prev,
      {
        name: "",
        roleLabel: "Team Member",
        email: "",
        departmentId: currentUser.departmentId ?? "",
      },
    ]);
  };

  const handleSubmit = (mode: "draft" | "submit", formEl: HTMLFormElement) => {
    setClientError(null);
    setSubmitMode(mode);
    const fd = new FormData(formEl);
    const s = (k: string) => String(fd.get(k) ?? "");

    let teamMembersPayload: {
      name: string;
      email: string;
      roleLabel: string;
      departmentId?: string;
    }[] = [];

    if (kind === "team") {
      const filled = isEdit ? teammates.filter((t) => t.email.trim() || t.name.trim()) : teammates;

      if (!isEdit && filled.length < 1) {
        return setClientError(
          "Team projects require at least 1 teammate (2–5 total including Team Lead).",
        );
      }

      const seen = new Set<string>([currentUser.email.trim().toLowerCase()]);
      for (let i = 0; i < filled.length; i += 1) {
        const m = filled[i]!;
        const email = m.email.trim().toLowerCase();
        if (!m.name.trim() || m.name.trim().length < 2) {
          return setClientError(`Collaborator ${i + 1}: enter full name.`);
        }
        if (!m.roleLabel.trim() || m.roleLabel.trim().length < 2) {
          return setClientError(`Collaborator ${i + 1}: enter project role.`);
        }
        if (!isAllowedEmailDomain(email, allowedDomains)) {
          return setClientError(
            `Collaborator ${i + 1} (${email || "empty"}): use a college email (${allowedDomains.map((d) => `@${d}`).join(", ")}).`,
          );
        }
        if (email === currentUser.email.trim().toLowerCase()) {
          return setClientError(
            "You are already the Team Lead. Remove your own email from collaborator rows.",
          );
        }
        if (seen.has(email)) {
          return setClientError(`Duplicate email address: ${email}.`);
        }
        seen.add(email);
      }

      teamMembersPayload = filled.map((m) => ({
        name: m.name.trim(),
        email: m.email.trim().toLowerCase(),
        roleLabel: m.roleLabel.trim(),
        departmentId: m.departmentId || undefined,
      }));
    }

    const mediaPayload = images.map((img) => ({
      kind: "image" as const,
      url: img.url,
      storageKey: img.storageKey,
      alt: img.alt,
    }));

    const payload = {
      title: title.trim(),
      tagline: tagline.trim(),
      problem: problem.trim() || undefined,
      solution: solution.trim() || undefined,
      impact: impact.trim() || undefined,
      departmentId,
      kind,
      repoUrl: s("repoUrl"),
      demoUrl: s("demoUrl"),
      videoUrl: videoUrl.trim(),
      coverUrl: coverUrl || images[0]?.url || "",
      techStack: selectedTechs,
      categories: primaryCategory ? [primaryCategory] : [],
      tags: [],
      media: mediaPayload,
      submitNow: mode === "submit",
    };

    if (isEdit && initial) {
      updateAction.execute({
        ...payload,
        id: initial.id,
        teamMembers: teamMembersPayload.length ? teamMembersPayload : undefined,
      });
    } else {
      createAction.execute({
        ...payload,
        teamMembers: teamMembersPayload,
        inviteEmails: [],
      });
    }
  };

  const totalTeamMembersShown =
    (isEdit ? (initial?.existingMembers.length ?? 1) : 1) + teammates.length;

  return (
    <div className="grid min-w-0 gap-6 lg:grid-cols-[260px_minmax(0,1fr)]">
      <aside className="grid content-start gap-4 lg:sticky lg:top-20">
        <Card>
          <CardContent className="grid gap-3 pt-5">
            <p className="text-muted-foreground text-[11px] font-semibold tracking-wider uppercase">
              Workflow Checklist
            </p>
            <h2 className="text-base font-semibold">Submission Steps</h2>

            <nav aria-label="Submission steps" className="grid gap-2">
              {STEPS.map((st) => {
                const active = activeStep === st.id;
                return (
                  <a
                    key={st.id}
                    href={`#${st.id}`}
                    onClick={() => setActiveStep(st.id)}
                    className={cn(
                      "flex items-center gap-2.5 rounded-lg border px-3 py-2.5 text-sm font-medium transition",
                      active
                        ? "border-primary/40 bg-primary/8 text-foreground"
                        : "hover:bg-accent text-muted-foreground",
                    )}
                  >
                    <span
                      className={cn(
                        "flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold",
                        active ? "bg-accent-brand text-white" : "bg-muted text-muted-foreground",
                      )}
                    >
                      {st.num}
                    </span>
                    <span className="truncate">{st.label}</span>
                  </a>
                );
              })}
            </nav>

            <div className="border-info/30 bg-info/5 mt-2 rounded-lg border p-3 text-xs leading-relaxed">
              <p className="text-info mb-1 flex items-center gap-1.5 font-semibold">
                <Lightbulb className="size-3.5" aria-hidden />
                Admin Pro Tip
              </p>
              <p className="text-muted-foreground">
                Projects with clear problem statements, architecture tags, working repository links,
                and cover previews pass verification faster.
              </p>
            </div>
          </CardContent>
        </Card>
      </aside>

      <form
        className="min-w-0"
        onSubmit={(e) => {
          e.preventDefault();
          handleSubmit(submitMode, e.currentTarget);
        }}
      >
        <Card className="min-w-0">
          <CardContent className="grid gap-8 pt-6">
            {/* 1. Project Identity & Classification */}
            <section id="step-identity" className="grid scroll-mt-20 gap-4">
              <h2 className="text-base font-semibold">1. Project Identity & Classification</h2>

              <FormField id="title" label="Project Title *" error={fe("title")}>
                <Input
                  id="title"
                  name="title"
                  required
                  maxLength={100}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Smart Campus Energy Grid"
                />
              </FormField>

              <div className="grid gap-4 sm:grid-cols-2">
                <FormField id="departmentId" label="Department *" error={fe("departmentId")}>
                  <select
                    id="departmentId"
                    name="departmentId"
                    className={selectClass}
                    required
                    value={departmentId}
                    onChange={(e) => setDepartmentId(e.target.value)}
                  >
                    <option value="" disabled>
                      Select department
                    </option>
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.label}
                      </option>
                    ))}
                  </select>
                </FormField>

                <FormField id="category" label="Category">
                  <select
                    id="category"
                    className={selectClass}
                    value={primaryCategory}
                    onChange={(e) => setPrimaryCategory(e.target.value)}
                  >
                    <option value="">Select category</option>
                    {categories.map((c) => (
                      <option key={c.slug} value={c.slug}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </FormField>
              </div>

              <div className="grid gap-1.5">
                <div className="flex items-center justify-between text-sm">
                  <label htmlFor="tagline" className="font-medium">
                    Short Summary *
                  </label>
                  <span className="text-muted-foreground text-xs tabular-nums">
                    {tagline.length}/160
                  </span>
                </div>
                <Input
                  id="tagline"
                  name="tagline"
                  required
                  maxLength={160}
                  value={tagline}
                  onChange={(e) => setTagline(e.target.value)}
                  placeholder="One-sentence pitch explaining what your project builds and solves…"
                />
                {fe("tagline") ? <p className="text-danger text-xs">{fe("tagline")}</p> : null}
              </div>
            </section>

            {/* 2. Problem Statement, Abstract & Tech Stack */}
            <section id="step-problem" className="grid scroll-mt-20 gap-4 border-t pt-6">
              <h2 className="text-base font-semibold">
                2. Problem Statement, Abstract & Tech Stack
              </h2>

              <div className="grid gap-1.5">
                <div className="flex items-center justify-between text-sm">
                  <label htmlFor="problem" className="font-medium">
                    Problem Statement
                  </label>
                  <span className="text-muted-foreground text-xs tabular-nums">
                    {problem.length}/4000
                  </span>
                </div>
                <Textarea
                  id="problem"
                  name="problem"
                  rows={3}
                  maxLength={4000}
                  value={problem}
                  onChange={(e) => setProblem(e.target.value)}
                  placeholder="What campus or industry pain point does this project address?"
                />
                {fe("problem") ? <p className="text-danger text-xs">{fe("problem")}</p> : null}
              </div>

              <FormField id="solution" label="Technical Abstract & Solution" error={fe("solution")}>
                <Textarea
                  id="solution"
                  name="solution"
                  rows={4}
                  maxLength={4000}
                  value={solution}
                  onChange={(e) => setSolution(e.target.value)}
                  placeholder="Describe sensors, ML models, APIs, datasets, and benchmarks…"
                />
              </FormField>

              <FormField id="impact" label="Impact & Outcomes (optional)" error={fe("impact")}>
                <Textarea
                  id="impact"
                  name="impact"
                  rows={2}
                  maxLength={4000}
                  value={impact}
                  onChange={(e) => setImpact(e.target.value)}
                  placeholder="Who benefits, and what measurable results did you achieve?"
                />
              </FormField>

              <div className="grid gap-2.5">
                <span className="text-sm font-medium">
                  Technology Tags ({selectedTechs.length}/12)
                </span>
                {selectedTechs.length ? (
                  <div className="flex flex-wrap gap-1.5">
                    {selectedTechs.map((t) => (
                      <Badge key={t} variant="secondary" className="gap-1 pr-1.5">
                        {t}
                        <button
                          type="button"
                          aria-label={`Remove ${t}`}
                          onClick={() =>
                            setSelectedTechs((prev) => prev.filter((item) => item !== t))
                          }
                          className="hover:text-danger rounded-full p-0.5"
                        >
                          <X className="size-3" aria-hidden />
                        </button>
                      </Badge>
                    ))}
                  </div>
                ) : null}

                <div className="flex gap-2">
                  <Input
                    value={techInput}
                    onChange={(e) => setTechInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        addTechTag(techInput);
                      }
                    }}
                    placeholder="Add tech tag (e.g. PyTorch, ESP32, Docker)…"
                    aria-label="Add technology tag"
                  />
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => addTechTag(techInput)}
                    className="shrink-0"
                  >
                    Add Tag
                  </Button>
                </div>

                {techStacks.length ? (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {techStacks.slice(0, 10).map((t) => {
                      const active = selectedTechs.includes(t.name);
                      return (
                        <button
                          key={t.slug}
                          type="button"
                          onClick={() =>
                            active
                              ? setSelectedTechs((prev) => prev.filter((x) => x !== t.name))
                              : addTechTag(t.name)
                          }
                          className={cn(
                            "rounded-md border px-2 py-0.5 text-xs transition",
                            active
                              ? "border-primary bg-primary/10 text-primary font-medium"
                              : "text-muted-foreground hover:bg-accent",
                          )}
                        >
                          {active ? <Check className="mr-1 inline size-3" aria-hidden /> : "+ "}
                          {t.name}
                        </button>
                      );
                    })}
                  </div>
                ) : null}
              </div>
            </section>

            {/* 3. Team Attribution */}
            <section id="step-team" className="grid scroll-mt-20 gap-4 border-t pt-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-base font-semibold">3. Team Attribution</h2>
                {!isEdit ? (
                  <div className="bg-muted inline-flex rounded-lg p-1">
                    {(
                      [
                        { value: "solo", label: "Individual" },
                        { value: "team", label: "Team (2–5)" },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        aria-pressed={kind === opt.value}
                        onClick={() => setKind(opt.value)}
                        className={cn(
                          "rounded-md px-3 py-1 text-xs font-medium transition",
                          kind === opt.value
                            ? "bg-background text-foreground shadow-xs"
                            : "text-muted-foreground hover:text-foreground",
                        )}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                ) : (
                  <Badge variant="secondary">
                    {kind === "team" ? "Team Project" : "Individual Project"}
                  </Badge>
                )}
              </div>

              <div className="grid gap-3 rounded-xl border p-3.5 sm:grid-cols-3">
                <Input value={currentUser.name} readOnly disabled aria-label="Team lead name" />
                <Input
                  value={currentUser.rollNumber || currentUser.email}
                  readOnly
                  disabled
                  aria-label="Team lead identifier"
                />
                <Input
                  value={kind === "team" ? "Team Lead" : "Creator"}
                  readOnly
                  disabled
                  aria-label="Team lead role"
                />
              </div>

              {kind === "team" ? (
                <div className="grid gap-3">
                  {isEdit && initial?.existingMembers.length ? (
                    <div className="grid gap-2">
                      <p className="text-muted-foreground text-xs font-medium uppercase">
                        Confirmed Members
                      </p>
                      <ul className="grid gap-2 sm:grid-cols-2">
                        {initial.existingMembers.map((m) => (
                          <li
                            key={m.id}
                            className="flex items-center justify-between rounded-lg border p-2.5 text-sm"
                          >
                            <span>{m.name}</span>
                            <Badge variant="secondary">
                              {m.roleLabel ?? (m.role === "lead" ? "Team Lead" : "Team Member")}
                            </Badge>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}

                  {isEdit && initial?.pendingInvites.length ? (
                    <div className="grid gap-2">
                      <p className="text-muted-foreground text-xs font-medium uppercase">
                        Sent Invitations
                      </p>
                      <ul className="grid gap-2">
                        {initial.pendingInvites.map((inv) => (
                          <li
                            key={inv.id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-2.5 text-sm"
                          >
                            <div>
                              <span className="font-medium">{inv.inviteeName || inv.email}</span>
                              <span className="text-muted-foreground ml-2 text-xs">
                                {inv.roleLabel || "Team Member"} · {inv.email}
                              </span>
                            </div>
                            <div className="flex items-center gap-2">
                              <StatusBadge status={inv.status} />
                              {inv.status === "pending" ? (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="ghost"
                                  disabled={revokeInvite.isPending}
                                  onClick={() => revokeInvite.execute({ inviteId: inv.id })}
                                >
                                  <Trash2 className="size-3.5" aria-hidden /> Revoke
                                </Button>
                              ) : null}
                            </div>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}

                  {teammates.map((member, idx) => (
                    <div
                      key={idx}
                      className="grid items-center gap-2.5 rounded-xl border p-3.5 sm:grid-cols-[1fr_1.2fr_0.9fr_0.9fr_auto]"
                    >
                      <Input
                        aria-label={`Collaborator ${idx + 2} full name`}
                        placeholder="Full name (e.g. Hema Sri)"
                        value={member.name}
                        required={!isEdit}
                        onChange={(e) =>
                          setTeammates((prev) =>
                            prev.map((row, r) =>
                              r === idx ? { ...row, name: e.target.value } : row,
                            ),
                          )
                        }
                      />
                      <Input
                        type="email"
                        aria-label={`Collaborator ${idx + 2} college email`}
                        placeholder={`College email (@${allowedDomains[0] ?? "svce.ac.in"})`}
                        value={member.email}
                        required={!isEdit}
                        onChange={(e) =>
                          setTeammates((prev) =>
                            prev.map((row, r) =>
                              r === idx ? { ...row, email: e.target.value } : row,
                            ),
                          )
                        }
                      />
                      <Input
                        aria-label={`Collaborator ${idx + 2} project role`}
                        placeholder="Role (e.g. Co-Developer)"
                        value={member.roleLabel}
                        required={!isEdit}
                        onChange={(e) =>
                          setTeammates((prev) =>
                            prev.map((row, r) =>
                              r === idx ? { ...row, roleLabel: e.target.value } : row,
                            ),
                          )
                        }
                      />
                      <select
                        aria-label={`Collaborator ${idx + 2} department`}
                        className={selectClass}
                        value={member.departmentId}
                        onChange={(e) =>
                          setTeammates((prev) =>
                            prev.map((row, r) =>
                              r === idx ? { ...row, departmentId: e.target.value } : row,
                            ),
                          )
                        }
                      >
                        <option value="">Dept</option>
                        {departments.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.label}
                          </option>
                        ))}
                      </select>
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        aria-label="Remove teammate"
                        onClick={() => setTeammates((prev) => prev.filter((_, r) => r !== idx))}
                        className="text-danger hover:text-danger"
                      >
                        <Trash2 className="size-4" aria-hidden />
                      </Button>
                    </div>
                  ))}

                  {totalTeamMembersShown < 5 ? (
                    <button
                      type="button"
                      onClick={addTeammateRow}
                      className="text-accent-brand inline-flex w-fit items-center gap-1.5 text-sm font-medium hover:underline"
                    >
                      <Plus className="size-4" aria-hidden />
                      Add Team Collaborator ({totalTeamMembersShown}/5)
                    </button>
                  ) : null}
                </div>
              ) : null}
            </section>

            {/* 4. Repository Links & Media Preview */}
            <section id="step-media" className="grid scroll-mt-20 gap-4 border-t pt-6">
              <h2 className="text-base font-semibold">
                4. Repository Links & Cover Media Showcase
              </h2>

              <div className="grid gap-4 sm:grid-cols-2">
                <FormField id="repoUrl" label="GitHub Repository URL" error={fe("repoUrl")}>
                  <Input
                    id="repoUrl"
                    name="repoUrl"
                    type="url"
                    defaultValue={initial?.repoUrl ?? ""}
                    placeholder="https://github.com/org/repo"
                  />
                </FormField>
                <FormField id="demoUrl" label="Deployed Demo URL (optional)" error={fe("demoUrl")}>
                  <Input
                    id="demoUrl"
                    name="demoUrl"
                    type="url"
                    defaultValue={initial?.demoUrl ?? ""}
                    placeholder="https://my-build.vercel.app"
                  />
                </FormField>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <FormField
                  id="videoUrl"
                  label="Demo Video URL (optional)"
                  description="YouTube, Drive, or direct video link."
                  error={fe("videoUrl")}
                >
                  <Input
                    id="videoUrl"
                    name="videoUrl"
                    type="url"
                    value={videoUrl}
                    onChange={(e) => setVideoUrl(e.target.value)}
                    placeholder="https://youtu.be/…"
                  />
                </FormField>
                <div className="grid gap-2">
                  <span className="text-sm font-medium">Upload Demo Video (optional)</span>
                  <FileUploader
                    accept={["video/mp4", "video/webm"]}
                    maxBytes={100 * 1024 * 1024}
                    label="Upload MP4 / WebM video"
                    presign={(file) => handlePresign("projectVideo", file)}
                    onUploaded={(res) => {
                      if (res.publicUrl) {
                        setVideoUrl(res.publicUrl);
                        toast.success("Demo video uploaded.");
                      }
                    }}
                  />
                </div>
              </div>

              <div className="grid gap-3">
                <span className="text-sm font-medium">Project Screenshots & Cover Image</span>
                {images.length < 6 ? (
                  <FileUploader
                    accept={["image/jpeg", "image/png", "image/webp", "image/avif"]}
                    maxBytes={8 * 1024 * 1024}
                    label="Drop project screenshots or click to upload"
                    presign={(file) => handlePresign("projectImage", file)}
                    onUploaded={(res) => {
                      const url = res.publicUrl;
                      if (!url) return;
                      setImages((prev) => [
                        ...prev,
                        { url, storageKey: res.key, alt: res.file.name },
                      ]);
                      if (!coverUrl) setCoverUrl(url);
                      toast.success("Image uploaded.");
                    }}
                  />
                ) : null}

                {images.length ? (
                  <div className="grid gap-3 sm:grid-cols-4">
                    {images.map((img, i) => {
                      const isCover = (coverUrl || images[0]?.url) === img.url;
                      return (
                        <div
                          key={`${img.url}-${i}`}
                          className={cn(
                            "overflow-hidden rounded-xl border transition",
                            isCover && "border-accent-brand ring-accent-brand/30 ring-2",
                          )}
                        >
                          <div className="bg-muted aspect-video">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={img.url}
                              alt={img.alt ?? `Cover preview ${i + 1}`}
                              className="size-full object-cover"
                            />
                          </div>
                          <div className="flex items-center justify-between gap-2 p-2 text-xs">
                            <button
                              type="button"
                              onClick={() => setCoverUrl(img.url)}
                              className={cn(
                                "font-medium hover:underline",
                                isCover ? "text-accent-brand" : "text-muted-foreground",
                              )}
                            >
                              {isCover ? "Selected Cover" : "Set Cover"}
                            </button>
                            <button
                              type="button"
                              aria-label="Remove image"
                              onClick={() => {
                                setImages((prev) => prev.filter((_, idx) => idx !== i));
                                if (coverUrl === img.url) setCoverUrl("");
                              }}
                              className="text-muted-foreground hover:text-danger"
                            >
                              <Trash2 className="size-3.5" aria-hidden />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : null}
              </div>
            </section>

            {clientError || activeResult.serverError || firstError(activeResult) ? (
              <p role="alert" className="text-danger text-sm font-medium">
                {clientError ?? firstError(activeResult)}
              </p>
            ) : null}

            <div className="flex flex-wrap items-center justify-end gap-3 border-t pt-5">
              <Button
                type="button"
                variant="outline"
                disabled={isPending}
                onClick={(e) => {
                  const form = e.currentTarget.form;
                  if (form) handleSubmit("draft", form);
                }}
              >
                <Save className="size-4" aria-hidden />
                {isPending && submitMode === "draft" ? "Saving…" : "Save as Draft"}
              </Button>
              <Button
                type="button"
                disabled={isPending}
                onClick={(e) => {
                  const form = e.currentTarget.form;
                  if (form) handleSubmit("submit", form);
                }}
              >
                <ShieldCheck className="size-4" aria-hidden />
                {isPending && submitMode === "submit"
                  ? "Submitting…"
                  : "Submit for Admin Verification"}
              </Button>
            </div>
          </CardContent>
        </Card>
      </form>
    </div>
  );
}
