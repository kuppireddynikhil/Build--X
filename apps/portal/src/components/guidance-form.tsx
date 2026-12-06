"use client";

import { Button } from "@buildx/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@buildx/ui/components/card";
import { FormField } from "@buildx/ui/components/form-field";
import { Input, Textarea } from "@buildx/ui/components/input";
import { toast } from "@buildx/ui/components/sonner";
import { useAction } from "next-safe-action/hooks";
import { useRouter } from "next/navigation";
import { useRef } from "react";
import { fieldError, firstError } from "@/lib/action-errors";
import { createGuidanceRequestAction } from "@/app/(app)/guidance/actions";

const selectClass =
  "h-9 w-full rounded-md border bg-background px-3 text-sm shadow-xs focus-visible:outline-2 focus-visible:outline-ring";

export function GuidanceForm({
  studentName,
  studentEmail,
  defaultDepartmentId,
  departments,
  myProjects = [],
  redirectOnSuccess,
}: {
  studentName: string;
  studentEmail: string;
  defaultDepartmentId?: string | null;
  departments: { id: string; label: string }[];
  myProjects?: { id: string; title: string }[];
  redirectOnSuccess?: string;
}) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const { execute, result, isPending } = useAction(createGuidanceRequestAction, {
    onSuccess: ({ data }) => {
      toast.success(`Guidance request #${data?.number ?? ""} submitted.`);
      formRef.current?.reset();
      if (redirectOnSuccess) router.push(redirectOnSuccess);
      else router.refresh();
    },
    onError: ({ error }) => {
      toast.error(firstError(error) ?? "Could not submit guidance request.");
    },
  });

  const fe = (k: string) => fieldError(result, k);

  return (
    <form
      ref={formRef}
      className="grid gap-6"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        const s = (k: string) => String(fd.get(k) ?? "");
        execute({
          departmentId: s("departmentId"),
          title: s("title"),
          abstract: s("abstract"),
          description: s("description"),
          contactEmail: s("contactEmail"),
          contactPhone: s("contactPhone") || undefined,
          repoUrl: s("repoUrl"),
          projectId: s("projectId") || undefined,
        });
      }}
    >
      <Card>
        <CardHeader>
          <CardTitle>Request Project Guidance</CardTitle>
          <CardDescription>
            Stuck on architecture, hardware, or scope? Submit a guidance request for faculty mentors
            and Build-X leads.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-5">
          <div className="grid gap-5 sm:grid-cols-2">
            <FormField id="studentName" label="Student name">
              <Input value={studentName} readOnly disabled />
            </FormField>
            <FormField id="departmentId" label="Department" error={fe("departmentId")}>
              <select
                name="departmentId"
                className={selectClass}
                required
                defaultValue={defaultDepartmentId ?? ""}
              >
                <option value="" disabled>
                  Select department
                </option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.label}
                  </option>
                ))}
              </select>
            </FormField>
          </div>

          <FormField id="title" label="Problem title" error={fe("title")}>
            <Input
              name="title"
              required
              maxLength={160}
              placeholder="e.g. MQTT sensor packet loss on ESP32 gateway"
            />
          </FormField>

          <FormField
            id="abstract"
            label="Project abstract"
            description="Summarize what your project does and its goal."
            error={fe("abstract")}
          >
            <Textarea name="abstract" rows={3} required maxLength={1500} />
          </FormField>

          <FormField
            id="description"
            label="Detailed issue description"
            description="What have you tried, what is failing, and what kind of help do you need?"
            error={fe("description")}
          >
            <Textarea name="description" rows={5} required maxLength={4000} />
          </FormField>

          <div className="grid gap-5 sm:grid-cols-2">
            <FormField id="contactEmail" label="Contact email" error={fe("contactEmail")}>
              <Input name="contactEmail" type="email" required defaultValue={studentEmail} />
            </FormField>
            <FormField
              id="contactPhone"
              label="Contact phone (optional)"
              error={fe("contactPhone")}
            >
              <Input name="contactPhone" type="tel" placeholder="+91 98765 43210" />
            </FormField>
            <FormField id="repoUrl" label="GitHub repository URL (optional)" error={fe("repoUrl")}>
              <Input name="repoUrl" type="url" placeholder="https://github.com/…" />
            </FormField>
            {myProjects.length ? (
              <FormField id="projectId" label="Related project (optional)" error={fe("projectId")}>
                <select name="projectId" className={selectClass} defaultValue="">
                  <option value="">None / not yet created</option>
                  {myProjects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title}
                    </option>
                  ))}
                </select>
              </FormField>
            ) : null}
          </div>
        </CardContent>
      </Card>

      {result.serverError ? (
        <p role="alert" className="text-danger text-sm font-medium">
          {firstError(result)}
        </p>
      ) : null}

      <div className="flex justify-end">
        <Button type="submit" disabled={isPending}>
          {isPending ? "Submitting…" : "Submit Guidance Request"}
        </Button>
      </div>
    </form>
  );
}
