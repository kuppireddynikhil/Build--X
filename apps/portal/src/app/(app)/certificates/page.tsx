import { requireAccess } from "@buildx/auth/server";
import { qrDataUrl, verifyUrl } from "@buildx/certificates";
import { createClient } from "@buildx/db/server";
import { PageHeader } from "@buildx/ui/blocks/page-header";
import type { Metadata } from "next";
import { CertificatesGallery, type PortalCertificate } from "./certificates-gallery";

export const metadata: Metadata = { title: "My Certificates" };

export default async function CertificatesPage() {
  const access = await requireAccess();
  const supabase = await createClient();
  const { data } = await supabase
    .from("certificates")
    .select(
      "id, code, title, recipient_name, issued_at, status, revoked_reason, pdf_key, event_id, project_id",
    )
    .eq("recipient_id", access.userId)
    .order("issued_at", { ascending: false });

  const certs = data ?? [];
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://buildxsvce.me";

  const eventIds = [...new Set(certs.map((c) => c.event_id).filter((x): x is string => !!x))];
  const projectIds = [...new Set(certs.map((c) => c.project_id).filter((x): x is string => !!x))];

  const [{ data: events }, { data: projects }] = await Promise.all([
    eventIds.length
      ? supabase.from("events").select("id, title").in("id", eventIds)
      : Promise.resolve({ data: [] as { id: string; title: string }[] }),
    projectIds.length
      ? supabase.from("projects").select("id, title").in("id", projectIds)
      : Promise.resolve({ data: [] as { id: string; title: string }[] }),
  ]);

  const eventTitle = new Map((events ?? []).map((e) => [e.id, e.title]));
  const projectTitle = new Map((projects ?? []).map((p) => [p.id, p.title]));

  const items: PortalCertificate[] = await Promise.all(
    certs.map(async (c) => ({
      id: c.id,
      code: c.code,
      title: c.title,
      recipientName: c.recipient_name,
      issuedAt: c.issued_at,
      status: c.status,
      revokedReason: c.revoked_reason,
      hasPdf: !!c.pdf_key,
      eventTitle: c.event_id ? (eventTitle.get(c.event_id) ?? null) : null,
      projectTitle: c.project_id ? (projectTitle.get(c.project_id) ?? null) : null,
      qrDataUrl: await qrDataUrl(verifyUrl(siteUrl, c.code)),
    })),
  );

  return (
    <div className="grid gap-6">
      <PageHeader
        title="My Certificates"
        description="Celebrate your achievements and share your Build-X journey."
      />
      <CertificatesGallery certificates={items} siteUrl={siteUrl} />
    </div>
  );
}
