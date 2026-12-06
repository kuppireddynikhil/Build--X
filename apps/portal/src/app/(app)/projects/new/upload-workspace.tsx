"use client";

import { cn } from "@buildx/ui/lib/utils";
import { CloudUpload, HelpCircle, Sparkles } from "lucide-react";
import { useState } from "react";
import { GuidanceForm } from "@/components/guidance-form";
import { NewProjectForm } from "./new-project-form";

type DeptOption = { id: string; label: string };
type TaxonomyOption = { slug: string; name: string };

export function UploadProjectWorkspace({
  defaultMode,
  departments,
  categories,
  techStacks,
  allowedDomains,
  currentUser,
  myProjects,
}: {
  defaultMode: "project" | "guidance";
  departments: DeptOption[];
  categories: TaxonomyOption[];
  techStacks: TaxonomyOption[];
  allowedDomains: string[];
  currentUser: {
    name: string;
    email: string;
    rollNumber: string | null;
    departmentId: string | null;
    departmentLabel: string | null;
  };
  myProjects: { id: string; title: string }[];
}) {
  const [mode, setMode] = useState<"project" | "guidance">(defaultMode);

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
        <NewProjectForm
          departments={departments}
          categories={categories}
          techStacks={techStacks}
          allowedDomains={allowedDomains}
          currentUser={currentUser}
        />
      ) : (
        <div className="max-w-4xl">
          <GuidanceForm
            studentName={currentUser.name}
            studentEmail={currentUser.email}
            defaultDepartmentId={currentUser.departmentId}
            departments={departments}
            myProjects={myProjects}
            redirectOnSuccess="/guidance"
          />
        </div>
      )}
    </div>
  );
}
