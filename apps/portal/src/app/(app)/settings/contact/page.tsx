import { requireAccess } from "@buildx/auth/server";
import { getProfile } from "@buildx/db/queries/people";
import { createClient } from "@buildx/db/server";
import { PageHeader } from "@buildx/ui/blocks/page-header";
import type { Metadata } from "next";
import { ContactPanel } from "../contact-panel";

export const metadata: Metadata = { title: "Contact" };

function stripTags(html: string) {
  return html
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export default async function ContactSettingsPage() {
  const access = await requireAccess();
  const supabase = await createClient();

  const [profile, { data: faqs }] = await Promise.all([
    getProfile(supabase, access.userId),
    supabase
      .from("faqs")
      .select("id, question, answer_html")
      .eq("is_published", true)
      .order("position", { ascending: true }),
  ]);

  return (
    <div className="grid max-w-5xl gap-6">
      <PageHeader
        title="Contact"
        description="Reach Build-X administrators or browse frequently asked questions."
        breadcrumbs={[{ label: "Settings", href: "/settings" }, { label: "Contact" }]}
      />

      <ContactPanel
        defaultName={profile?.full_name ?? ""}
        defaultEmail={profile?.email ?? access.email}
        faqs={(faqs ?? []).map((f) => ({
          id: f.id,
          question: f.question,
          answer: stripTags(f.answer_html),
        }))}
      />
    </div>
  );
}
