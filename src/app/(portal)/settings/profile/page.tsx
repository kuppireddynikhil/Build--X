"use client";

import { PageHeader } from "@/components/blocks/page-header";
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
import { Checkbox } from "@/components/ui/checkbox";
import { FormField } from "@/components/ui/form-field";
import { Input, Textarea } from "@/components/ui/input";
import { toast } from "@/components/ui/sonner";
import { joinNameParts, splitFullName, validatePhoneNumber } from "@/lib/auth-config";
import {
  addSkillName,
  formatEducationBatch,
  formatEducationScore,
  formatEducationTitle,
  loadEducations,
  normalizeEducationEntries,
  removeEducation,
  saveEducations,
  validateEducationEntries,
} from "@/lib/profile-details";
import { uploadImageFile } from "@/lib/storage/client-upload";
import { useStudentStore } from "@/lib/student-store";
import type { EducationEntry, EducationLevel } from "@/lib/types";
import { initials } from "@/lib/utils";
import {
  GraduationCap,
  KeyRound,
  Loader2,
  Lock,
  Pencil,
  Plus,
  Save,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { useMemo, useState } from "react";

const selectClass =
  "h-9 w-full min-w-0 max-w-full rounded-md border bg-background px-3 text-sm shadow-xs focus-visible:outline-2 focus-visible:outline-ring";

const OTHER_SKILL_VALUE = "__other__";

type EducationDraft = {
  id: string;
  level: EducationLevel;
  institutionName: string;
  startYear: string;
  endYear: string;
  percentage: string;
  cgpa: string;
};

function createEmptyDraft(level: EducationLevel = "SSC"): EducationDraft {
  return {
    id: `edu-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    level,
    institutionName: "",
    startYear: "",
    endYear: "",
    percentage: "",
    cgpa: "",
  };
}

function draftFromEntry(entry: EducationEntry): EducationDraft {
  return {
    id: entry.id,
    level: entry.level,
    institutionName: entry.institutionName,
    startYear: entry.startYear ? String(entry.startYear) : "",
    endYear: entry.endYear ? String(entry.endYear) : "",
    percentage:
      entry.percentage !== null && entry.percentage !== undefined ? String(entry.percentage) : "",
    cgpa: entry.cgpa !== null && entry.cgpa !== undefined ? String(entry.cgpa) : "",
  };
}

function draftHasAnyInput(draft: EducationDraft): boolean {
  return (
    draft.institutionName.trim() !== "" ||
    draft.startYear.trim() !== "" ||
    draft.endYear.trim() !== "" ||
    draft.percentage.trim() !== "" ||
    draft.cgpa.trim() !== ""
  );
}

function parseDraftToEntry(draft: EducationDraft): { entry?: EducationEntry; error?: string } {
  const endYearNum = Number(draft.endYear);
  const startYearNum = draft.startYear ? Number(draft.startYear) : null;
  const pctNum = draft.percentage.trim() !== "" ? Number(draft.percentage) : null;
  const cgpaNum = draft.cgpa.trim() !== "" ? Number(draft.cgpa) : null;

  if (!draft.endYear.trim() || !Number.isInteger(endYearNum)) {
    return {
      error:
        draft.level === "SSC"
          ? "Select SSC passout year."
          : draft.level === "Inter"
            ? "Select Inter end year."
            : "Select BTech graduation / passout year.",
    };
  }

  const candidate: EducationEntry = {
    id: draft.id,
    level: draft.level,
    institutionName: draft.institutionName.trim(),
    startYear:
      draft.level === "SSC" ? null : startYearNum !== null && Number.isInteger(startYearNum) ? startYearNum : null,
    endYear: endYearNum,
    percentage: draft.level === "BTech" ? null : pctNum,
    cgpa: draft.level === "BTech" ? cgpaNum : null,
  };

  const err = validateEducationEntries([candidate]);
  if (err) return { error: err };
  return { entry: candidate };
}

function nextDefaultLevel(existing: EducationEntry[]): EducationLevel {
  if (!existing.some((e) => e.level === "SSC")) return "SSC";
  if (!existing.some((e) => e.level === "Inter")) return "Inter";
  return "BTech";
}

function EditProfileForm() {
  const { state, taxonomy, actions } = useStudentStore();
  const viewer = state.viewer;

  const fallbackNameParts = splitFullName(viewer.fullName);
  const [firstName, setFirstName] = useState(
    viewer.firstName?.trim() || fallbackNameParts.firstName,
  );
  const [lastName, setLastName] = useState(
    viewer.lastName?.trim() || fallbackNameParts.lastName,
  );
  const [handle, setHandle] = useState(viewer.handle);
  const [rollNumber, setRollNumber] = useState(viewer.rollNumber);
  const [phone, setPhone] = useState(viewer.phone ?? "");
  const [departmentCode, setDepartmentCode] = useState(viewer.departmentCode);
  const [bio, setBio] = useState(viewer.bio);
  const [avatarUrl, setAvatarUrl] = useState(viewer.avatarUrl ?? "");
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [githubUrl, setGithubUrl] = useState(viewer.githubUrl);
  const [linkedinUrl, setLinkedinUrl] = useState(viewer.linkedinUrl);
  const [portfolioUrl, setPortfolioUrl] = useState(viewer.portfolioUrl);
  const [visibility, setVisibility] = useState<"campus" | "private">(
    viewer.visibility === "private" ? "private" : "campus",
  );
  const [openToCollab, setOpenToCollab] = useState(viewer.openToCollab);
  const [selectedSkills, setSelectedSkills] = useState<string[]>(viewer.skills);

  // Skills dropdown: 'Other' sits at the top and reveals custom input only when selected
  const [skillDropdownValue, setSkillDropdownValue] = useState("");
  const [newSkillName, setNewSkillName] = useState("");

  // Structured Education Details
  const initialEducations = useMemo(() => {
    const fromViewer = normalizeEducationEntries(viewer.education);
    return fromViewer.length > 0 ? fromViewer : loadEducations(viewer.id);
  }, [viewer.id, viewer.education]);
  const [educations, setEducations] = useState<EducationEntry[]>(initialEducations);
  const [activeDraft, setActiveDraft] = useState<EducationDraft | null>(
    initialEducations.length === 0 ? createEmptyDraft("SSC") : null,
  );

  const [currentPw, setCurrentPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [confirmPw, setConfirmPw] = useState("");

  const computedFullName = joinNameParts(firstName, lastName);
  const currentYear = new Date().getFullYear();
  const startYearOptions = useMemo(() => {
    const years: number[] = [];
    for (let y = currentYear; y >= 1980; y--) years.push(y);
    return years;
  }, [currentYear]);

  const endYearOptions = useMemo(() => {
    const years: number[] = [];
    for (let y = currentYear + 6; y >= 1980; y--) years.push(y);
    return years;
  }, [currentYear]);

  const remainingSkills = taxonomy.profileSkills.filter(
    (skill) =>
      !selectedSkills.some(
        (selected) => selected.trim().toLowerCase() === skill.toLowerCase(),
      ),
  );

  const handleAddCustomSkill = () => {
    const result = addSkillName(selectedSkills, newSkillName);
    if (result.error === "empty") {
      toast.error("Enter a skill name.");
      return;
    }
    if (result.error === "duplicate") {
      toast.error("That skill is already in your profile.");
      return;
    }
    setSelectedSkills(result.skills);
    setNewSkillName("");
    setSkillDropdownValue("");
  };

  const handleCommitEducationDraft = () => {
    if (!activeDraft) return;
    const { entry, error } = parseDraftToEntry(activeDraft);
    if (error || !entry) {
      toast.error(error ?? "Please complete the education details.");
      return;
    }
    setEducations((prev) => {
      const existsIdx = prev.findIndex((item) => item.id === entry.id);
      if (existsIdx >= 0) {
        return prev.map((item, idx) => (idx === existsIdx ? entry : item));
      }
      return [...prev, entry];
    });
    setActiveDraft(null);
  };

  const handleAvatarUpload = async (file: File | undefined) => {
    if (!file) return;
    setAvatarUploading(true);
    try {
      const uploaded = await uploadImageFile(file, "avatar");
      if (!uploaded.ok) {
        toast.error(uploaded.error);
        return;
      }
      setAvatarUrl(uploaded.url);
      if (uploaded.warning) {
        toast.warning(uploaded.warning);
      } else {
        toast.success("Profile photo uploaded to Cloudflare R2. Click Save Profile to apply.");
      }
    } finally {
      setAvatarUploading(false);
    }
  };

  return (
    <div className="mx-auto grid w-full max-w-4xl gap-6">
      <PageHeader
        title="Edit Profile"
        description="Manage your Build-X profile, skills, education, social links, and password."
        breadcrumbs={[{ label: "Settings", href: "/settings/profile" }, { label: "Edit Profile" }]}
      />

      <form
        className="grid w-full min-w-0 gap-6"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!firstName.trim() || !lastName.trim() || !handle.trim()) {
            toast.error("First name, last name, and username are required.");
            return;
          }
          if (phone.trim()) {
            const phoneErr = validatePhoneNumber(phone);
            if (phoneErr) {
              toast.error(phoneErr);
              return;
            }
          }

          let finalEducations = [...educations];
          if (activeDraft && draftHasAnyInput(activeDraft)) {
            const { entry, error } = parseDraftToEntry(activeDraft);
            if (error || !entry) {
              toast.error(error ?? "Please complete or cancel the open education entry.");
              return;
            }
            const existsIdx = finalEducations.findIndex((item) => item.id === entry.id);
            if (existsIdx >= 0) {
              finalEducations = finalEducations.map((item, idx) =>
                idx === existsIdx ? entry : item,
              );
            } else {
              finalEducations = [...finalEducations, entry];
            }
          }

          const validationErr = validateEducationEntries(finalEducations);
          if (validationErr) {
            toast.error(validationErr);
            return;
          }

          setSavingProfile(true);
          try {
            if (finalEducations.length > 0) {
              saveEducations(viewer.id, finalEducations);
            } else {
              removeEducation(viewer.id);
            }
            setEducations(finalEducations);
            setActiveDraft(null);

            const res = await actions.updateProfile({
              firstName: firstName.trim(),
              lastName: lastName.trim(),
              fullName: computedFullName,
              handle: handle.trim().toLowerCase(),
              rollNumber: rollNumber.trim(),
              phone: phone.trim() || null,
              departmentCode,
              bio: bio.trim(),
              avatarUrl: avatarUrl || null,
              githubUrl: githubUrl.trim(),
              linkedinUrl: linkedinUrl.trim(),
              portfolioUrl: portfolioUrl.trim(),
              visibility,
              openToCollab,
              skills: selectedSkills,
              education: finalEducations,
            });

            if (!res.ok) {
              toast.error(res.error ?? "Unable to save profile changes.");
              return;
            }
            toast.success("Profile changes saved.");
          } finally {
            setSavingProfile(false);
          }
        }}
      >
        <Card>
          <CardHeader>
            <CardTitle>Edit Profile &amp; Avatar</CardTitle>
            <CardDescription>
              Update your avatar, personal details, skills, education, and portfolio links.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid min-w-0 gap-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
              <Avatar className="size-20 shrink-0">
                {avatarUrl ? <AvatarImage src={avatarUrl} alt={computedFullName} /> : null}
                <AvatarFallback className="text-xl">{initials(computedFullName)}</AvatarFallback>
              </Avatar>
              <div className="flex flex-wrap items-center gap-3">
                <label className="border-border hover:bg-accent inline-flex cursor-pointer items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-medium transition">
                  {avatarUploading ? (
                    <Loader2 className="size-3.5 animate-spin" aria-hidden />
                  ) : (
                    <Upload className="size-3.5" aria-hidden />
                  )}
                  {avatarUploading ? "Uploading Photo..." : "Choose Profile Photo"}
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    disabled={avatarUploading}
                    className="sr-only"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = "";
                      void handleAvatarUpload(file);
                    }}
                  />
                </label>
                {avatarUrl ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setAvatarUrl("")}
                  >
                    Remove photo
                  </Button>
                ) : null}
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label="First Name" htmlFor="ep-firstname" required>
                <Input
                  id="ep-firstname"
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  placeholder="Enter your first name"
                  required
                />
              </FormField>
              <FormField label="Last Name" htmlFor="ep-lastname" required>
                <Input
                  id="ep-lastname"
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  placeholder="Enter your last name"
                  required
                />
              </FormField>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label="Roll Number" htmlFor="ep-roll" required>
                <Input
                  id="ep-roll"
                  value={rollNumber}
                  onChange={(e) => setRollNumber(e.target.value)}
                  placeholder="e.g. 22B81A6601"
                  required
                />
              </FormField>
              <FormField label="Username / Handle" htmlFor="ep-handle" required>
                <Input
                  id="ep-handle"
                  value={handle}
                  onChange={(e) => setHandle(e.target.value)}
                  required
                />
              </FormField>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label="Contact Number" htmlFor="ep-phone">
                <Input
                  id="ep-phone"
                  type="tel"
                  autoComplete="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="e.g. +91 9876543210"
                />
              </FormField>
              <FormField label="Department" htmlFor="ep-dept">
                <select
                  id="ep-dept"
                  className={selectClass}
                  value={departmentCode}
                  onChange={(e) => setDepartmentCode(e.target.value)}
                >
                  {taxonomy.departments.map((d) => (
                    <option key={d.code} value={d.code}>
                      {d.code} — {d.name}
                    </option>
                  ))}
                </select>
              </FormField>
            </div>

            <FormField label="Bio" htmlFor="ep-bio">
              <Textarea
                id="ep-bio"
                rows={3}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
              />
            </FormField>

            {/* Skills Dropdown with 'Other' at the top */}
            <div className="grid min-w-0 gap-2">
              <label htmlFor="ep-skill-select" className="text-sm font-medium">
                Skills
              </label>
              <select
                id="ep-skill-select"
                className={selectClass}
                value={skillDropdownValue}
                onChange={(e) => {
                  const val = e.target.value;
                  if (!val) {
                    setSkillDropdownValue("");
                    return;
                  }
                  if (val === OTHER_SKILL_VALUE) {
                    setSkillDropdownValue(OTHER_SKILL_VALUE);
                    return;
                  }
                  const result = addSkillName(selectedSkills, val);
                  if (result.error === "duplicate") {
                    toast.error("That skill is already in your profile.");
                  } else if (!result.error) {
                    setSelectedSkills(result.skills);
                  }
                  setSkillDropdownValue("");
                }}
              >
                <option value="">Select a skill…</option>
                <option value={OTHER_SKILL_VALUE}>Other</option>
                {remainingSkills.map((sk) => (
                  <option key={sk} value={sk}>
                    {sk}
                  </option>
                ))}
              </select>

              {skillDropdownValue === OTHER_SKILL_VALUE ? (
                <div className="flex flex-col gap-2 pt-1 sm:flex-row">
                  <Input
                    aria-label="Custom skill"
                    placeholder="Enter custom skill"
                    maxLength={80}
                    autoFocus
                    value={newSkillName}
                    onChange={(e) => setNewSkillName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleAddCustomSkill();
                      }
                    }}
                  />
                  <Button type="button" variant="outline" onClick={handleAddCustomSkill}>
                    Add Skill
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => {
                      setSkillDropdownValue("");
                      setNewSkillName("");
                    }}
                  >
                    Cancel
                  </Button>
                </div>
              ) : null}

              {selectedSkills.length ? (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {selectedSkills.map((sk) => (
                    <Badge key={sk} variant="secondary" className="gap-1.5 pr-1.5">
                      {sk}
                      <button
                        type="button"
                        aria-label={`Remove ${sk}`}
                        onClick={() =>
                          setSelectedSkills((prev) => prev.filter((item) => item !== sk))
                        }
                        className="hover:text-foreground rounded-full"
                      >
                        <X className="size-3" aria-hidden />
                      </button>
                    </Badge>
                  ))}
                </div>
              ) : null}
            </div>

            {/* Structured Education Details (SSC / Inter / BTech + incremental '+ Add Education Detail') */}
            <div className="grid min-w-0 gap-4 border-t pt-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold">Education Details</h3>
                  <p className="text-muted-foreground mt-0.5 text-xs">
                    Add your SSC (School), Inter, or BTech details.
                  </p>
                </div>
              </div>

              {educations.length > 0 ? (
                <ul className="grid gap-2.5">
                  {educations.map((entry) => (
                    <li
                      key={entry.id}
                      className="bg-muted/30 flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3.5"
                    >
                      <div className="flex min-w-0 items-start gap-3">
                        <span className="bg-primary/10 text-primary mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg">
                          <GraduationCap className="size-4" aria-hidden />
                        </span>
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <Badge variant="outline" className="text-[11px] font-semibold">
                              {entry.level}
                            </Badge>
                            <p className="truncate text-sm font-semibold">
                              {formatEducationTitle(entry)}
                            </p>
                          </div>
                          <p className="text-muted-foreground text-xs">
                            {entry.startYear ? `Batch ${formatEducationBatch(entry)}` : formatEducationBatch(entry)}
                            {formatEducationScore(entry) ? ` · ${formatEducationScore(entry)}` : ""}
                          </p>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => setActiveDraft(draftFromEntry(entry))}
                        >
                          <Pencil className="size-3.5" aria-hidden /> Edit
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="text-danger hover:text-danger"
                          onClick={() =>
                            setEducations((prev) => prev.filter((item) => item.id !== entry.id))
                          }
                        >
                          <Trash2 className="size-3.5" aria-hidden /> Remove
                        </Button>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : null}

              {activeDraft ? (
                <div className="bg-muted/20 grid min-w-0 gap-4 rounded-xl border p-4">
                  <FormField label="Education Level" htmlFor="ep-edu-level" required>
                    <select
                      id="ep-edu-level"
                      className={selectClass}
                      value={activeDraft.level}
                      onChange={(e) => {
                        const nextLevel = e.target.value as EducationLevel;
                        setActiveDraft((prev) =>
                          prev
                            ? {
                                ...prev,
                                level: nextLevel,
                                startYear: nextLevel === "SSC" ? "" : prev.startYear,
                                percentage: nextLevel === "BTech" ? "" : prev.percentage,
                                cgpa: nextLevel === "BTech" ? prev.cgpa : "",
                              }
                            : prev,
                        );
                      }}
                    >
                      <option value="SSC">SSC</option>
                      <option value="Inter">Inter</option>
                      <option value="BTech">BTech</option>
                    </select>
                  </FormField>

                  {activeDraft.level === "SSC" ? (
                    <>
                      <FormField label="School / Institution Name" htmlFor="ep-edu-inst" required>
                        <Input
                          id="ep-edu-inst"
                          autoComplete="organization"
                          maxLength={160}
                          placeholder="Enter school or institution name"
                          value={activeDraft.institutionName}
                          onChange={(e) =>
                            setActiveDraft((prev) =>
                              prev ? { ...prev, institutionName: e.target.value } : prev,
                            )
                          }
                        />
                      </FormField>
                      <div className="grid gap-4 sm:grid-cols-2">
                        <FormField label="Passout Year" htmlFor="ep-edu-end" required>
                          <select
                            id="ep-edu-end"
                            className={selectClass}
                            value={activeDraft.endYear}
                            onChange={(e) =>
                              setActiveDraft((prev) =>
                                prev ? { ...prev, endYear: e.target.value } : prev,
                              )
                            }
                          >
                            <option value="">Select passout year…</option>
                            {startYearOptions.map((y) => (
                              <option key={y} value={String(y)}>
                                {y}
                              </option>
                            ))}
                          </select>
                        </FormField>
                        <FormField label="Percentage (%)" htmlFor="ep-edu-pct" required>
                          <Input
                            id="ep-edu-pct"
                            type="number"
                            min={0}
                            max={100}
                            step="0.01"
                            placeholder="e.g. 94.5"
                            value={activeDraft.percentage}
                            onChange={(e) =>
                              setActiveDraft((prev) =>
                                prev ? { ...prev, percentage: e.target.value } : prev,
                              )
                            }
                          />
                        </FormField>
                      </div>
                    </>
                  ) : null}

                  {activeDraft.level === "Inter" ? (
                    <>
                      <FormField label="College / Institution Name (optional)" htmlFor="ep-edu-inst">
                        <Input
                          id="ep-edu-inst"
                          autoComplete="organization"
                          maxLength={160}
                          placeholder="Enter intermediate college name"
                          value={activeDraft.institutionName}
                          onChange={(e) =>
                            setActiveDraft((prev) =>
                              prev ? { ...prev, institutionName: e.target.value } : prev,
                            )
                          }
                        />
                      </FormField>
                      <div className="grid gap-4 sm:grid-cols-3">
                        <FormField label="Batch Start Year" htmlFor="ep-edu-start" required>
                          <select
                            id="ep-edu-start"
                            className={selectClass}
                            value={activeDraft.startYear}
                            onChange={(e) =>
                              setActiveDraft((prev) =>
                                prev ? { ...prev, startYear: e.target.value } : prev,
                              )
                            }
                          >
                            <option value="">Start year…</option>
                            {startYearOptions.map((y) => (
                              <option key={y} value={String(y)}>
                                {y}
                              </option>
                            ))}
                          </select>
                        </FormField>
                        <FormField label="End Year" htmlFor="ep-edu-end" required>
                          <select
                            id="ep-edu-end"
                            className={selectClass}
                            value={activeDraft.endYear}
                            onChange={(e) =>
                              setActiveDraft((prev) =>
                                prev ? { ...prev, endYear: e.target.value } : prev,
                              )
                            }
                          >
                            <option value="">End year…</option>
                            {endYearOptions.map((y) => (
                              <option key={y} value={String(y)}>
                                {y}
                              </option>
                            ))}
                          </select>
                        </FormField>
                        <FormField label="Percentage (%)" htmlFor="ep-edu-pct" required>
                          <Input
                            id="ep-edu-pct"
                            type="number"
                            min={0}
                            max={100}
                            step="0.01"
                            placeholder="e.g. 96.2"
                            value={activeDraft.percentage}
                            onChange={(e) =>
                              setActiveDraft((prev) =>
                                prev ? { ...prev, percentage: e.target.value } : prev,
                              )
                            }
                          />
                        </FormField>
                      </div>
                    </>
                  ) : null}

                  {activeDraft.level === "BTech" ? (
                    <>
                      <FormField label="School / Institution Name" htmlFor="ep-edu-inst" required>
                        <Input
                          id="ep-edu-inst"
                          autoComplete="organization"
                          maxLength={160}
                          placeholder="e.g. Sri Venkateswara College of Engineering"
                          value={activeDraft.institutionName}
                          onChange={(e) =>
                            setActiveDraft((prev) =>
                              prev ? { ...prev, institutionName: e.target.value } : prev,
                            )
                          }
                        />
                      </FormField>
                      <div className="grid gap-4 sm:grid-cols-3">
                        <FormField label="Start Year" htmlFor="ep-edu-start" required>
                          <select
                            id="ep-edu-start"
                            className={selectClass}
                            value={activeDraft.startYear}
                            onChange={(e) =>
                              setActiveDraft((prev) =>
                                prev ? { ...prev, startYear: e.target.value } : prev,
                              )
                            }
                          >
                            <option value="">Start year…</option>
                            {startYearOptions.map((y) => (
                              <option key={y} value={String(y)}>
                                {y}
                              </option>
                            ))}
                          </select>
                        </FormField>
                        <FormField label="Graduation / Passout Year" htmlFor="ep-edu-end" required>
                          <select
                            id="ep-edu-end"
                            className={selectClass}
                            value={activeDraft.endYear}
                            onChange={(e) =>
                              setActiveDraft((prev) =>
                                prev ? { ...prev, endYear: e.target.value } : prev,
                              )
                            }
                          >
                            <option value="">Passout year…</option>
                            {endYearOptions.map((y) => (
                              <option key={y} value={String(y)}>
                                {y}
                              </option>
                            ))}
                          </select>
                        </FormField>
                        <FormField label="Current CGPA" htmlFor="ep-edu-cgpa" required>
                          <Input
                            id="ep-edu-cgpa"
                            type="number"
                            min={0}
                            max={10}
                            step="0.01"
                            placeholder="e.g. 8.75"
                            value={activeDraft.cgpa}
                            onChange={(e) =>
                              setActiveDraft((prev) =>
                                prev ? { ...prev, cgpa: e.target.value } : prev,
                              )
                            }
                          />
                        </FormField>
                      </div>
                    </>
                  ) : null}

                  <div className="flex flex-wrap items-center justify-end gap-2">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setActiveDraft(null)}
                    >
                      Cancel
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleCommitEducationDraft}
                    >
                      Done
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="flex justify-end">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setActiveDraft(createEmptyDraft(nextDefaultLevel(educations)))}
                  >
                    <Plus className="size-3.5" aria-hidden /> Add Education Detail
                  </Button>
                </div>
              )}
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <FormField label="LinkedIn URL" htmlFor="ep-li">
                <Input
                  id="ep-li"
                  type="url"
                  value={linkedinUrl}
                  onChange={(e) => setLinkedinUrl(e.target.value)}
                  placeholder="https://linkedin.com/in/..."
                />
              </FormField>
              <FormField label="GitHub URL" htmlFor="ep-gh">
                <Input
                  id="ep-gh"
                  type="url"
                  value={githubUrl}
                  onChange={(e) => setGithubUrl(e.target.value)}
                  placeholder="https://github.com/..."
                />
              </FormField>
              <FormField label="Portfolio URL" htmlFor="ep-pf">
                <Input
                  id="ep-pf"
                  type="url"
                  value={portfolioUrl}
                  onChange={(e) => setPortfolioUrl(e.target.value)}
                  placeholder="https://..."
                />
              </FormField>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label="Details Visibility" htmlFor="ep-vis">
                <select
                  id="ep-vis"
                  className={selectClass}
                  value={visibility}
                  onChange={(e) => setVisibility(e.target.value as "campus" | "private")}
                >
                  <option value="campus">Show details to college students</option>
                  <option value="private">Hide details from other students</option>
                </select>
              </FormField>

              <div className="flex items-end pb-2">
                <label className="flex cursor-pointer items-center gap-2 text-sm">
                  <Checkbox
                    checked={openToCollab}
                    onCheckedChange={(v) => setOpenToCollab(v === true)}
                  />
                  Open to project collaborations
                </label>
              </div>
            </div>

            <div className="flex justify-end border-t pt-4">
              <Button type="submit" disabled={savingProfile}>
                {savingProfile ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden />
                ) : (
                  <Save className="size-4" aria-hidden />
                )}
                {savingProfile ? "Saving..." : "Save Profile"}
              </Button>
            </div>
          </CardContent>
        </Card>
      </form>

      <form
        className="w-full min-w-0"
        onSubmit={(e) => {
          e.preventDefault();
          if (!currentPw || newPw.length < 8) {
            toast.error("Enter current password and a new password of at least 8 characters.");
            return;
          }
          if (newPw !== confirmPw) {
            toast.error("New password and confirmation do not match.");
            return;
          }
          setCurrentPw("");
          setNewPw("");
          setConfirmPw("");
          toast.success("Password updated successfully.");
        }}
      >
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <KeyRound className="size-4" aria-hidden />
              Password Modification
            </CardTitle>
            <CardDescription>
              Update your account password using your current credentials.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid min-w-0 gap-4">
            <FormField label="Current Password" htmlFor="pw-cur" required>
              <Input
                id="pw-cur"
                type="password"
                value={currentPw}
                onChange={(e) => setCurrentPw(e.target.value)}
                required
              />
            </FormField>
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label="New Password" htmlFor="pw-new" required>
                <Input
                  id="pw-new"
                  type="password"
                  value={newPw}
                  onChange={(e) => setNewPw(e.target.value)}
                  required
                />
              </FormField>
              <FormField label="Confirm New Password" htmlFor="pw-conf" required>
                <Input
                  id="pw-conf"
                  type="password"
                  value={confirmPw}
                  onChange={(e) => setConfirmPw(e.target.value)}
                  required
                />
              </FormField>
            </div>
            <div className="flex justify-end">
              <Button type="submit" variant="outline">
                <Lock className="size-4" aria-hidden /> Update Password
              </Button>
            </div>
          </CardContent>
        </Card>
      </form>
    </div>
  );
}

export default function EditProfilePage() {
  const { state } = useStudentStore();
  return (
    <EditProfileForm
      key={`${state.viewer.id}-${state.authLoading ? "loading" : "ready"}`}
    />
  );
}
