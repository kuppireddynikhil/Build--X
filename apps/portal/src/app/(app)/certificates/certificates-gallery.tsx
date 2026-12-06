"use client";

import { linkedInAddToProfileUrl, verifyUrl } from "@buildx/certificates";
import { EmptyState } from "@buildx/ui/blocks/states";
import { Badge } from "@buildx/ui/components/badge";
import { Button } from "@buildx/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@buildx/ui/components/dialog";
import { toast } from "@buildx/ui/components/sonner";
import { cn } from "@buildx/ui/lib/utils";
import { formatDate } from "@buildx/utils";
import {
  Award,
  BadgeCheck,
  Copy,
  Download,
  Eye,
  ExternalLink,
  Share2,
  ShieldX,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { useAction } from "next-safe-action/hooks";
import Link from "next/link";
import { useState } from "react";
import { firstError } from "@/lib/action-errors";
import { getCertificateDownloadUrlAction } from "./actions";

export type PortalCertificate = {
  id: string;
  code: string;
  title: string;
  recipientName: string;
  issuedAt: string;
  status: "valid" | "revoked";
  revokedReason: string | null;
  hasPdf: boolean;
  eventTitle: string | null;
  projectTitle: string | null;
  qrDataUrl: string;
};

function CertificateVisual({
  cert,
  zoom = 1,
  compact = false,
}: {
  cert: PortalCertificate;
  zoom?: number;
  compact?: boolean;
}) {
  const revoked = cert.status === "revoked";

  return (
    <div
      style={
        zoom !== 1 ? { transform: `scale(${zoom})`, transformOrigin: "top center" } : undefined
      }
      className={cn(
        "from-brand via-brand/95 to-accent-brand/85 relative flex aspect-[842/595] w-full flex-col justify-between overflow-hidden rounded-xl border bg-gradient-to-br text-white shadow-sm transition-transform",
        compact ? "p-4" : "p-6 sm:p-10",
        revoked && "grayscale",
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="space-y-0.5">
          <p
            className={cn(
              "font-bold tracking-wider uppercase",
              compact ? "text-[10px]" : "text-xs",
            )}
          >
            BuildX · GDG on Campus SVCE & CSM
          </p>
          <p className={cn("text-white/75", compact ? "text-[10px]" : "text-xs")}>
            Certificate of Recognition
          </p>
        </div>
        <Badge variant={revoked ? "danger" : "success"} className="shrink-0">
          {revoked ? "Revoked" : "Verified"}
        </Badge>
      </div>

      <div className="my-auto space-y-1 text-center">
        <p
          className={cn(
            "tracking-widest text-white/75 uppercase",
            compact ? "text-[9px]" : "text-xs",
          )}
        >
          Awarded to
        </p>
        <p
          className={cn(
            "font-semibold tracking-tight",
            compact ? "text-base" : "text-2xl sm:text-3xl",
          )}
        >
          {cert.recipientName}
        </p>
        <p
          className={cn(
            "font-medium text-white/90",
            compact ? "line-clamp-2 text-xs" : "text-base sm:text-lg",
          )}
        >
          {cert.title}
        </p>
        {cert.projectTitle || cert.eventTitle ? (
          <p className={cn("text-white/75", compact ? "truncate text-[10px]" : "text-sm")}>
            {cert.projectTitle ? `Project: ${cert.projectTitle}` : `Event: ${cert.eventTitle}`}
          </p>
        ) : null}
      </div>

      <div className="flex items-end justify-between gap-2">
        <div className={cn("space-y-0.5 text-white/80", compact ? "text-[9px]" : "text-xs")}>
          <p>Issued {formatDate(cert.issuedAt, "long")}</p>
          <p className="font-mono">{cert.code}</p>
        </div>
        {cert.qrDataUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={cert.qrDataUrl}
            alt={`Verification QR code for ${cert.code}`}
            className={cn("rounded bg-white p-0.5", compact ? "size-10" : "size-16 sm:size-20")}
          />
        ) : null}
      </div>
    </div>
  );
}

export function CertificatesGallery({
  certificates,
  siteUrl,
}: {
  certificates: PortalCertificate[];
  siteUrl: string;
}) {
  const [active, setActive] = useState<PortalCertificate | null>(null);
  const [zoom, setZoom] = useState(1);

  const downloadAction = useAction(getCertificateDownloadUrlAction, {
    onSuccess: ({ data }) => {
      if (data?.url) {
        window.open(data.url, "_blank", "noopener,noreferrer");
      }
    },
    onError: ({ error }) => {
      toast.error(firstError(error) ?? "Could not download certificate PDF.");
    },
  });

  const copyLink = async (code: string) => {
    const url = verifyUrl(siteUrl, code);
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Verification link copied to clipboard.");
    } catch {
      toast.info(`Verification URL: ${url}`);
    }
  };

  if (certificates.length === 0) {
    return (
      <EmptyState
        icon={Award}
        title="No certificates earned yet"
        description="No certificates earned yet. Keep building and contributing to earn recognition through Build-X."
        action={
          <div className="flex flex-wrap gap-2">
            <Button asChild size="sm">
              <Link href="/projects">Your Projects</Link>
            </Button>
            <Button asChild size="sm" variant="outline">
              <Link href="/explore">Explore Projects</Link>
            </Button>
          </div>
        }
      />
    );
  }

  return (
    <>
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {certificates.map((cert) => {
          const publicVerifyUrl = verifyUrl(siteUrl, cert.code);
          const linkedInUrl = linkedInAddToProfileUrl({
            name: cert.title,
            code: cert.code,
            issuedAt: cert.issuedAt,
            url: publicVerifyUrl,
            organizationName: "BuildX — GDG on Campus SVCE",
          });
          const revoked = cert.status === "revoked";

          return (
            <article
              key={cert.id}
              className="bg-card shadow-card flex flex-col overflow-hidden rounded-xl border"
            >
              <button
                type="button"
                onClick={() => {
                  setZoom(1);
                  setActive(cert);
                }}
                className="group relative block p-3 text-left focus-visible:outline-none"
                aria-label={`Preview certificate: ${cert.title}`}
              >
                <CertificateVisual cert={cert} compact />
                <span className="bg-background/90 text-foreground absolute right-5 bottom-5 inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium opacity-0 shadow-xs transition group-hover:opacity-100 group-focus-visible:opacity-100">
                  <Eye className="size-3.5" aria-hidden /> Preview
                </span>
              </button>

              <div className="flex flex-1 flex-col gap-3 px-4 pb-4">
                <div className="space-y-1">
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="line-clamp-2 text-base leading-snug font-semibold">
                      {cert.title}
                    </h2>
                    {revoked ? (
                      <Badge variant="danger" className="shrink-0 gap-1">
                        <ShieldX className="size-3" aria-hidden /> Revoked
                      </Badge>
                    ) : (
                      <Badge variant="success" className="shrink-0 gap-1">
                        <BadgeCheck className="size-3" aria-hidden /> Valid
                      </Badge>
                    )}
                  </div>
                  <p className="text-muted-foreground text-xs">BuildX — GDG on Campus SVCE & CSM</p>
                  {cert.projectTitle || cert.eventTitle ? (
                    <p className="text-muted-foreground text-xs">
                      {cert.projectTitle
                        ? `Project: ${cert.projectTitle}`
                        : `Event: ${cert.eventTitle}`}
                    </p>
                  ) : null}
                  <p className="text-muted-foreground text-xs">
                    Issued {formatDate(cert.issuedAt)} ·{" "}
                    <span className="font-mono">{cert.code}</span>
                  </p>
                  {revoked && cert.revokedReason ? (
                    <p className="text-danger text-xs">Reason: {cert.revokedReason}</p>
                  ) : null}
                </div>

                <div className="mt-auto flex flex-wrap gap-2 border-t pt-3">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setZoom(1);
                      setActive(cert);
                    }}
                  >
                    <Eye className="size-3.5" aria-hidden /> View
                  </Button>
                  {!revoked && cert.hasPdf ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={downloadAction.isPending}
                      onClick={() => downloadAction.execute({ certificateId: cert.id })}
                    >
                      <Download className="size-3.5" aria-hidden /> Download
                    </Button>
                  ) : null}
                  {!revoked ? (
                    <Button asChild size="sm">
                      <a href={linkedInUrl} target="_blank" rel="noopener noreferrer">
                        <Share2 className="size-3.5" aria-hidden /> Share on LinkedIn
                      </a>
                    </Button>
                  ) : null}
                </div>
              </div>
            </article>
          );
        })}
      </div>

      <Dialog open={!!active} onOpenChange={(open) => !open && setActive(null)}>
        <DialogContent className="sm:max-w-4xl">
          {active ? (
            <>
              <DialogHeader>
                <div className="flex flex-wrap items-center justify-between gap-2 pr-6">
                  <div>
                    <DialogTitle>{active.title}</DialogTitle>
                    <DialogDescription>
                      Certificate ID <span className="font-mono">{active.code}</span> · Issued{" "}
                      {formatDate(active.issuedAt, "long")}
                    </DialogDescription>
                  </div>
                  <div className="flex items-center gap-1">
                    <Button
                      type="button"
                      size="icon"
                      variant="outline"
                      aria-label="Zoom out"
                      disabled={zoom <= 1}
                      onClick={() => setZoom((z) => Math.max(1, Number((z - 0.25).toFixed(2))))}
                    >
                      <ZoomOut className="size-4" aria-hidden />
                    </Button>
                    <span className="w-12 text-center text-xs tabular-nums">
                      {Math.round(zoom * 100)}%
                    </span>
                    <Button
                      type="button"
                      size="icon"
                      variant="outline"
                      aria-label="Zoom in"
                      disabled={zoom >= 1.5}
                      onClick={() => setZoom((z) => Math.min(1.5, Number((z + 0.25).toFixed(2))))}
                    >
                      <ZoomIn className="size-4" aria-hidden />
                    </Button>
                  </div>
                </div>
              </DialogHeader>

              <div className="max-h-[65vh] overflow-auto rounded-xl border p-2">
                <CertificateVisual cert={active} zoom={zoom} />
              </div>

              <DialogFooter className="flex-wrap justify-between gap-2 sm:justify-between">
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => void copyLink(active.code)}
                  >
                    <Copy className="size-3.5" aria-hidden /> Copy verification link
                  </Button>
                  <Button asChild size="sm" variant="outline">
                    <a
                      href={verifyUrl(siteUrl, active.code)}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <ExternalLink className="size-3.5" aria-hidden /> Open verify page
                    </a>
                  </Button>
                </div>

                <div className="flex flex-wrap gap-2">
                  {active.status !== "revoked" && active.hasPdf ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={downloadAction.isPending}
                      onClick={() => downloadAction.execute({ certificateId: active.id })}
                    >
                      <Download className="size-3.5" aria-hidden /> Download PDF
                    </Button>
                  ) : null}
                  {active.status !== "revoked" ? (
                    <Button asChild size="sm">
                      <a
                        href={linkedInAddToProfileUrl({
                          name: active.title,
                          code: active.code,
                          issuedAt: active.issuedAt,
                          url: verifyUrl(siteUrl, active.code),
                          organizationName: "BuildX — GDG on Campus SVCE",
                        })}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <Share2 className="size-3.5" aria-hidden /> Share on LinkedIn
                      </a>
                    </Button>
                  ) : null}
                </div>
              </DialogFooter>
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}
