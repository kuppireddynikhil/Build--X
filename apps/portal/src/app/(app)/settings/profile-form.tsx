"use client";

import { FileUploader } from "@buildx/ui/blocks/file-uploader";
import { Avatar, AvatarFallback, AvatarImage, initials } from "@buildx/ui/components/misc";
import { Badge } from "@buildx/ui/components/badge";
import { Button } from "@buildx/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@buildx/ui/components/card";
import { Checkbox } from "@buildx/ui/components/checkbox";
import { FormField } from "@buildx/ui/components/form-field";
import { Input, Textarea } from "@buildx/ui/components/input";
import { toast } from "@buildx/ui/components/sonner";
import { KeyRound, Lock, Save, X } from "lucide-react";
import { useAction } from "next-safe-action/hooks";
import { useRef, useState } from "react";
import { fieldError, firstError } from "@/lib/action-errors";
import { presignUploadAction } from "@/lib/actions/uploads";
import { updatePasswordAction, updateProfileAction } from "./actions";

const selectClass =
  "h-9 w-full rounded-md border bg-background px-3 text-sm shadow-xs focus-visible:outline-2 focus-visible:outline-ring";

const DEFAULT_SKILLS = [
  "React",
  "Next.js",
  "TypeScript",
  "Python",
  "Flutter",
  "Machine Learning",
  "IoT",
  "Embedded C",
  "UI/UX",
  "Postgres",
  "Cloud",
  "Computer Vision",
  "Blockchain",
  "Robotics",
  "Android",
];

export type ProfileSettingsInitial = {
  fullName: string;
  handle: string;
  email: string;
  rollNumber: string;
  departmentLabel: string;
  graduationYear: string;
  bio: string;
  avatarUrl: string;
  githubUrl: string;
  linkedinUrl: string;
  portfolioUrl: string;
  visibility: "public" | "campus" | "private";
  openToCollab: boolean;
  skills: string[];
};

