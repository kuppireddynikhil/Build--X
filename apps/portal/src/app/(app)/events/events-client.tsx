"use client";

import type { PortalEventItem } from "@buildx/db/queries/portal";
import { EmptyState } from "@buildx/ui/blocks/states";
import { StatusBadge } from "@buildx/ui/blocks/status-badge";
import { Badge } from "@buildx/ui/components/badge";
import { Button } from "@buildx/ui/components/button";
import { toast } from "@buildx/ui/components/sonner";
import { cn } from "@buildx/ui/lib/utils";
import { formatDate } from "@buildx/utils";
import { CalendarDays, Clock, ExternalLink, MapPin, Ticket } from "lucide-react";
import { useAction } from "next-safe-action/hooks";
import { useMemo, useState } from "react";
import { firstError } from "@/lib/action-errors";
import { cancelEventRegistrationAction, registerEventAction } from "./actions";

const TYPE_LABELS: Record<string, string> = {
  all: "All events",
  workshop: "Workshop",
  hackathon: "Hackathon",
  talk: "Seminar / Talk",
  demo_day: "Demo Day / Exhibition",
  competition: "Competition",
  meetup: "Meetup",
  other: "Other",
};

function formatTimeRange(startsAt: string, endsAt: string) {
  const s = new Date(startsAt);
  const e = new Date(endsAt);
  const fmt = new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit" });
  return `${fmt.format(s)} – ${fmt.format(e)}`;
}

