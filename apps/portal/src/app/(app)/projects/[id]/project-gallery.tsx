"use client";

import { Button } from "@buildx/ui/components/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@buildx/ui/components/dialog";
import { cn } from "@buildx/ui/lib/utils";
import {
  ChevronLeft,
  ChevronRight,
  Expand,
  ShieldCheck,
  Sparkles,
  Video,
} from "lucide-react";
import { useState } from "react";

type MediaImage = { url: string; alt: string | null };

export function ProjectGallery({
  title,
  images,
  videoUrl,
  isVerified = false,
  statusText,
  onWatchDemo,
}: {
  title: string;
  images: MediaImage[];
  videoUrl?: string | null;
  isVerified?: boolean;
  statusText?: string;
  onWatchDemo?: () => void;
}) {
  const [selected, setSelected] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  const current = images[selected];

  return (
    <div className="bg-card border-border rounded-2xl border p-3 shadow-xs sm:p-4">
      <div className="relative aspect-[16/9] w-full overflow-hidden rounded-xl bg-slate-950">
        {current ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={current.url}
              alt={current.alt || `${title} preview ${selected + 1}`}
              className="size-full object-cover"
            />
            <button
              type="button"
              onClick={() => setLightboxOpen(true)}
              aria-label="Open full screen preview"
              className="absolute right-3 bottom-3 inline-flex items-center gap-1.5 rounded-lg bg-black/65 px-2.5 py-1.5 text-xs font-medium text-white backdrop-blur-xs transition hover:bg-black/80"
            >
              <Expand className="size-3.5" aria-hidden />
              <span className="hidden sm:inline">Full view</span>
            </button>
          </>
        ) : (
          <div className="from-hero-from via-hero-via to-hero-to flex size-full flex-col items-center justify-center bg-gradient-to-br p-6 text-center text-white">
            <Sparkles className="mb-2 size-8 text-white/80" aria-hidden />
            <p className="text-lg font-semibold">{title}</p>
            <p className="mt-1 text-xs text-white/75">Project visual showcase preview</p>
          </div>
        )}

        <div className="pointer-events-none absolute top-3 left-3">
          {isVerified ? (
            <span className="bg-success inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold text-white shadow-sm">
              <ShieldCheck className="size-3.5" aria-hidden />
              Admin Verified
            </span>
          ) : statusText ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-black/70 px-3 py-1 text-xs font-semibold text-white backdrop-blur-xs">
              {statusText}
            </span>
          ) : null}
        </div>

        {images.length > 1 ? (
          <>
            <button
              type="button"
              aria-label="Previous image"
              onClick={() => setSelected((i) => (i - 1 + images.length) % images.length)}
              className="absolute top-1/2 left-3 flex size-8 -translate-y-1/2 items-center justify-center rounded-full bg-black/60 text-white shadow-sm backdrop-blur-xs transition hover:bg-black/80"
            >
              <ChevronLeft className="size-4" aria-hidden />
            </button>
            <button
              type="button"
              aria-label="Next image"
              onClick={() => setSelected((i) => (i + 1) % images.length)}
              className="absolute top-1/2 right-3 flex size-8 -translate-y-1/2 items-center justify-center rounded-full bg-black/60 text-white shadow-sm backdrop-blur-xs transition hover:bg-black/80"
            >
              <ChevronRight className="size-4" aria-hidden />
            </button>
          </>
        ) : null}
      </div>

      {(images.length > 0 || videoUrl || onWatchDemo) ? (
        <div className="mt-3 flex flex-wrap items-center gap-2.5">
          {images.map((img, i) => (
            <button
              key={`${img.url}-${i}`}
              type="button"
              onClick={() => setSelected(i)}
              aria-label={`Select image ${i + 1}`}
              aria-current={i === selected}
              className={cn(
                "relative h-14 w-20 shrink-0 overflow-hidden rounded-xl border-2 transition sm:w-22",
                i === selected
                  ? "border-accent-brand ring-accent-brand/25 ring-2"
                  : "border-border opacity-80 hover:opacity-100",
              )}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={img.url}
                alt={img.alt || `${title} thumbnail ${i + 1}`}
                className="size-full object-cover"
              />
            </button>
          ))}

          {videoUrl || onWatchDemo ? (
            <Button
              type="button"
              variant="outline"
              onClick={onWatchDemo}
              className="border-accent-brand/30 bg-accent-brand/10 text-accent-brand hover:bg-accent-brand/15 hover:text-accent-brand h-14 rounded-xl px-4 text-xs font-semibold"
            >
              <Video className="size-4" aria-hidden />
              Watch Demo
            </Button>
          ) : null}
        </div>
      ) : null}

      {current ? (
        <Dialog open={lightboxOpen} onOpenChange={setLightboxOpen}>
          <DialogContent className="sm:max-w-4xl">
            <DialogHeader>
              <DialogTitle>
                {title} — Image {selected + 1} of {images.length}
              </DialogTitle>
            </DialogHeader>
            <div className="bg-muted flex max-h-[75vh] items-center justify-center overflow-hidden rounded-lg">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={current.url}
                alt={current.alt || title}
                className="max-h-[75vh] w-auto object-contain"
              />
            </div>
          </DialogContent>
        </Dialog>
      ) : null}
    </div>
  );
}