export function ProfileSettingsForm({
  initial,
  availableSkills,
}: {
  initial: ProfileSettingsInitial;
  availableSkills: { id: string; name: string }[];
}) {
  const [avatarUrl, setAvatarUrl] = useState(initial.avatarUrl);
  const [selectedSkills, setSelectedSkills] = useState<string[]>(initial.skills);
  const [openToCollab, setOpenToCollab] = useState(initial.openToCollab);
  const passwordFormRef = useRef<HTMLFormElement>(null);

  const skillOptions = availableSkills.length ? availableSkills.map((s) => s.name) : DEFAULT_SKILLS;
  const remainingSkills = skillOptions.filter((s) => !selectedSkills.includes(s));

  const { execute, result, isPending } = useAction(updateProfileAction, {
    onSuccess: () => toast.success("Profile changes saved."),
    onError: ({ error }) => toast.error(firstError(error) ?? "Could not save profile settings."),
  });

  const pwAction = useAction(updatePasswordAction, {
    onSuccess: () => {
      passwordFormRef.current?.reset();
      toast.success("Password updated.");
    },
    onError: ({ error }) => toast.error(firstError(error) ?? "Could not update password."),
  });

  const fe = (k: string) => fieldError(result, k);
  const pfe = (k: string) => fieldError(pwAction.result, k);

  const addSkill = (name: string) => {
    if (!name || selectedSkills.includes(name) || selectedSkills.length >= 20) return;
    setSelectedSkills((prev) => [...prev, name]);
  };

  const removeSkill = (name: string) => {
    setSelectedSkills((prev) => prev.filter((s) => s !== name));
  };

  return (
    <div className="grid gap-6">
      <form
        className="grid gap-6"
        onSubmit={(e) => {
          e.preventDefault();
          const fd = new FormData(e.currentTarget);
          const s = (k: string) => String(fd.get(k) ?? "");
          execute({
            fullName: s("fullName"),
            handle: s("handle"),
            rollNumber: s("rollNumber") || undefined,
            bio: s("bio") || undefined,
            avatarUrl,
            githubUrl: s("githubUrl"),
            linkedinUrl: s("linkedinUrl"),
            portfolioUrl: s("portfolioUrl"),
            visibility: s("visibility") as "public" | "campus" | "private",
            openToCollab,
            skills: selectedSkills,
          });
        }}
      >
        <Card>
          <CardHeader>
            <CardTitle>Edit Profile & Avatar</CardTitle>
            <CardDescription>
              Update your avatar, username, roll number, skills, and portfolio links.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
              <Avatar className="size-20 shrink-0">
                {avatarUrl ? <AvatarImage src={avatarUrl} alt={initial.fullName} /> : null}
                <AvatarFallback className="text-xl">{initials(initial.fullName)}</AvatarFallback>
              </Avatar>
              <div className="flex-1">
                <FileUploader
                  accept={["image/jpeg", "image/png", "image/webp"]}
                  maxBytes={2 * 1024 * 1024}
                  label="Upload a profile photo (PNG, JPG, WebP)"
                  presign={async (file) => {
                    const res = await presignUploadAction({ kind: "avatar", ...file });
                    if (!res?.data) {
                      throw new Error(firstError(res) ?? "Avatar upload failed.");
                    }
                    return {
                      uploadUrl: res.data.uploadUrl,
                      key: res.data.key,
                      publicUrl: res.data.publicUrl,
                    };
                  }}
                  onUploaded={(res) => {
                    if (res.publicUrl) {
                      setAvatarUrl(res.publicUrl);
                      toast.success("Avatar uploaded. Click Save Profile to apply.");
                    }
                  }}
                />
              </div>
            </div>

            <div className="grid gap-5 sm:grid-cols-3">
              <FormField id="fullName" label="Full name" error={fe("fullName")}>
                <Input name="fullName" required maxLength={120} defaultValue={initial.fullName} />
              </FormField>
              <FormField
                id="handle"
                label="Username / handle"
                description="Lowercase letters, numbers, hyphens."
                error={fe("handle")}
              >
                <Input name="handle" required maxLength={30} defaultValue={initial.handle} />
              </FormField>
              <FormField id="rollNumber" label="Roll number" error={fe("rollNumber")}>
                <Input
                  name="rollNumber"
                  maxLength={32}
                  defaultValue={initial.rollNumber}
                  placeholder="e.g. 22B81A6601"
                />
              </FormField>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <FormField id="email" label="College email (read-only)">
                <Input value={initial.email} readOnly disabled />
              </FormField>
              <FormField id="department" label="Department (read-only)">
                <Input value={initial.departmentLabel || "Not set"} readOnly disabled />
              </FormField>
              <FormField id="graduationYear" label="Graduation year (read-only)">
                <Input value={initial.graduationYear || "Not set"} readOnly disabled />
              </FormField>
            </div>

            <FormField id="bio" label="Bio" description="Max 500 characters." error={fe("bio")}>
              <Textarea
                name="bio"
                rows={3}
                maxLength={500}
                defaultValue={initial.bio}
                placeholder="Tell fellow students what you love building…"
              />
            </FormField>

            <div className="grid gap-2.5">
              <FormField
                id="skillsSelect"
                label="Skills (select from predefined skills)"
                description="Pick skills from the dropdown to add them to your profile."
                error={fe("skills")}
              >
                <select
                  id="skillsSelect"
                  className={selectClass}
                  value=""
                  onChange={(e) => {
                    if (e.target.value) addSkill(e.target.value);
                  }}
                >
                  <option value="">
                    {remainingSkills.length
                      ? "Choose a skill to add…"
                      : "All predefined skills selected"}
                  </option>
                  {remainingSkills.map((sk) => (
                    <option key={sk} value={sk}>
                      {sk}
                    </option>
                  ))}
                </select>
              </FormField>
              {selectedSkills.length ? (
                <div className="flex flex-wrap gap-1.5">
                  {selectedSkills.map((sk) => (
                    <Badge key={sk} variant="secondary" className="gap-1 pr-1.5">
                      {sk}
                      <button
                        type="button"
                        aria-label={`Remove ${sk}`}
                        onClick={() => removeSkill(sk)}
                        className="hover:text-danger rounded-full p-0.5"
                      >
                        <X className="size-3" aria-hidden />
                      </button>
                    </Badge>
                  ))}
                </div>
              ) : (
                <p className="text-muted-foreground text-xs">No skills selected yet.</p>
              )}
            </div>

            <div className="grid gap-5 sm:grid-cols-3">
              <FormField id="githubUrl" label="GitHub URL" error={fe("githubUrl")}>
                <Input
                  name="githubUrl"
                  type="url"
                  defaultValue={initial.githubUrl}
                  placeholder="https://github.com/…"
                />
              </FormField>
              <FormField id="linkedinUrl" label="LinkedIn URL" error={fe("linkedinUrl")}>
                <Input
                  name="linkedinUrl"
                  type="url"
                  defaultValue={initial.linkedinUrl}
                  placeholder="https://linkedin.com/in/…"
                />
              </FormField>
              <FormField id="portfolioUrl" label="Portfolio URL" error={fe("portfolioUrl")}>
                <Input
                  name="portfolioUrl"
                  type="url"
                  defaultValue={initial.portfolioUrl}
                  placeholder="https://your-site.dev"
                />
              </FormField>
            </div>

            <div className="grid gap-5 sm:grid-cols-2">
              <FormField
                id="visibility"
                label="Profile visibility"
                description="Controls who can discover your profile."
                error={fe("visibility")}
              >
                <select name="visibility" className={selectClass} defaultValue={initial.visibility}>
                  <option value="public">Public (anyone + public showcase)</option>
                  <option value="campus">Campus only (signed-in SVCE students)</option>
                  <option value="private">Private (hidden from directories)</option>
                </select>
              </FormField>

              <div className="flex items-center gap-3 pt-6">
                <Checkbox
                  id="openToCollab"
                  checked={openToCollab}
                  onCheckedChange={(v) => setOpenToCollab(v === true)}
                />
                <label htmlFor="openToCollab" className="text-sm font-medium">
                  Open to collaborating on new projects
                </label>
              </div>
            </div>

            {result.serverError || firstError(result) ? (
              <p role="alert" className="text-danger text-sm font-medium">
                {firstError(result)}
              </p>
            ) : null}

            <div className="flex justify-end border-t pt-4">
              <Button type="submit" disabled={isPending}>
                <Save className="size-4" aria-hidden />
                {isPending ? "Saving…" : "Save Profile"}
              </Button>
            </div>
          </CardContent>
        </Card>
      </form>

      <form
        ref={passwordFormRef}
        onSubmit={(e) => {
          e.preventDefault();
          const fd = new FormData(e.currentTarget);
          const s = (k: string) => String(fd.get(k) ?? "");
          pwAction.execute({
            currentPassword: s("currentPassword"),
            newPassword: s("newPassword"),
            confirmPassword: s("confirmPassword"),
          });
        }}
      >
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <KeyRound className="text-primary size-4" aria-hidden />
              Password Modification
            </CardTitle>
            <CardDescription>
              Update your account password using Supabase Auth (requires current password).
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4">
            <div className="grid gap-4 sm:grid-cols-3">
              <FormField
                id="currentPassword"
                label="Current password"
                error={pfe("currentPassword")}
              >
                <Input
                  name="currentPassword"
                  type="password"
                  required
                  minLength={6}
                  autoComplete="current-password"
                />
              </FormField>
              <FormField id="newPassword" label="New password" error={pfe("newPassword")}>
                <Input
                  name="newPassword"
                  type="password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                />
              </FormField>
              <FormField
                id="confirmPassword"
                label="Confirm new password"
                error={pfe("confirmPassword")}
              >
                <Input
                  name="confirmPassword"
                  type="password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                />
              </FormField>
            </div>

            {pwAction.result.serverError || firstError(pwAction.result) ? (
              <p role="alert" className="text-danger text-sm font-medium">
                {firstError(pwAction.result)}
              </p>
            ) : null}

            <div className="flex items-center justify-between gap-3 border-t pt-4">
              <span className="text-muted-foreground inline-flex items-center gap-1.5 text-xs">
                <Lock className="size-3.5" aria-hidden />
                Managed via Supabase Auth
              </span>
              <Button type="submit" variant="outline" disabled={pwAction.isPending}>
                <Save className="size-4" aria-hidden />
                {pwAction.isPending ? "Updating…" : "Save Password"}
              </Button>
            </div>
          </CardContent>
        </Card>
      </form>
    </div>
  );
}
