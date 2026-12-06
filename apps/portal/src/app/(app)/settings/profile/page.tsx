import { requireAccess } from "@buildx/auth/server";
import { getProfile } from "@buildx/db/queries/people";
import { createClient } from "@buildx/db/server";
import { PageHeader } from "@buildx/ui/blocks/page-header";
import { Button } from "@buildx/ui/components/button";
import type { Metadata } from "next";
import Link from "next/link";
import { ProfileSettingsForm } from "../profile-form";

export const metadata: Metadata = { title: "Edit Profile" };

export default async function EditProfilePage() {
  const access = await requireAccess();
  const supabase = await createClient();

  const [profile, { data: allSkills }, { data: mySkillLinks }] = await Promise.all([
    getProfile(supabase, access.userId),
    supabase.from("skills").select("id, name").order("name"),
    supabase.from("profile_skills").select("skill_id").eq("profile_id", access.userId),
  ]);

  let departmentLabel = "";
  if (profile?.department_id) {
    const { data: dept } = await supabase
      .from("departments")
      .select("code, name")
      .eq("id", profile.department_id)
      .maybeSingle();
    if (dept) departmentLabel = `${dept.code} — ${dept.name}`;
  }

  const skillNameById = new Map((allSkills ?? []).map((s) => [s.id, s.name]));
  const mySkills = (mySkillLinks ?? [])
    .map((l) => skillNameById.get(l.skill_id))
    .filter((n): n is string => !!n);

  return (
    <div className="grid max-w-4xl gap-6">
      <PageHeader
        title="Edit Profile"
        description="Update your avatar, username, roll number, skills, links, and password."
        breadcrumbs={[{ label: "Settings", href: "/settings" }, { label: "Edit Profile" }]}
        actions={
          <Button asChild variant="outline" size="sm">
            <Link href="/profile">View Profile</Link>
          </Button>
        }
      />

      <ProfileSettingsForm
        availableSkills={allSkills ?? []}
        initial={{
          fullName: profile?.full_name ?? access.email,
          handle: profile?.handle ?? "",
          email: profile?.email ?? access.email,
          rollNumber: profile?.roll_number ?? "",
          departmentLabel,
          graduationYear: profile?.graduation_year ? String(profile.graduation_year) : "",
          bio: profile?.bio ?? "",
          avatarUrl: profile?.avatar_url ?? "",
          githubUrl: profile?.github_url ?? "",
          linkedinUrl: profile?.linkedin_url ?? "",
          portfolioUrl: profile?.portfolio_url ?? "",
          visibility: profile?.visibility ?? "campus",
          openToCollab: profile?.open_to_collab ?? false,
          skills: mySkills,
        }}
      />
    </div>
  );
}
