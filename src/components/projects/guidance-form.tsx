"use client";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { FormField } from "@/components/ui/form-field";
import { Input, Textarea } from "@/components/ui/input";
import { toast } from "@/components/ui/sonner";
import { useStudentStore } from "@/lib/student-store";
import { cn } from "@/lib/utils";
import { CheckCircle2, Lightbulb, Send } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

const selectClass =
  "h-10 w-full min-w-0 max-w-full rounded-lg border bg-background px-3 text-sm shadow-2xs focus-visible:outline-2 focus-visible:outline-ring";

export function GuidanceForm({
  redirectOnSuccess,
  layout = "workflow",
}: {
  redirectOnSuccess?: string;
  layout?: "workflow" | "compact";
}) {
  const router = useRouter();
  const { state, taxonomy, actions } = useStudentStore();

  const [subject, setSubject] = useState("");
  const [departmentCode, setDepartmentCode] = useState(state.viewer.departmentCode || "CSE");
  const [projectId, setProjectId] = useState("");
  const [abstractText, setAbstractText] = useState("");
  const [contactPhoneOverride, setContactPhoneOverride] = useState<string | null>(null);
  const [repoUrl, setRepoUrl] = useState("");

  const contactPhone = contactPhoneOverride ?? (state.viewer.phone ?? "");

  const myProjects = state.projects.filter(
    (p) => p.ownerId === state.viewer.id || p.members.some((m) => m.id === state.viewer.id),
  );

  const step1Done = subject.trim().length >= 5;
  const step2Done = Boolean(departmentCode);
  const step3Done = abstractText.trim().length >= 15;
  const step4Done = Boolean(repoUrl.trim() || contactPhone.trim());

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (subject.trim().length < 5) {
      toast.error("Please enter a subject of at least 5 characters.");
      return;
    }
    if (abstractText.trim().length < 15) {
      toast.error("Please describe your problem abstract in at least 15 characters.");
      return;
    }
    const created = actions.createGuidanceRequest({
      subject,
      departmentCode,
      projectId: projectId || null,
      abstract: abstractText,
      contactPhone,
      repoUrl,
    });
    toast.success(`Guidance request #${created.number} created.`);
    setSubject("");
    setAbstractText("");
    setContactPhoneOverride(null);
    setRepoUrl("");
    if (redirectOnSuccess) router.push(redirectOnSuccess);
  };

  const formFields = (
    <>
      <section id="guidance-1" className="grid gap-4">
        <h2 className="text-base font-bold">1. Student Identity &amp; Guidance Topic</h2>

        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Student Name" htmlFor="g-student">
            <Input id="g-student" value={state.viewer.fullName} disabled />
          </FormField>
          <FormField label="Campus Email" htmlFor="g-email">
            <Input id="g-email" value={state.viewer.email} disabled />
          </FormField>
        </div>

        <FormField label="Topic / Subject" htmlFor="g-subject" required>
          <Input
            id="g-subject"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="e.g. Architecture review for LoRaWAN shuttle telemetry"
            required
          />
        </FormField>
      </section>

      <section id="guidance-2" className="grid gap-4 border-t pt-6">
        <h2 className="text-base font-bold">2. Department &amp; Project Context</h2>

        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Department" htmlFor="g-dept" required>
            <select
              id="g-dept"
              className={selectClass}
              value={departmentCode}
              onChange={(e) => setDepartmentCode(e.target.value)}
            >
              {taxonomy.departments.map((d) => (
                <option key={d.code} value={d.code}>
                  {d.code} — {d.name}
                </option>
              ))}
            </select>
          </FormField>

          <FormField label="Related Project (optional)" htmlFor="g-proj">
            <select
              id="g-proj"
              className={selectClass}
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
            >
              <option value="">General guidance (not tied to a draft)</option>
              {myProjects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
            </select>
          </FormField>
        </div>
      </section>

      <section id="guidance-3" className="grid gap-4 border-t pt-6">
        <h2 className="text-base font-bold">3. Problem Abstract &amp; Mentor Questions</h2>

        <FormField label="Describe Where Your Team Is Blocked" htmlFor="g-abstract" required>
          <Textarea
            id="g-abstract"
            rows={4}
            value={abstractText}
            onChange={(e) => setAbstractText(e.target.value)}
            placeholder="Share architecture questions, hardware constraints, or specific review help you need..."
            required
          />
        </FormField>
      </section>

      <section id="guidance-4" className="grid gap-4 border-t pt-6">
        <h2 className="text-base font-bold">4. Repository &amp; Contact Details</h2>

        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="GitHub / Prototype URL (optional)" htmlFor="g-repo">
            <Input
              id="g-repo"
              type="url"
              value={repoUrl}
              onChange={(e) => setRepoUrl(e.target.value)}
              placeholder="https://github.com/..."
            />
          </FormField>
          <FormField label="Contact Phone (optional)" htmlFor="g-phone">
            <Input
              id="g-phone"
              type="tel"
              value={contactPhone}
              onChange={(e) => setContactPhoneOverride(e.target.value)}
              placeholder="+91 98..."
            />
          </FormField>
        </div>

        <div className="flex justify-end border-t pt-4">
          <Button type="submit" className="bg-accent-brand hover:bg-accent-brand/90 text-white">
            <Send className="size-4" aria-hidden /> Submit Guidance Request
          </Button>
        </div>
      </section>
    </>
  );

  if (layout === "compact") {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Request Project Guidance</CardTitle>
          <CardDescription>
            Ask faculty mentors or student leads for architecture advice, hardware help, or scope
            feedback before uploading for review.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form className="grid w-full min-w-0 gap-6" onSubmit={handleSubmit}>
            {formFields}
          </form>
        </CardContent>
      </Card>
    );
  }

  const steps = [
    { num: 1, label: "Student & Topic", done: step1Done, href: "#guidance-1" },
    { num: 2, label: "Department & Context", done: step2Done, href: "#guidance-2" },
    { num: 3, label: "Problem & Questions", done: step3Done, href: "#guidance-3" },
    { num: 4, label: "Links & Submit", done: step4Done, href: "#guidance-4" },
  ];

  return (
    <div className="grid min-w-0 items-start gap-6 lg:grid-cols-[290px_minmax(0,1fr)]">
      {/* Left Workflow Checklist Sidebar matching ProjectEditorForm */}
      <aside className="bg-card border-border grid min-w-0 gap-4 rounded-2xl border p-5 shadow-xs lg:sticky lg:top-20">
        <div>
          <p className="text-muted-foreground text-[11px] font-semibold tracking-wider uppercase">
            Workflow Checklist
          </p>
          <h2 className="mt-1 text-base font-bold">Guidance Steps</h2>
        </div>

        <nav aria-label="Guidance steps" className="grid gap-2.5">
          {steps.map((s) => (
            <a
              key={s.num}
              href={s.href}
              className="border-border/80 hover:border-accent-brand/40 flex items-center gap-3 rounded-xl border p-3 text-sm font-medium transition-colors"
            >
              <span
                className={cn(
                  "flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-bold",
                  s.done
                    ? "bg-accent-brand text-white"
                    : "bg-primary text-primary-foreground",
                )}
              >
                {s.done ? <CheckCircle2 className="size-3.5" aria-hidden /> : s.num}
              </span>
              <span className="truncate">{s.label}</span>
            </a>
          ))}
        </nav>

        <div className="border-accent-brand/20 bg-accent-brand/5 rounded-xl border p-4">
          <div className="text-accent-brand flex items-center gap-1.5 text-xs font-bold">
            <Lightbulb className="size-4" aria-hidden />
            Mentor Guidance Tip
          </div>
          <p className="text-muted-foreground mt-1.5 text-xs leading-relaxed">
            Link a related project draft and share specific architecture or hardware blockers so
            faculty mentors and club leads can respond quickly.
          </p>
        </div>
      </aside>

      {/* Right Multi-Section Guidance Form */}
      <form
        className="bg-card border-border grid w-full min-w-0 gap-8 overflow-x-clip rounded-2xl border p-6 shadow-xs sm:p-8"
        onSubmit={handleSubmit}
      >
        {formFields}
      </form>
    </div>
  );
}
