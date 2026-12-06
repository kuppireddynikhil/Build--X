import { requireAccess } from "@buildx/auth/server";
import { createClient } from "@buildx/db/server";
import { PageHeader } from "@buildx/ui/blocks/page-header";
import { EmptyState } from "@buildx/ui/blocks/states";
import { Button } from "@buildx/ui/components/button";
import { Card, CardContent, CardHeader, CardTitle } from "@buildx/ui/components/card";
import { HelpCircle, LifeBuoy } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Help & FAQs" };

function stripTags(html: string) {
  return html
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export default async function HelpPage() {
  await requireAccess();
  const { data: faqs } = await (
    await createClient()
  )
    .from("faqs")
    .select("id, question, answer_html, category")
    .eq("is_published", true)
    .order("position", { ascending: true });

  const items = faqs ?? [];

  return (
    <div className="grid max-w-4xl gap-6">
      <PageHeader
        title="Help & FAQs"
        description="Answers to common questions about Build-X submissions, teams, and certificates."
        actions={
          <Button asChild size="sm">
            <Link href="/guidance">
              <LifeBuoy className="size-4" aria-hidden /> Request Project Guidance
            </Link>
          </Button>
        }
      />

      {items.length === 0 ? (
        <EmptyState
          icon={HelpCircle}
          title="No FAQs published yet"
          description="Need project help or mentorship? Submit a guidance request."
          action={
            <Button asChild size="sm">
              <Link href="/guidance">Go to Guidance</Link>
            </Button>
          }
        />
      ) : (
        <div className="grid gap-4">
          {items.map((faq) => (
            <Card key={faq.id}>
              <CardHeader className="pb-2">
                <CardTitle className="text-base">{faq.question}</CardTitle>
              </CardHeader>
              <CardContent className="text-muted-foreground text-sm leading-relaxed">
                {stripTags(faq.answer_html)}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
