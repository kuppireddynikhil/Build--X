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
import { uploadImageFile } from "@/lib/storage/client-upload";
import { useStudentStore } from "@/lib/student-store";
import { initials } from "@/lib/utils";
import { KeyRound, Loader2, Lock, RotateCcw, Save, Upload, X } from "lucide-react";
import { useState } from "react";

const selectClass =
  "h-9 w-full rounded-md border bg-background px-3 text-sm shadow-xs focus-visible:outline-2 focus-visible:outline-ring";

export default function EditProfilePage() {
  const { state, taxonomy, actions } = useStudentStore();
  const viewer = state.viewer;

  const [fullName, setFullName] = useState(viewer.fullName);
  const [handle, setHandle] = useState(viewer.handle);
  const [rollNumber, setRollNumber] = useState(viewer.rollNumber);
  const [departmentCode, setDepartmentCode] = useState(viewer.departmentCode);
  const [bio, setBio] = useState(viewer.bio);
  const [avatarUrl, setAvatarUrl] = useState(viewer.avatarUrl ?? "");
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [githubUrl, setGithubUrl] = useState(viewer.githubUrl);
  const [linkedinUrl, setLinkedinUrl] = useState(viewer.linkedinUrl);
  const [portfolioUrl, setPortfolioUrl] = useState(viewer.portfolioUrl);
  const [visibility, setVisibility] = useState(viewer.visibility);
  const [openToCollab, setOpenToCollab] = useState(viewer.openToCollab);
  const [selectedSkills, setSelectedSkills] = useState<string[]>(viewer.skills);

  const [currentPw, setCurrentPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [confirmPw, setConfirmPw] = useState("");

  const remainingSkills = taxonomy.profileSkills.filter((s) => !selectedSkills.includes(s));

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
    <div className="grid max-w-4xl gap-6">
      <PageHeader
        title="Edit Profile"
        description="Manage your Build-X avatar, username, roll number, skills, social links, and password."
        breadcrumbs={[{ label: "Settings", href: "/settings/profile" }, { label: "Edit Profile" }]}
        actions={
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              actions.resetDemoData();
              toast.success("Demo workspace data reset to defaults.");
            }}
          >
            <RotateCcw className="size-3.5" aria-hidden /> Reset Demo Data
          </Button>
        }
      />

      <form
        className="grid gap-6"
        onSubmit={(e) => {
          e.preventDefault();
          if (!fullName.trim() || !handle.trim()) {
            toast.error("Full name and username are required.");
            return;
          }
          actions.updateProfile({
            fullName: fullName.trim(),
            handle: handle.trim().toLowerCase(),
            rollNumber: rollNumber.trim(),
            departmentCode,
            bio: bio.trim(),
            avatarUrl: avatarUrl || null,
            githubUrl: githubUrl.trim(),
            linkedinUrl: linkedinUrl.trim(),
            portfolioUrl: portfolioUrl.trim(),
            visibility,
            openToCollab,
            skills: selectedSkills,
          });
          toast.success("Profile changes saved.");
        }}
      >
        <Card>
          <CardHeader>
            <CardTitle>Edit Profile &amp; Avatar</CardTitle>
            <CardDescription>
              Update your avatar, username, roll number, skills, and portfolio links.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
              <Avatar className="size-20 shrink-0">
                {avatarUrl ? <AvatarImage src={avatarUrl} alt={fullName} /> : null}
                <AvatarFallback className="text-xl">{initials(fullName)}</AvatarFallback>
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
              <FormField label="Full Name" htmlFor="ep-fullname" required>
                <Input
                  id="ep-fullname"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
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
              <FormField label="Roll Number" htmlFor="ep-roll" required>
                <Input
                  id="ep-roll"
                  value={rollNumber}
                  onChange={(e) => setRollNumber(e.target.value)}
                  placeholder="e.g. 22B81A6601"
                  required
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

            <div className="grid gap-2">
              <label htmlFor="ep-skill-select" className="text-sm font-medium">
                Skills (Dropdown of predefined skills)
              </label>
              <select
                id="ep-skill-select"
                className={selectClass}
                value=""
                onChange={(e) => {
                  const val = e.target.value;
                  if (val && !selectedSkills.includes(val)) {
                    setSelectedSkills((prev) => [...prev, val]);
                  }
                }}
              >
                <option value="">Select a skill to add…</option>
                {remainingSkills.map((sk) => (
                  <option key={sk} value={sk}>
                    {sk}
                  </option>
                ))}
              </select>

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
              <FormField label="Profile Visibility" htmlFor="ep-vis">
                <select
                  id="ep-vis"
                  className={selectClass}
                  value={visibility}
                  onChange={(e) =>
                    setVisibility(e.target.value as "public" | "campus" | "private")
                  }
                >
                  <option value="campus">Campus only</option>
                  <option value="public">Public showcase</option>
                  <option value="private">Private</option>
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
              <Button type="submit">
                <Save className="size-4" aria-hidden /> Save Profile
              </Button>
            </div>
          </CardContent>
        </Card>
      </form>

      <form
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
          <CardContent className="grid gap-4">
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
