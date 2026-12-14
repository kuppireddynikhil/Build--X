"use client";

import { PageHeader } from "@/components/blocks/page-header";
import { EmptyState, ErrorState } from "@/components/blocks/states";
import { Avatar, AvatarFallback, AvatarImage, Skeleton } from "@/components/ui/misc";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PortalProjectCard } from "@/components/projects/portal-project-card";
import { organizationService } from "@/lib/organizations/organizationService";
import type { Organization, OrganizationEvent, OrganizationTeamMember } from "@/lib/types";
import {
  formatDate,
  getOrganizationGmailComposeUrl,
  getOrganizationSupportEmail,
  initials,
  sortOrganizationEventsByPriority,
} from "@/lib/utils";
import { CalendarDays, MapPin, Shield, Users } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { useStudentStore } from "@/lib/student-store";

function MemberCard({
  member,
  viewerId,
}: {
  member: OrganizationTeamMember;
  viewerId?: string;
}) {
  const branch = member.branchName ?? "Branch not provided";
  const year = member.studyYear ? `Year ${member.studyYear}` : "Year not provided";
  const targetId = member.profileId ?? `org-member-${member.id}`;
  const profileHref = member.profileId && member.profileId === viewerId ? "/profile" : `/profile/${targetId}`;

  return (
    <Link
      href={profileHref}
      className="group bg-card shadow-card hover:border-primary/40 flex items-start gap-3.5 rounded-xl border p-4 transition"
    >
      <Avatar className="border-border/80 bg-muted size-12 shrink-0 border shadow-xs">
        {member.avatarUrl ? <AvatarImage src={member.avatarUrl} alt={member.name} /> : null}
        <AvatarFallback className="bg-primary/10 text-primary text-sm font-bold">
          {initials(member.name)}
        </AvatarFallback>
      </Avatar>

      <div className="min-w-0 flex-1">
        <div className="flex min-h-9 items-center">
          <p className="group-hover:text-accent-brand truncate text-base font-bold leading-tight group-hover:underline sm:text-lg">
            {member.name}
          </p>
        </div>
        <p className="text-muted-foreground mt-0.5 truncate text-xs font-medium">
          {member.roleTitle}
        </p>
        <p className="text-muted-foreground mt-0.5 truncate text-xs" title={`${branch} · ${year}`}>
          {branch} · {year}
        </p>
      </div>
    </Link>
  );
}

