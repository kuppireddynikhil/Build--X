"use client";

import { Button } from "@buildx/ui/components/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@buildx/ui/components/dialog";
import { cn } from "@buildx/ui/lib/utils";
import { ChevronLeft, ChevronRight, Expand, ExternalLink, PlayCircle } from "lucide-react";
import { useState } from "react";

type MediaImage = { url: string; alt: string | null };

export function ProjectGallery({
  title,
  images,
  videoUrl,
}: {
  title: string;
  images: MediaImage[];
  videoUrl?: string | null;
}) {
  const [selected, setSelected] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  const current = images[selected];
  const isDirectVideo = !!videoUrl && /\.(mp4|webm)(\?|$)/i.test(videoUrl);

  if (!images.length && !videoUrl) return null;

  return (
    <div className="grid gap-4">
      {current ? (
        <div className="bg-muted relative overflow-hidden rounded-xl border">
          <div className="relative aspect-[16/9] w-full">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={current.url}
              alt={current.alt || `${title} preview ${selected + 1}`}
              className="size-full object-cover"
            />
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => setLightboxOpen(true)}
              className="bg-background/90 absolute right-3 bottom-3 shadow-xs"
            >
              <Expand className="size-3.5" aria-hidden /> View full image
            </Button>
            {images.length > 1 ? (
              <>
                <Button
                  type="button"
                  size="icon"
                  variant="secondary"
                  aria-label="Previous image"
                  onClick={() => setSelected((i) => (i - 1 + images.length) % images.length)}
                  className="bg-background/85 absolute top-1/2 left-3 -translate-y-1/2 rounded-full shadow-xs"
                >
                  <ChevronLeft className="size-4" aria-hidden />
                </Button>
                <Button
                  type="button"
                  size="icon"
                  variant="secondary"
                  aria-label="Next image"
                  onClick={() => setSelected((i) => (i + 1) % images.length)}
                  className="bg-background/85 absolute top-1/2 right-3 -translate-y-1/2 rounded-full shadow-xs"
                >
                  <ChevronRight className="size-4" aria-hidden />
                </Button>
              </>
            ) : null}
          </div>

          {images.length > 1 ? (
            <div className="flex gap-2 overflow-x-auto border-t p-2.5">
              {images.map((img, i) => (
                <button
                  key={`${img.url}-${i}`}
                  type="button"
                  onClick={() => setSelected(i)}
                  aria-label={`Select image ${i + 1}`}
                  aria-current={i === selected}
                  className={cn(
                    "relative h-14 w-24 shrink-0 overflow-hidden rounded-lg border transition",
                    i === selected
                      ? "ring-primary border-primary ring-2"
                      : "opacity-75 hover:opacity-100",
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
            </div>
          ) : null}
        </div>
      ) : null}

      {videoUrl ? (
        <div className="bg-card rounded-xl border p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-medium">
              <PlayCircle className="text-primary size-4" aria-hidden />
              Demo Video
            </div>
            <Button asChild variant="outline" size="sm">
              <a href={videoUrl} target="_blank" rel="noopener noreferrer">
                Open video <ExternalLink className="size-3.5" aria-hidden />
              </a>
            </Button>
          </div>
          {isDirectVideo ? (
            <video
              controls
              preload="metadata"
              className="mt-3 aspect-video w-full rounded-lg bg-black"
              src={videoUrl}
            >
              Your browser does not support video playback.
            </video>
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