function EventCard({
  event,
  isPast,
  siteUrl,
  pendingId,
  onRegister,
  onCancel,
}: {
  event: PortalEventItem;
  isPast: boolean;
  siteUrl: string;
  pendingId: string | null;
  onRegister: (id: string) => void;
  onCancel: (id: string) => void;
}) {
  const isPending = pendingId === event.id;
  const reg = event.registration;
  const isRegistered = reg && reg.status !== "cancelled";
  const externalUrl = event.registration_url;
  const fallbackEventUrl = `${siteUrl}/events/${event.slug}`;

  return (
    <article className="bg-card shadow-card grid overflow-hidden rounded-xl border md:grid-cols-[1fr_280px]">
      <div className="flex flex-col justify-between gap-4 p-5">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="secondary">{TYPE_LABELS[event.type] ?? event.type}</Badge>
            {event.is_online ? <Badge variant="outline">Online</Badge> : null}
            {isRegistered ? <StatusBadge status={reg.status} /> : null}
          </div>

          <h3 className="text-lg font-semibold tracking-tight">{event.title}</h3>
          {event.summary ? (
            <p className="text-muted-foreground line-clamp-2 text-sm">{event.summary}</p>
          ) : null}
        </div>

        <div className="text-muted-foreground flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs">
          <span className="inline-flex items-center gap-1.5">
            <CalendarDays className="size-3.5" aria-hidden />
            {formatDate(event.starts_at, "long")}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Clock className="size-3.5" aria-hidden />
            {formatTimeRange(event.starts_at, event.ends_at)}
          </span>
          {event.venue || event.is_online ? (
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="size-3.5" aria-hidden />
              {event.venue ?? "Online"}
            </span>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t pt-3">
          {externalUrl ? (
            <Button asChild size="sm">
              <a href={externalUrl} target="_blank" rel="noopener noreferrer">
                {isPast ? "Event website" : "Register / Event website"}{" "}
                <ExternalLink className="size-3.5" aria-hidden />
              </a>
            </Button>
          ) : !isPast ? (
            isRegistered ? (
              <>
                <span className="text-muted-foreground inline-flex items-center gap-1.5 text-xs">
                  <Ticket className="text-success size-3.5" aria-hidden />
                  Ticket: <span className="font-mono font-medium">{reg.ticketCode}</span>
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={isPending}
                  onClick={() => onCancel(event.id)}
                >
                  Cancel registration
                </Button>
              </>
            ) : (
              <Button
                type="button"
                size="sm"
                disabled={isPending}
                onClick={() => onRegister(event.id)}
              >
                {isPending ? "Registering…" : "Register now"}
              </Button>
            )
          ) : null}

          <Button asChild size="sm" variant="outline">
            <a href={fallbackEventUrl} target="_blank" rel="noopener noreferrer">
              Event details <ExternalLink className="size-3.5" aria-hidden />
            </a>
          </Button>
        </div>
      </div>

      <div className="from-brand/90 to-accent-brand/75 relative order-first aspect-[16/9] bg-gradient-to-br md:order-last md:aspect-auto md:h-full">
        {event.cover_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={event.cover_url}
            alt={event.title}
            loading="lazy"
            className="size-full object-cover"
          />
        ) : (
          <div className="flex size-full flex-col items-center justify-center gap-1 p-4 text-center text-white">
            <CalendarDays className="size-8 opacity-90" aria-hidden />
            <span className="text-xs font-medium tracking-wider uppercase opacity-90">
              {TYPE_LABELS[event.type] ?? "Build-X Event"}
            </span>
          </div>
        )}
      </div>
    </article>
  );
}

export function EventsClient({
  initialEvents,
  nowIso,
  siteUrl,
}: {
  initialEvents: PortalEventItem[];
  nowIso: string;
  siteUrl: string;
}) {
  const [events, setEvents] = useState(initialEvents);
  const [category, setCategory] = useState<string>("all");
  const [pendingId, setPendingId] = useState<string | null>(null);

  const register = useAction(registerEventAction);
  const cancel = useAction(cancelEventRegistrationAction);

  const handleRegister = async (eventId: string) => {
    setPendingId(eventId);
    const res = await register.executeAsync({ eventId });
    setPendingId(null);
    if (!res?.data) {
      toast.error(firstError(res) ?? "Could not register for event.");
      return;
    }
    setEvents((prev) =>
      prev.map((e) =>
        e.id === eventId
          ? {
              ...e,
              registration: {
                id: e.registration?.id ?? eventId,
                status: "registered",
                ticketCode: res.data!.ticketCode,
              },
            }
          : e,
      ),
    );
    toast.success("Registered for event!");
  };

  const handleCancel = async (eventId: string) => {
    setPendingId(eventId);
    const res = await cancel.executeAsync({ eventId });
    setPendingId(null);
    if (!res?.data) {
      toast.error(firstError(res) ?? "Could not cancel registration.");
      return;
    }
    setEvents((prev) =>
      prev.map((e) =>
        e.id === eventId && e.registration
          ? { ...e, registration: { ...e.registration, status: "cancelled" } }
          : e,
      ),
    );
    toast.success("Registration cancelled.");
  };

  const filtered = useMemo(
    () => (category === "all" ? events : events.filter((e) => e.type === category)),
    [events, category],
  );

  const nowMs = new Date(nowIso).getTime();
  const upcoming = filtered.filter((e) => new Date(e.ends_at).getTime() >= nowMs);
  const past = filtered
    .filter((e) => new Date(e.ends_at).getTime() < nowMs)
    .sort((a, b) => new Date(b.starts_at).getTime() - new Date(a.starts_at).getTime());

  return (
    <div className="grid gap-8">
      <div className="flex flex-wrap gap-1.5">
        {Object.entries(TYPE_LABELS).map(([key, label]) => {
          const active = category === key;
          return (
            <button
              key={key}
              type="button"
              aria-pressed={active}
              onClick={() => setCategory(key)}
              className={cn(
                "rounded-full border px-3 py-1 text-xs font-medium transition",
                active
                  ? "border-primary bg-primary text-primary-foreground"
                  : "bg-background text-muted-foreground hover:bg-accent",
              )}
            >
              {label}
            </button>
          );
        })}
      </div>

      <section aria-labelledby="upcoming-events" className="grid gap-4">
        <h2 id="upcoming-events" className="text-lg font-semibold tracking-tight">
          Upcoming Events ({upcoming.length})
        </h2>
        {upcoming.length === 0 ? (
          <EmptyState
            icon={CalendarDays}
            title="No upcoming events right now"
            description="No upcoming events right now. Check back for exciting Build-X activities."
          />
        ) : (
          <div className="grid gap-4">
            {upcoming.map((event) => (
              <EventCard
                key={event.id}
                event={event}
                isPast={false}
                siteUrl={siteUrl}
                pendingId={pendingId}
                onRegister={handleRegister}
                onCancel={handleCancel}
              />
            ))}
          </div>
        )}
      </section>

      {past.length > 0 ? (
        <section aria-labelledby="past-events" className="grid gap-4 border-t pt-6">
          <h2 id="past-events" className="text-lg font-semibold tracking-tight">
            Past Events ({past.length})
          </h2>
          <div className="grid gap-4 opacity-90">
            {past.map((event) => (
              <EventCard
                key={event.id}
                event={event}
                isPast
                siteUrl={siteUrl}
                pendingId={pendingId}
                onRegister={handleRegister}
                onCancel={handleCancel}
              />
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
