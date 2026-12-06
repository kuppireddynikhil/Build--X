import { requireAccess } from "@buildx/auth/server";
import { PageHeader } from "@buildx/ui/blocks/page-header";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@buildx/ui/components/card";
import { ArrowRight, Mail, UserCog } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireAccess();
  const sp = await searchParams;

  if (sp.tab === "profile") redirect("/settings/profile");
  if (sp.tab === "contact") redirect("/settings/contact");

  return (
    <div className="grid max-w-4xl gap-6">
      <PageHeader
        title="Settings"
        description="Choose a setting to manage your profile or contact Build-X administrators."
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <Link href="/settings/profile" className="group block">
          <Card className="hover:border-primary/50 h-full transition">
            <CardHeader>
              <div className="bg-primary/10 text-primary mb-2 flex size-10 items-center justify-center rounded-lg">
                <UserCog className="size-5" aria-hidden />
              </div>
              <CardTitle className="flex items-center justify-between text-lg">
                Edit Profile
                <ArrowRight
                  className="text-muted-foreground size-4 transition-transform group-hover:translate-x-0.5"
                  aria-hidden
                />
              </CardTitle>
              <CardDescription>
                Update your avatar, username, roll number, skills, social links, and password.
              </CardDescription>
            </CardHeader>
            <CardContent />
          </Card>
        </Link>

        <Link href="/settings/contact" className="group block">
          <Card className="hover:border-primary/50 h-full transition">
            <CardHeader>
              <div className="bg-primary/10 text-primary mb-2 flex size-10 items-center justify-center rounded-lg">
                <Mail className="size-5" aria-hidden />
              </div>
              <CardTitle className="flex items-center justify-between text-lg">
                Contact
                <ArrowRight
                  className="text-muted-foreground size-4 transition-transform group-hover:translate-x-0.5"
                  aria-hidden
                />
              </CardTitle>
              <CardDescription>
                View campus support hours, FAQs, and send a tracked message to Build-X
                administrators.
              </CardDescription>
            </CardHeader>
            <CardContent />
          </Card>
        </Link>
      </div>
    </div>
  );
}
