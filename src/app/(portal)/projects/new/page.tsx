"use client";

import { StatusBadge } from "@/components/blocks/status-badge";
import { GuidanceForm } from "@/components/projects/guidance-form";
import { ProjectEditorForm } from "@/components/projects/project-editor-form";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useStudentStore } from "@/lib/student-store";
import { cn, formatDateTime } from "@/lib/utils";
import { CloudUpload, ExternalLink, HelpCircle, Phone, Sparkles } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense } from "react";

function NewProjectContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const mode: "project" | "guidance" =
    searchParams.get("mode") === "guidance" || searchParams.get("tab") === "guidance"
      ? "guidance"
      : "project";
  const setMode = (next: "project" | "guidance") => {
    router.replace(next === "guidance" ? "/projects/new?mode=guidance" : "/projects/new", {
      scroll: false,
    });
  };
  const { state } = useStudentStore();

  return (
    <div className="grid min-w-0 gap-6">
      <section className="rounded-2xl bg-gradient-to-r from-[var(--hero-from)] via-[var(--hero-via)] to-[var(--hero-to)] p-6 text-white shadow-sm sm:p-8">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-2xl space-y-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-medium">
              <Sparkles className="size-3.5" aria-hidden />
              {mode === "project" ? "Complete Project Submission" : "Mentor & Admin Guidance"}
            </span>
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
              {mode === "project"
                ? "Upload & Verify Your Campus Project"
                : "Request Project Guidance"}
            </h1>
            <p className="text-sm text-white/85 sm:text-base">
              {mode === "project"
                ? "Publish working prototypes to the Build-X directory for Admin Verification, or save a draft anytime."
                : "Stuck on architecture, hardware, or scope? Submit your issue for faculty mentors and club leads."}
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Upload mode"
            className="inline-flex w-fit shrink-0 items-center gap-1 rounded-xl bg-white/15 p-1.5"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === "project"}
              onClick={() => setMode("project")}
              className={cn(
                "inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition sm:text-sm",
                mode === "project"
                  ? "bg-background text-foreground shadow-xs"
                  : "text-white/90 hover:bg-white/10",
              )}
            >
              <CloudUpload className="size-4" aria-hidden />
              Complete Project
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "guidance"}
              onClick={() => setMode("guidance")}
              className={cn(
                "inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition sm:text-sm",
                mode === "guidance"
                  ? "bg-background text-foreground shadow-xs"
                  : "text-white/90 hover:bg-white/10",
              )}
            >
              <HelpCircle className="size-4" aria-hidden />
              Request Guidance
            </button>
          </div>
        </div>
      </section>

      {mode === "project" ? (
        <ProjectEditorForm />
      ) : (
        <div className="grid gap-8">
          <GuidanceForm />

          <section className="grid gap-4">
            <h2 className="text-base font-bold">
              Your Guidance Requests ({state.guidanceRequests.length})
            </h2>
            {state.guidanceRequests.length === 0 ? (
              <Card>
                <CardContent className="text-muted-foreground py-8 text-center text-sm">
                  No guidance requests submitted yet. Use the workflow above to ask a mentor or
                  club lead.
                </CardContent>
              </Card>
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                {state.guidanceRequests.map((req) => (
                  <Card key={req.id}>
                    <CardHeader className="pb-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant="outline" className="font-mono">
                            #{req.number}
                          </Badge>
                          <Badge variant="secondary">{req.departmentCode}</Badge>
                          <StatusBadge status={req.status} />
                        </div>
                        <span className="text-muted-foreground text-xs">
                          {formatDateTime(req.createdAt)}
                        </span>
                      </div>
                      <CardTitle className="mt-1 text-base">{req.subject}</CardTitle>
                      <CardDescription>
                        {req.projectTitle ? `Project: ${req.projectTitle}` : "General Guidance"}
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="grid gap-3 text-sm">
                      <p className="text-muted-foreground whitespace-pre-line">{req.abstract}</p>

                      {req.repoUrl || req.contactPhone ? (
                        <div className="flex flex-wrap items-center gap-4 text-xs">
                          {req.repoUrl ? (
                            <a
                              href={req.repoUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-accent-brand inline-flex w-fit items-center gap-1 font-medium hover:underline"
                            >
                              Repository reference <ExternalLink className="size-3" aria-hidden />
                            </a>
                          ) : null}
                          {req.contactPhone ? (
                            <span className="text-muted-foreground inline-flex items-center gap-1">
                              <Phone className="size-3" aria-hidden />
                              {req.contactPhone}
                            </span>
                          ) : null}
                        </div>
                      ) : null}
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}

export default function NewProjectPage() {
  return (
    <Suspense fallback={<div className="grid min-w-0 gap-6" />}>
      <NewProjectContent />
    </Suspense>
  );
}
