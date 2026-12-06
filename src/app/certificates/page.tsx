"use client";

import { PageHeader } from "@/components/blocks/page-header";
import { StatusBadge } from "@/components/blocks/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/sonner";
import { useStudentStore } from "@/lib/student-store";
import { formatDate } from "@/lib/utils";
import { Award, CheckCircle2, Copy, ShieldCheck } from "lucide-react";
import { useState } from "react";

export default function CertificatesPage() {
  const { state } = useStudentStore();
  const [verifyCode, setVerifyCode] = useState("");
  const [verifiedId, setVerifiedId] = useState<string | null>(null);

  const matchedCert = verifiedId
    ? state.certificates.find((c) => c.id === verifiedId)
    : null;

  return (
    <div className="grid gap-6">
      <PageHeader
        title="Earned Certificates"
        description="Verifiable credentials awarded for verified Build-X projects, hackathons, and campus showcases."
        breadcrumbs={[{ label: "Home", href: "/" }, { label: "Certificates" }]}
      />

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <ShieldCheck className="text-accent-brand size-5" aria-hidden />
            Verify a Certificate Code
          </CardTitle>
          <CardDescription>
            Test instant client-side credential verification using any certificate code below.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3">
          <form
            className="flex flex-wrap gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              const clean = verifyCode.trim().toUpperCase();
              const found = state.certificates.find((c) => c.code.toUpperCase() === clean);
              if (!found) {
                setVerifiedId(null);
                toast.error("No certificate matched that code.");
              } else {
                setVerifiedId(found.id);
                toast.success(`Verified certificate ${found.code}!`);
              }
            }}
          >
            <Input
              value={verifyCode}
              onChange={(e) => setVerifyCode(e.target.value)}
              placeholder="e.g. BX-2026-9K4M2P"
              className="max-w-xs font-mono"
            />
            <Button type="submit" size="sm">
              Verify Credential
            </Button>
          </form>

          {matchedCert ? (
            <div className="border-success/40 bg-success/5 flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3.5 text-sm">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="text-success size-4 shrink-0" aria-hidden />
                <span>
                  <strong>{matchedCert.title}</strong> — issued to {matchedCert.recipientName} on{" "}
                  {formatDate(matchedCert.issuedAt)}
                </span>
              </div>
              <Badge variant="success">Authentic · Valid</Badge>
            </div>
          ) : null}
        </CardContent>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        {state.certificates.map((cert) => (
          <Card key={cert.id} className="overflow-hidden">
            <div className="h-1.5 bg-gradient-to-r from-[var(--hero-from)] via-[var(--hero-via)] to-[var(--hero-to)]" />
            <CardHeader>
              <div className="flex items-start justify-between gap-2">
                <div className="bg-primary/10 text-primary flex size-10 items-center justify-center rounded-xl">
                  <Award className="size-5" aria-hidden />
                </div>
                <StatusBadge status={cert.status} />
              </div>
              <CardTitle className="mt-3 text-base">{cert.title}</CardTitle>
              <CardDescription>
                Awarded to {cert.recipientName}
                {cert.eventTitle ? ` · ${cert.eventTitle}` : ""}
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3 text-xs">
              <div className="bg-muted/40 grid gap-1 rounded-lg border p-3">
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Certificate ID</span>
                  <span className="font-mono font-semibold">{cert.code}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Issued Date</span>
                  <span>{formatDate(cert.issuedAt, "long")}</span>
                </div>
                {cert.projectTitle ? (
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">Project</span>
                    <span className="font-medium">{cert.projectTitle}</span>
                  </div>
                ) : null}
                <div className="flex items-center justify-between gap-2 pt-1">
                  <span className="text-muted-foreground shrink-0">Integrity Hash</span>
                  <span className="text-muted-foreground truncate font-mono">{cert.hash}</span>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    navigator.clipboard?.writeText(cert.code);
                    setVerifyCode(cert.code);
                    toast.success(`Copied ${cert.code}`);
                  }}
                >
                  <Copy className="size-3.5" aria-hidden /> Copy Code
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    setVerifyCode(cert.code);
                    setVerifiedId(cert.id);
                  }}
                >
                  Inspect Verification
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
