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
import { Send } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

const selectClass =
  "h-9 w-full rounded-md border bg-background px-3 text-sm shadow-xs focus-visible:outline-2 focus-visible:outline-ring";

export function GuidanceForm({ redirectOnSuccess }: { redirectOnSuccess?: string }) {
  const router = useRouter();
  const { state, taxonomy, actions } = useStudentStore();

  const [subject, setSubject] = useState("");
  const [departmentCode, setDepartmentCode] = useState(state.viewer.departmentCode || "CSE");
  const [projectId, setProjectId] = useState("");
  const [abstractText, setAbstractText] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [repoUrl, setRepoUrl] = useState("");

  const myProjects = state.projects.filter(
    (p) => p.ownerId === state.viewer.id || p.members.some((m) => m.id === state.viewer.id),
  );

  return (
    <Card>
      <CardHeader>
        <CardTitle>Request Project Guidance</CardTitle>
        <CardDescription>
          Ask faculty mentors or student leads for architecture advice, hardware help, or scope
          feedback before submitting for Admin Verification.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form
          className="grid gap-4"
          onSubmit={(e) => {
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
            setContactPhone("");
            setRepoUrl("");
            if (redirectOnSuccess) router.push(redirectOnSuccess);
          }}
        >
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

          <FormField label="Problem Abstract & Mentor Questions" htmlFor="g-abstract" required>
            <Textarea
              id="g-abstract"
              rows={4}
              value={abstractText}
              onChange={(e) => setAbstractText(e.target.value)}
              placeholder="Share where your team is blocked, constraints, or what review help you need..."
              required
            />
          </FormField>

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
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                placeholder="+91 98..."
              />
            </FormField>
          </div>

          <div className="flex justify-end">
            <Button
              type="submit"
              className="bg-accent-brand hover:bg-accent-brand/90 text-white"
            >
              <Send className="size-4" aria-hidden /> Submit Guidance Request
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
