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
import { ExternalLink, Phone } from "lucide-react";

export default function GuidancePage() {
  const { state } = useStudentStore();

  return (
    <div className="grid gap-6">
      <PageHeader
        title="Project Guidance"
        description="Submit architecture or hardware guidance requests. Follow-up communication continues via campus email or contact."
        breadcrumbs={[{ label: "Home", href: "/" }, { label: "Guidance" }]}
      />

      <div className="grid items-start gap-6 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <GuidanceForm layout="compact" />
        </div>

        <div className="grid gap-4 lg:col-span-7">
          <h2 className="text-base font-semibold">
            Your Guidance Requests ({state.guidanceRequests.length})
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
      </div>
    </div>
  );
}
