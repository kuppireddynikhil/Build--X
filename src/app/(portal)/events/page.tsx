"use client";

import { PageHeader } from "@/components/blocks/page-header";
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
import { toast } from "@/components/ui/sonner";
import { useStudentStore } from "@/lib/student-store";
import { formatDateTime } from "@/lib/utils";
import { CalendarDays, MapPin, Ticket, Users, Video } from "lucide-react";
import { useEffect, useState } from "react";

export default function EventsPage() {
  const { state, actions } = useStudentStore();
  const [nowMs, setNowMs] = useState<number | null>(null);

  useEffect(() => {
    const t = window.setTimeout(() => setNowMs(Date.now()), 0);
    return () => window.clearTimeout(t);
  }, []);

  return (
    <div className="grid gap-6">
      <PageHeader
        title="Campus Events & Demo Days"
        description="RSVP for Build-X workshops, hackathons, and verified project showcases."
        breadcrumbs={[{ label: "Home", href: "/" }, { label: "Events" }]}
      />

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {state.events.map((ev) => {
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
      </div>
    </div>
  );
}
