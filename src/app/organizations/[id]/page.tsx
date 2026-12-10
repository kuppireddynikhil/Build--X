"use client";

import { PageHeader } from "@/components/blocks/page-header";
import { EmptyState, ErrorState } from "@/components/blocks/states";
import { Skeleton } from "@/components/ui/misc";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { organizationService } from "@/lib/organizations/organizationService";
import type { Organization, OrganizationEvent } from "@/lib/types";
import { formatDate } from "@/lib/utils";
import { CalendarDays, CheckCircle2, ExternalLink, Mail, MapPin } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

export default function OrganizationProfilePage() {
  const { id: organizationId } = useParams<{ id: string }>();
  const [organization, setOrganization] = useState<Organization | null>(null);
  const [events, setEvents] = useState<OrganizationEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadOrganization = useCallback(
    () =>
      Promise.all([
        organizationService.getOrganizationById(organizationId),
        organizationService.getOrganizationEvents(organizationId),
      ])
        .then(([loadedOrganization, loadedEvents]) => {
          setOrganization(loadedOrganization);
          setEvents(loadedEvents);
        })
        .catch((cause: unknown) => {
          setError(cause instanceof Error ? cause.message : "Unable to load organization");
        })
        .finally(() => setLoading(false)),
    [organizationId],
  );

  useEffect(() => {
    void loadOrganization();
  }, [loadOrganization]);

  if (loading) {
    return (
      <div className="grid gap-6" aria-busy="true">
        <Skeleton className="h-64 rounded-xl" />
        <Skeleton className="h-10 w-72" />
        <div className="grid gap-4 md:grid-cols-2">
          <Skeleton className="h-48 rounded-xl" />
          <Skeleton className="h-48 rounded-xl" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="grid gap-6">
        <PageHeader
          title="Organization"
          breadcrumbs={[{ label: "Organizations", href: "/organizations" }]}
        />
        <ErrorState
          description={error}
          action={
            <Button
              variant="outline"
              onClick={() => {
                setError("");
                setLoading(true);
                void loadOrganization();
              }}
            >
              Try again
            </Button>
          }
        />
      </div>
    );
  }

  if (!organization) {
    return (
      <EmptyState
        title="Organization not found"
        description="This organization may be unpublished or is no longer available."
        action={
          <Button asChild>
            <Link href="/organizations">Back to discover</Link>
          </Button>
        }
      />
    );
  }

  const upcomingEvents = events.filter((event) => event.status === "upcoming");
  const completedEvents = events.filter((event) => event.status === "completed");

  return (
    <div className="grid gap-6">
      <PageHeader
        title={organization.name}
        description={`${organization.category} organization`}
        breadcrumbs={[
          { label: "Home", href: "/" },
          { label: "Organizations", href: "/organizations" },
          { label: organization.name },
        ]}
      />

      <Card className="overflow-hidden py-0">
        <div className="relative h-52 sm:h-64">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={organization.coverImage} alt="" className="h-full w-full object-cover" />
          <div className="absolute inset-0 bg-gradient-to-t from-black/55 to-transparent" />
          <div className="absolute bottom-4 left-4 flex items-center gap-3 text-white sm:left-6">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={organization.logo}
              alt=""
              className="size-16 rounded-xl border-2 border-white/70 bg-white/90 p-2"
            />
            <div>
              <h2 className="text-xl font-bold sm:text-2xl">{organization.name}</h2>
              <Badge variant="secondary">{organization.category}</Badge>
            </div>
          </div>
        </div>
      </Card>

      <Tabs defaultValue="overview" className="gap-5">
        <TabsList>
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="events">Events ({events.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>About</CardTitle>
              <CardDescription>{organization.shortDescription}</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-5">
              <p className="text-muted-foreground text-sm leading-relaxed">
                {organization.description}
              </p>
              <div>
                <h3 className="mb-2 text-sm font-semibold">Objectives</h3>
                <ul className="text-muted-foreground grid list-disc gap-1.5 pl-5 text-sm">
                  {organization.objectives.map((objective) => (
                    <li key={objective}>{objective}</li>
                  ))}
                </ul>
              </div>
              <div>
                <h3 className="mb-2 text-sm font-semibold">Activities &amp; Interests</h3>
                <div className="flex flex-wrap gap-2">
                  {organization.activities.map((activity) => (
                    <Badge key={activity} variant="outline">
                      {activity}
                    </Badge>
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Organization Head</CardTitle>
              <CardDescription>Contact the organization for information and enquiries.</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3">
              <p className="font-medium">{organization.head.name}</p>
              <Button asChild variant="outline" className="justify-start">
                <a href={`mailto:${organization.head.email}`}>
                  <Mail className="size-4" aria-hidden />
                  {organization.head.email}
                </a>
              </Button>
              <Button asChild variant="outline" className="justify-start">
                <a
                  href={organization.head.linkedinUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <ExternalLink className="size-4" aria-hidden />
                  LinkedIn profile
                </a>
              </Button>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="events" className="grid gap-6">
          {[
            { title: "Upcoming Events", items: upcomingEvents, icon: CalendarDays },
            { title: "Completed Events", items: completedEvents, icon: CheckCircle2 },
          ].map(({ title, items, icon: Icon }) => (
            <section key={title} className="grid gap-3">
              <h2 className="flex items-center gap-2 font-semibold">
                <Icon className="size-4" aria-hidden /> {title}
              </h2>
              {items.length === 0 ? (
                <EmptyState
                  title={`No ${title.toLowerCase()}`}
                  description="Organization events will appear here when available."
                />
              ) : (
                <div className="grid gap-3 md:grid-cols-2">
                  {items.map((event) => (
                    <Card key={event.id} className="overflow-hidden py-0">
                      {event.image ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={event.image} alt="" className="h-36 w-full object-cover" />
                      ) : null}
                      <CardHeader className="pt-5">
                        <CardTitle className="text-base">{event.title}</CardTitle>
                      </CardHeader>
                      <CardContent className="grid gap-3 pb-5">
                        <p className="text-muted-foreground text-sm">{event.description}</p>
                        <div className="text-muted-foreground grid gap-1.5 text-xs">
                          <span className="flex items-center gap-1.5">
                            <CalendarDays className="size-3.5" aria-hidden />
                            {formatDate(event.date)} · {event.time}
                          </span>
                          <span className="flex items-center gap-1.5">
                            <MapPin className="size-3.5" aria-hidden />
                            {event.venue}
                          </span>
                        </div>
                        <Badge
                          variant={event.status === "upcoming" ? "success" : "secondary"}
                          className="capitalize"
                        >
                          {event.status}
                        </Badge>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </section>
          ))}
        </TabsContent>
      </Tabs>
    </div>
  );
}
