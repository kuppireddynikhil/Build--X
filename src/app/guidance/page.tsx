"use client";

import { PageHeader } from "@/components/blocks/page-header";
import { StatusBadge } from "@/components/blocks/status-badge";
import { GuidanceForm } from "@/components/guidance-form";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useStudentStore } from "@/lib/student-store";
import { formatDateTime } from "@/lib/utils";
import { ExternalLink, MessageSquare } from "lucide-react";

export default function GuidancePage() {
  const { state } = useStudentStore();

  return (
    <div className="grid gap-6">
      <PageHeader
        title="Project Guidance & Mentorship"
        description="Submit architecture or hardware questions and track mentor responses from Build-X reviewers."
        breadcrumbs={[{ label: "Home", href: "/" }, { label: "Guidance" }]}
      />

      <div className="grid items-start gap-6 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <GuidanceForm />
        </div>

        <div className="grid gap-4 lg:col-span-7">
          <h2 className="text-base font-semibold">
            Your Guidance Requests &amp; Mentor Replies ({state.guidanceRequests.length})
          </h2>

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

                {req.repoUrl ? (
                  <a
                    href={req.repoUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-accent-brand inline-flex w-fit items-center gap-1 text-xs font-medium hover:underline"
                  >
                    Repository reference <ExternalLink className="size-3" aria-hidden />
                  </a>
                ) : null}

                {req.messages.length ? (
                  <div className="bg-muted/40 grid gap-2.5 rounded-xl border p-3.5">
                    <div className="text-muted-foreground flex items-center gap-1.5 text-xs font-semibold">
                      <MessageSquare className="size-3.5" aria-hidden />
                      Thread ({req.messages.length})
                    </div>
                    {req.messages.map((msg) => (
                      <div key={msg.id} className="bg-card rounded-lg border p-3 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold">
                            {msg.authorName}{" "}
                            <span className="text-accent-brand font-normal">
                              ({msg.authorRole})
                            </span>
                          </span>
                          <span className="text-muted-foreground">
                            {formatDateTime(msg.createdAt)}
                          </span>
                        </div>
                        <p className="text-foreground/90 mt-1 text-sm leading-relaxed">
                          {msg.body}
                        </p>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-muted-foreground text-xs italic">
                    Awaiting mentor assignment from Innovation Center.
                  </p>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
}
