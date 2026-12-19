"use client";

import { PageHeader } from "@/components/blocks/page-header";
import { EmptyState, ErrorState } from "@/components/blocks/states";
import { StatusBadge } from "@/components/blocks/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "@/components/ui/sonner";
import { organizationService } from "@/lib/organizations/organizationService";
import { useStudentStore } from "@/lib/student-store";
import type { Organization, OrganizationEvent } from "@/lib/types";
import { formatDate, formatDateTime } from "@/lib/utils";
import { CalendarDays, MapPin, Ticket, Users, Video } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";

type EventFilter = "all" | "buildx" | `organization:${string}`;

export default function EventsPage() {
  const { state, actions } = useStudentStore();
  const [nowMs, setNowMs] = useState<number | null>(null);
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [organizationEvents, setOrganizationEvents] = useState<OrganizationEvent[]>([]);
  const [organizationEventsError, setOrganizationEventsError] = useState("");
  const [organizationEventsLoading, setOrganizationEventsLoading] = useState(true);
  const [organizationEventRegistrationAvailable, setOrganizationEventRegistrationAvailable] =
    useState(true);
  const [eventFilter, setEventFilter] = useState<EventFilter>("all");
  const [registrationInProgress, setRegistrationInProgress] = useState<string | null>(null);

  const loadOrganizationEvents = useCallback(async () => {
    setOrganizationEventsLoading(true);
    setOrganizationEventsError("");
    try {
      const {
        organizations: loadedOrganizations,
        events,
        organizationEventRegistrationAvailable: registrationAvailable,
      } =
        await organizationService.getEventCatalog();
      setOrganizations(loadedOrganizations);
      setOrganizationEvents(events);
      setOrganizationEventRegistrationAvailable(registrationAvailable);
    } catch (cause) {
      setOrganizationEventsError(
        cause instanceof Error ? cause.message : "Unable to load organization events.",
      );
    } finally {
      setOrganizationEventsLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => setNowMs(Date.now()), 0);
    return () => window.clearTimeout(t);
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => void loadOrganizationEvents(), 0);
    return () => window.clearTimeout(timer);
  }, [loadOrganizationEvents]);

  const organizationById = useMemo(
    () => new Map(organizations.map((organization) => [organization.id, organization])),
    [organizations],
  );
  const visibleCampusEvents =
    eventFilter === "all" || eventFilter === "buildx" ? state.events : [];
  const visibleOrganizationEvents =
    eventFilter === "all"
      ? organizationEvents
      : eventFilter.startsWith("organization:")
        ? organizationEvents.filter(
            (event) => `organization:${event.organizationId}` === eventFilter,
          )
        : [];
  const hasEvents = visibleCampusEvents.length + visibleOrganizationEvents.length > 0;

  async function updateOrganizationRegistration(
    event: OrganizationEvent,
    cancel = false,
  ) {
    if (state.authLoading) return;
    if (state.signedOut) {
      toast.error("Sign in to register for organization events.");
      return;
    }

    setRegistrationInProgress(event.id);
    try {
      const response = await fetch("/api/portal/action", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: cancel
            ? "cancelOrganizationEventRegistration"
            : "registerOrganizationEvent",
          eventId: event.id,
        }),
      });
      const result = (await response.json().catch(() => null)) as
        | { ok?: boolean; ticketCode?: string; error?: string }
        | null;
      if (!response.ok || !result?.ok) {
        throw new Error(result?.error ?? "Unable to update event registration.");
      }

      setOrganizationEvents((currentEvents) =>
        currentEvents.map((currentEvent) =>
          currentEvent.id === event.id
            ? {
                ...currentEvent,
                myRegistration:
                  cancel || !result.ticketCode
                    ? null
                    : { status: "registered", ticketCode: result.ticketCode },
              }
            : currentEvent,
        ),
      );
      toast.success(
        cancel
          ? "Registration cancelled."
          : `Registered! Ticket code: ${result.ticketCode}`,
      );
    } catch (cause) {
      toast.error(
        cause instanceof Error ? cause.message : "Unable to update event registration.",
      );
    } finally {
      setRegistrationInProgress(null);
    }
  }

  return (
    <div className="grid gap-6">
      <PageHeader
        title="Campus Events & Demo Days"
        description="Browse and register for Build-X events and events hosted by approved organizations."
        breadcrumbs={[{ label: "Home", href: "/" }, { label: "Events" }]}
      />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-muted-foreground text-sm">
          Filter events by Build-X or by organization.
        </p>
        <Select value={eventFilter} onValueChange={(value) => setEventFilter(value as EventFilter)}>
          <SelectTrigger className="sm:w-64">
            <SelectValue placeholder="All organizations" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All events</SelectItem>
            <SelectItem value="buildx">Build-X</SelectItem>
            {organizations.map((organization) => (
              <SelectItem key={organization.id} value={`organization:${organization.id}`}>
                {organization.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {!organizationEventRegistrationAvailable ? (
        <div
          role="status"
          className="border-warning/40 bg-warning/10 text-muted-foreground rounded-lg border px-4 py-3 text-sm"
        >
          Organization events are visible, but registration is not enabled yet. Apply{" "}
          <code className="text-foreground font-mono">
            20261218000001_organization_event_registrations.sql
          </code>{" "}
          in Supabase to enable registration.
        </div>
      ) : null}

      {organizationEventsError ? (
        <ErrorState
          title="Organization events unavailable"
          description={organizationEventsError}
          action={
            <Button
              variant="outline"
              onClick={() => void loadOrganizationEvents()}
            >
              Try again
            </Button>
          }
        />
      ) : null}

      {!organizationEventsLoading &&
      !state.authLoading &&
      !organizationEventsError &&
      !hasEvents ? (
        <EmptyState
          icon={CalendarDays}
          title={eventFilter === "all" ? "No events available" : "No events found"}
          description="Try another organization filter or check back later for new events."
        />
      ) : null}

      {hasEvents ? (
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {state.events.map((ev) => {
          if (!visibleCampusEvents.some((event) => event.id === ev.id)) return null;
          const isUpcoming =
            !ev.startsAt || nowMs === null || new Date(ev.startsAt).getTime() >= nowMs;
          const isRegistered = ev.myRegistration?.status === "registered";
          return (
            <Card key={ev.id} className="flex flex-col justify-between">
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Badge variant="secondary" className="capitalize">
                    {ev.type.replace("_", " ")}
                  </Badge>
                  {isRegistered ? <StatusBadge status="active" /> : null}
                </div>
                <CardTitle className="mt-2 text-lg">{ev.title}</CardTitle>
                <CardDescription>{ev.summary}</CardDescription>
              </CardHeader>

              <CardContent className="grid gap-4">
                <ul className="text-muted-foreground grid gap-2 text-xs">
                  <li className="flex items-center gap-2">
                    <CalendarDays className="size-3.5 shrink-0" aria-hidden />
                    <span>{formatDateTime(ev.startsAt)}</span>
                  </li>
                  <li className="flex items-center gap-2">
                    {ev.isOnline ? (
                      <Video className="size-3.5 shrink-0" aria-hidden />
                    ) : (
                      <MapPin className="size-3.5 shrink-0" aria-hidden />
                    )}
                    <span>{ev.venue || (ev.isOnline ? "Online" : "Campus Auditorium")}</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Users className="size-3.5 shrink-0" aria-hidden />
                    <span>
                      {ev.registeredCount} / {ev.capacity} spots filled
                    </span>
                  </li>
                </ul>

                {isRegistered && ev.myRegistration ? (
                  <div className="border-success/30 bg-success/5 flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 font-medium">
                      <Ticket className="text-success size-3.5" aria-hidden />
                      Ticket: <span className="font-mono">{ev.myRegistration.ticketCode}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        actions.cancelEventRegistration(ev.id);
                        toast.success("Registration cancelled.");
                      }}
                      className="text-danger font-semibold hover:underline"
                    >
                      Cancel
                    </button>
                  </div>
                ) : isUpcoming ? (
                  <Button
                    type="button"
                    size="sm"
                    className="bg-accent-brand hover:bg-accent-brand/90 text-white"
                    onClick={() => {
                      const code = actions.registerEvent(ev.id);
                      toast.success(`Registered! Ticket code: ${code}`);
                    }}
                  >
                    Register for Event
                  </Button>
                ) : null}
              </CardContent>
            </Card>
          );
        })}
        {visibleOrganizationEvents.map((event) => {
          const organization = organizationById.get(event.organizationId);
          const isRegistered = event.myRegistration?.status === "registered";
          const isUpcoming = event.status === "upcoming";
          const isWorking = registrationInProgress === event.id;
          return (
            <Card key={`organization:${event.id}`} className="flex flex-col justify-between">
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Badge variant="secondary">{organization?.name ?? "Organization event"}</Badge>
                  {isRegistered ? <StatusBadge status="active" /> : null}
                </div>
                <CardTitle className="mt-2 text-lg">{event.title}</CardTitle>
                <CardDescription>{event.description}</CardDescription>
              </CardHeader>
              <CardContent className="grid gap-4">
                <ul className="text-muted-foreground grid gap-2 text-xs">
                  <li className="flex items-center gap-2">
                    <CalendarDays className="size-3.5 shrink-0" aria-hidden />
                    <span>{formatDate(event.date)} · {event.time}</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <MapPin className="size-3.5 shrink-0" aria-hidden />
                    <span>{event.venue}</span>
                  </li>
                </ul>
                {isRegistered && event.myRegistration ? (
                  <div className="border-success/30 bg-success/5 flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 font-medium">
                      <Ticket className="text-success size-3.5" aria-hidden />
                      Ticket:{" "}
                      <span className="font-mono">{event.myRegistration.ticketCode}</span>
                    </span>
                    <button
                      type="button"
                      disabled={isWorking}
                      onClick={() => void updateOrganizationRegistration(event, true)}
                      className="text-danger font-semibold hover:underline disabled:opacity-50"
                    >
                      Cancel
                    </button>
                  </div>
                ) : isUpcoming ? (
                  <Button
                    type="button"
                    size="sm"
                    disabled={
                      state.authLoading ||
                      isWorking ||
                      !organizationEventRegistrationAvailable
                    }
                    className="bg-accent-brand hover:bg-accent-brand/90 text-white"
                    onClick={() => void updateOrganizationRegistration(event)}
                  >
                    {isWorking
                      ? "Registering..."
                      : organizationEventRegistrationAvailable
                        ? "Register for Event"
                        : "Registration unavailable"}
                  </Button>
                ) : null}
              </CardContent>
            </Card>
          );
        })}
      </div>
      ) : null}
    </div>
  );
}