export default function OrganizationProfilePage() {
  const { id: organizationId } = useParams<{ id: string }>();
  const { state } = useStudentStore();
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
        <Skeleton className="h-48 rounded-xl" />
        <Skeleton className="h-64 rounded-xl" />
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

  const prioritizedEvents = sortOrganizationEventsByPriority(events);
  const memberProfileIds = new Set(
    (organization.teamMembers ?? [])
      .map((member) => member.profileId)
      .filter((profileId): profileId is string => Boolean(profileId)),
  );
  const organizationProjects = state.projects.filter(
    (project) =>
      ["approved", "published", "featured"].includes(project.status) &&
      (project.organizationId === organization.id || memberProfileIds.has(project.ownerId)),
  );

  const roster = organization.teamMembers?.length
    ? organization.teamMembers
    : [
      {
        id: "fallback-lead",
        name: organization.head.name,
        role: "lead" as const,
        roleTitle: "Organization Lead",
      },
    ];

  const leads = roster.filter((m) => m.role === "lead");
  const domainLeads = roster.filter((m) => m.role === "domain_lead");
  const techSupport = roster.filter((m) => m.role === "tech_support");
  const members = roster.filter((m) => m.role === "member");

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
          <TabsTrigger value="projects">Projects ({organizationProjects.length})</TabsTrigger>
          <TabsTrigger value="events">Events ({events.length})</TabsTrigger>
        </TabsList>

        {/* Full-width stacked Overview: About first, Organization Heads & Members below */}
        <TabsContent value="overview" className="grid gap-6">
          <Card className="w-full">
            <CardHeader>
              <CardTitle>About</CardTitle>
              <CardDescription>{organization.shortDescription}</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-5">
              <p className="text-muted-foreground text-sm leading-relaxed">
                {organization.description}
              </p>
              <a
                href={getOrganizationGmailComposeUrl(organization)}
                target="_blank"
                rel="noopener noreferrer"
                className="w-fit text-sm font-medium text-blue-600 underline-offset-4 hover:underline dark:text-blue-400"
              >
                Contact Support ({getOrganizationSupportEmail(organization)})
              </a>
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

          <Card className="w-full">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Users className="text-primary size-5" aria-hidden />
                Organization Heads &amp; Team
              </CardTitle>
              <CardDescription>
                Meet the organization lead, domain leads, technical support lead, and active members.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-6">
              {leads.length > 0 ? (
                <section aria-label="Club Lead" className="grid gap-3">
                  <h3 className="text-muted-foreground text-xs font-semibold tracking-wider uppercase">
                    Organization Lead
                  </h3>
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {leads.map((member) => (
                      <MemberCard key={member.id} member={member} viewerId={state.viewer.id} />
                    ))}
                  </div>
                </section>
              ) : null}

              {domainLeads.length > 0 ? (
                <section aria-label="Domain Leads" className="grid gap-3 border-t pt-5">
                  <h3 className="text-muted-foreground text-xs font-semibold tracking-wider uppercase">
                    Domain Leads ({domainLeads.length})
                  </h3>
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {domainLeads.map((member) => (
                      <MemberCard key={member.id} member={member} viewerId={state.viewer.id} />
                    ))}
                  </div>
                </section>
              ) : null}

              {techSupport.length > 0 ? (
                <section aria-label="Technical Support" className="grid gap-3 border-t pt-5">
                  <h3 className="text-muted-foreground flex items-center gap-1.5 text-xs font-semibold tracking-wider uppercase">
                    <Shield className="size-3.5" aria-hidden />
                    Technical Support ({techSupport.length})
                  </h3>
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {techSupport.map((member) => (
                      <MemberCard key={member.id} member={member} viewerId={state.viewer.id} />
                    ))}
                  </div>
                </section>
              ) : null}

              {members.length > 0 ? (
                <section aria-label="Members" className="grid gap-3 border-t pt-5">
                  <h3 className="text-muted-foreground text-xs font-semibold tracking-wider uppercase">
                    Members ({members.length})
                  </h3>
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {members.map((member) => (
                      <MemberCard key={member.id} member={member} viewerId={state.viewer.id} />
                    ))}
                  </div>
                </section>
              ) : null}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="events" className="grid gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-semibold">All Organization Events ({prioritizedEvents.length})</h2>
              <p className="text-muted-foreground text-sm">
                Ordered by priority and schedule: Upcoming first, Ongoing second, and Completed third.
              </p>
            </div>
          </div>

          {prioritizedEvents.length === 0 ? (
            <EmptyState
              title="No organization events yet"
              description="Upcoming, ongoing, and completed events hosted by this organization appear here."
            />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {prioritizedEvents.map((event) => {
                const priorityLabel =
                  event.status === "upcoming"
                    ? "Upcoming"
                    : event.status === "ongoing"
                      ? "Ongoing"
                      : "Completed";
                return (
                  <Card key={event.id} className="overflow-hidden py-0">
                    {event.image ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={event.image} alt="" className="h-36 w-full object-cover" />
                    ) : null}
                    <CardHeader className="pt-5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <Badge
                          variant={
                            event.status === "upcoming"
                              ? "success"
                              : event.status === "ongoing"
                                ? "info"
                                : "secondary"
                          }
                        >
                          {priorityLabel}
                        </Badge>
                      </div>
                      <CardTitle className="mt-1 text-base">{event.title}</CardTitle>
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
                      {event.status === "upcoming" ? (
                        <Button
                          type="button"
                          size="sm"
                          className="bg-accent-brand hover:bg-accent-brand/90 mt-1 w-fit text-white"
                        >
                          Register Now
                        </Button>
                      ) : null}
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </TabsContent>

        <TabsContent value="projects" className="grid gap-6">
          <section className="grid gap-4">
            <div>
              <h2 className="font-semibold">Verified organization projects</h2>
              <p className="text-muted-foreground text-sm">
                Approved and published projects uploaded by this organization&apos;s listed members.
              </p>
            </div>
            {state.authLoading ? (
              <Skeleton className="h-56 rounded-xl" />
            ) : organizationProjects.length === 0 ? (
              <EmptyState
                title="No verified projects yet"
                description={
                  state.signedOut
                    ? "Sign in to browse verified projects from organization members."
                    : "Verified member projects will appear here after they are approved."
                }
              />
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {organizationProjects.map((project) => (
                  <PortalProjectCard key={project.id} project={project} />
                ))}
              </div>
            )}
          </section>
        </TabsContent>
      </Tabs>
    </div>
  );
}
