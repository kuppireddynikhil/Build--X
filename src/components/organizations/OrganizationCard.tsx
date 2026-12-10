"use client";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import type { Organization } from "@/lib/types";
import { ArrowRight, Building2, CalendarDays, Users } from "lucide-react";
import Link from "next/link";

export function OrganizationCard({
  organization,
  upcomingEvents,
}: {
  organization: Organization;
  upcomingEvents?: number;
}) {
  return (
    <Card className="overflow-hidden py-0">
      <div className="bg-muted flex h-28 items-center justify-center border-b">
        <img
          src={organization.logo}
          alt=""
          className="size-16 object-contain"
        />
      </div>
      <CardContent className="grid flex-1 gap-4 p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="truncate font-semibold">{organization.name}</h2>
            <Badge variant="secondary" className="mt-2">{organization.category}</Badge>
          </div>
        </div>
        <p className="text-muted-foreground line-clamp-2 text-sm leading-relaxed">
          {organization.shortDescription}
        </p>
        <div className="text-muted-foreground flex flex-wrap items-center gap-4 text-xs">
          <span className="inline-flex items-center gap-1.5">
            <Users className="size-3.5" aria-hidden /> {organization.memberCount} members
          </span>
          {typeof upcomingEvents === "number" ? (
            <span className="inline-flex items-center gap-1.5">
              <CalendarDays className="size-3.5" aria-hidden /> {upcomingEvents} upcoming
            </span>
          ) : null}
        </div>
        <Button asChild size="sm" className="mt-auto w-full">
          <Link href={`/organizations/${organization.id}`}>
            <Building2 className="size-4" aria-hidden /> View Organization
            <ArrowRight className="ml-auto size-4" aria-hidden />
          </Link>
        </Button>
      </CardContent>
    </Card>
  );
}
