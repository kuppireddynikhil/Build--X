"use client";

import {
  AlertCircle,
  Clock,
  FolderGit2,
  Headset,
  LifeBuoy,
  MessageSquare,
  Paperclip,
  Plus,
  ShieldAlert,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { PageHeader } from "@/components/blocks/page-header";
import { EmptyState } from "@/components/blocks/states";
import { RaiseTicketDialog } from "@/components/support/raise-ticket-dialog";
import { TicketConversationDrawer } from "@/components/support/ticket-conversation-drawer";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/misc";
import { DEMO_REFERENCE_TIME } from "@/lib/seed-data";
import { useStudentStore } from "@/lib/student-store";
import {
  SUPPORT_STATUS_META,
  computeTicketCooldown,
  deriveSupportTicketStatus,
  getTicketCategoryLabel,
  getTicketPriorityLabel,
  getTicketTypeLabel,
} from "@/lib/support-validation";
import type { SupportTicket, SupportTicketPriority } from "@/lib/types";
import { cn, formatDateTime } from "@/lib/utils";

type TicketFilter = "all" | "open" | "in_progress" | "resolved";

const PRIORITY_BADGE_CLASSES: Record<SupportTicketPriority, string> = {
  low: "border-border bg-muted/60 text-muted-foreground",
  normal: "border-info/25 bg-info/10 text-info",
  high: "border-warning/35 bg-warning/15 text-warning-foreground dark:text-warning",
  urgent: "border-danger/35 bg-danger/15 text-danger",
};

function TicketHistorySkeleton() {
  return (
    <div className="grid gap-4" aria-busy="true" aria-label="Loading support requests">
      {Array.from({ length: 3 }).map((_, idx) => (
        <Card key={idx}>
          <CardContent className="grid gap-3 pt-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Skeleton className="h-5 w-24 rounded-full" />
                <Skeleton className="h-5 w-28 rounded-full" />
              </div>
              <Skeleton className="h-5 w-24 rounded-full" />
            </div>
            <Skeleton className="h-5 w-2/3" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-14 w-full rounded-lg" />
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

const subscribeHydration = () => () => {};

export function HelpSupportView() {
  const { state } = useStudentStore();
  const hydrated = useSyncExternalStore(
    subscribeHydration,
    () => true,
    () => false,
  );
  const [now, setNow] = useState<Date>(() => DEMO_REFERENCE_TIME);
  const [filter, setFilter] = useState<TicketFilter>("all");
  const [raiseOpen, setRaiseOpen] = useState(false);
  const [activeTicketId, setActiveTicketId] = useState<string | null>(null);

  useEffect(() => {
    const refreshClock = () => setNow(new Date());
    const initTimer = window.setTimeout(refreshClock, 0);
    const interval = window.setInterval(refreshClock, 30_000);
    const onVisibility = () => {
      if (document.visibilityState === "visible") refreshClock();
    };

    window.addEventListener("focus", refreshClock);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.clearTimeout(initTimer);
      window.clearInterval(interval);
      window.removeEventListener("focus", refreshClock);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  const myTickets = useMemo(() => {
    return state.supportTickets
      .filter((t) => t.studentId === state.viewer.id)
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  }, [state.supportTickets, state.viewer.id]);

  const cooldown = useMemo(
    () => computeTicketCooldown(state.supportTickets, state.viewer.id, now),
    [state.supportTickets, state.viewer.id, now],
  );

  // Schedule an exact refresh when the 48-hour cooldown expires
  useEffect(() => {
    if (cooldown.isEligible || cooldown.remainingMs <= 0) return;
    const delay = Math.min(cooldown.remainingMs + 100, 2_147_483_647);
    const timer = window.setTimeout(() => setNow(new Date()), delay);
    return () => window.clearTimeout(timer);
  }, [cooldown.isEligible, cooldown.remainingMs]);

  const filteredTickets = useMemo(() => {
    if (filter === "all") return myTickets;
    return myTickets.filter((ticket) => {
      const derived = deriveSupportTicketStatus(ticket);
      if (filter === "open") {
        return (
          derived === "unchecked" ||
          derived === "unassigned" ||
          derived === "under_verification"
        );
      }
      if (filter === "in_progress") return derived === "in_progress";
      return derived === "resolved" || derived === "closed";
    });
  }, [myTickets, filter]);

  const activeTicket = useMemo<SupportTicket | null>(
    () => myTickets.find((t) => t.id === activeTicketId) ?? null,
    [myTickets, activeTicketId],
  );

  const filterCounts = useMemo(() => {
    let open = 0;
    let inProgress = 0;
    let resolved = 0;
    for (const t of myTickets) {
      const s = deriveSupportTicketStatus(t);
      if (s === "unchecked" || s === "unassigned" || s === "under_verification") open += 1;
      else if (s === "in_progress") inProgress += 1;
      else resolved += 1;
    }
    return { all: myTickets.length, open, in_progress: inProgress, resolved };
  }, [myTickets]);

  return (
    <div className="grid gap-6">
      <PageHeader
        title="Help & Support"
        description="Get assistance with your account, projects, teams and technical issues on Build-X."
        breadcrumbs={[{ label: "Home", href: "/" }, { label: "Help & Support" }]}
        actions={
          <Button asChild variant="outline" size="sm">
            <Link href="/guidance">
              <LifeBuoy className="size-4" aria-hidden /> Project Guidance
            </Link>
          </Button>
        }
      />

      {/* Prominent Support Container */}
      <Card className="overflow-hidden border">
        <CardContent className="grid gap-4 p-6 sm:flex sm:items-center sm:justify-between">
          <div className="flex items-start gap-4">
            <div className="bg-primary/10 text-primary dark:bg-accent-brand/15 dark:text-accent-brand flex size-12 shrink-0 items-center justify-center rounded-xl border">
              <Headset className="size-6" aria-hidden />
            </div>
            <div className="min-w-0 space-y-1.5">
              <h2 className="text-lg font-semibold tracking-tight">Facing an issue?</h2>
              <p className="text-muted-foreground max-w-2xl text-sm leading-relaxed">
                Raise an operational support request for login problems, project upload failures,
                file errors, profile updates, or team membership issues. For architecture reviews or
                faculty mentorship, use{" "}
                <Link href="/guidance" className="text-accent-brand font-medium hover:underline">
                  Guidance &amp; Mentors
                </Link>
                .
              </p>

              {!cooldown.isEligible ? (
                <div
                  role="status"
                  className="border-warning/40 bg-warning/10 mt-2 flex flex-col gap-1 rounded-lg border px-3.5 py-2.5 text-xs"
                >
                  <div className="flex items-center gap-1.5 font-semibold">
                    <Clock className="text-warning size-3.5 shrink-0" aria-hidden />
                    <span>
                      You can raise another ticket in {cooldown.remainingText}. You can continue
                      communicating through your existing support requests.
                    </span>
                  </div>
                  {cooldown.nextEligibleAt ? (
                    <p className="text-muted-foreground">
                      Next eligible ticket creation: {formatDateTime(cooldown.nextEligibleAt)}
                    </p>
                  ) : null}
                </div>
              ) : (
                <p className="text-muted-foreground flex items-center gap-1.5 pt-0.5 text-xs">
                  <AlertCircle className="size-3.5 shrink-0" aria-hidden />
                  <span>
                    Students can raise one new Help &amp; Support ticket every rolling 48 hours.
                  </span>
                </p>
              )}
            </div>
          </div>

          <div className="flex shrink-0 flex-col items-stretch gap-2 sm:items-end">
            <Button
              type="button"
              disabled={!cooldown.isEligible}
              onClick={() => setRaiseOpen(true)}
              className="bg-accent-brand hover:bg-accent-brand/90 text-white"
            >
              <Plus className="size-4" aria-hidden /> Raise a Ticket
            </Button>
            {!cooldown.isEligible ? (
              <span className="text-muted-foreground text-center text-[11px] sm:text-right">
                48-hour cooldown active
              </span>
            ) : null}
          </div>
        </CardContent>
      </Card>

      {/* My Support Requests */}
      <section aria-labelledby="my-support-requests-heading" className="grid gap-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-1">
            <h2 id="my-support-requests-heading" className="text-lg font-semibold tracking-tight">
              My Support Requests
            </h2>
            <p className="text-muted-foreground text-sm">
              Track your support tickets and communicate with the Build-X support team.
            </p>
          </div>

          {myTickets.length > 0 ? (
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter support requests">
              {(
                [
                  { id: "all", label: `All Requests (${filterCounts.all})` },
                  { id: "open", label: `Open (${filterCounts.open})` },
                  { id: "in_progress", label: `In Progress (${filterCounts.in_progress})` },
                  { id: "resolved", label: `Resolved (${filterCounts.resolved})` },
                ] as const
              ).map((tab) => {
                const active = filter === tab.id;
                return (
                  <Button
                    key={tab.id}
                    type="button"
                    size="sm"
                    variant={active ? "default" : "outline"}
                    onClick={() => setFilter(tab.id)}
                    className="h-8 text-xs"
                  >
                    {tab.label}
                  </Button>
                );
              })}
            </div>
          ) : null}
        </div>

        {!hydrated || state.authLoading ? (
          <TicketHistorySkeleton />
        ) : myTickets.length === 0 ? (
          <EmptyState
            icon={Headset}
            title="No support requests yet."
            description="If you experience an issue while using Build-X, raise a ticket and our support team will assist you."
            action={
              <Button
                type="button"
                disabled={!cooldown.isEligible}
                onClick={() => setRaiseOpen(true)}
                className="bg-accent-brand hover:bg-accent-brand/90 text-white"
              >
                <Plus className="size-4" aria-hidden /> Raise a Ticket
              </Button>
            }
          />
        ) : filteredTickets.length === 0 ? (
          <EmptyState
            icon={ShieldAlert}
            title="No matching support requests"
            description="No tickets match the selected status filter."
            action={
              <Button type="button" variant="outline" size="sm" onClick={() => setFilter("all")}>
                Show All Requests
              </Button>
            }
          />
        ) : (
          <div className="grid gap-4">
            {filteredTickets.map((ticket) => {
              const derivedStatus = deriveSupportTicketStatus(ticket);
              const statusMeta = SUPPORT_STATUS_META[derivedStatus];
              const visibleSupportReplies = ticket.messages
                .filter((m) => !m.isInternal && m.authorRole !== "student")
                .sort(
                  (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
                );
              const latestAdminReply = visibleSupportReplies[0] ?? null;

              return (
                <Card
                  key={ticket.id}
                  className="hover:border-accent-brand/40 transition-colors"
                >
                  <CardContent className="grid gap-4 p-5">
                    {/* Header row: metadata + prominent top-right status */}
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge variant="outline" className="font-mono text-xs">
                            {ticket.referenceNumber}
                          </Badge>
                          <Badge variant="secondary" className="text-xs">
                            {getTicketTypeLabel(ticket.type)}
                          </Badge>
                          <Badge variant="outline" className="text-xs">
                            {getTicketCategoryLabel(ticket.category)}
                          </Badge>
                          <Badge className={cn("border text-xs", PRIORITY_BADGE_CLASSES[ticket.priority])}>
                            {getTicketPriorityLabel(ticket.priority)}
                          </Badge>
                          {ticket.unreadAdminReplyCount > 0 ? (
                            <Badge className="bg-accent-brand border-transparent text-xs text-white">
                              {ticket.unreadAdminReplyCount} new{" "}
                              {ticket.unreadAdminReplyCount === 1 ? "reply" : "replies"}
                            </Badge>
                          ) : null}
                        </div>

                        <h3 className="text-base font-semibold leading-snug">{ticket.subject}</h3>
                      </div>

                      <div className="flex shrink-0 items-center gap-2 self-start">
                        <Badge className={cn("gap-1.5 border px-2.5 py-1", statusMeta.badgeClassName)}>
                          <span
                            className={cn("size-1.5 rounded-full", statusMeta.dotClassName)}
                            aria-hidden
                          />
                          {statusMeta.label}
                        </Badge>
                      </div>
                    </div>

                    {/* Description & metadata line */}
                    <div className="space-y-2">
                      <p className="text-muted-foreground line-clamp-2 text-sm leading-relaxed">
                        {ticket.description}
                      </p>

                      <div className="text-muted-foreground flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                        <span>Submitted: {formatDateTime(ticket.createdAt)}</span>
                        <span>Last updated: {formatDateTime(ticket.updatedAt)}</span>
                        {ticket.projectTitle ? (
                          <span className="text-foreground inline-flex items-center gap-1 font-medium">
                            <FolderGit2 className="size-3.5" aria-hidden />
                            {ticket.projectTitle}
                          </span>
                        ) : null}
                        {ticket.attachments.length > 0 ? (
                          <span className="inline-flex items-center gap-1">
                            <Paperclip className="size-3.5" aria-hidden />
                            {ticket.attachments.length}{" "}
                            {ticket.attachments.length === 1 ? "screenshot" : "screenshots"}
                          </span>
                        ) : null}
                      </div>
                    </div>

                    {/* Latest visible admin response */}
                    <div className="bg-muted/40 flex flex-col gap-3 rounded-xl border p-3.5 sm:flex-row sm:items-center sm:justify-between">
                      {latestAdminReply ? (
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="text-foreground font-semibold">
                              {latestAdminReply.authorName || "Support Team"}
                            </span>
                            <span className="text-muted-foreground">
                              · {formatDateTime(latestAdminReply.createdAt)}
                            </span>
                          </div>
                          <p className="text-foreground/90 line-clamp-2 text-sm">
                            {latestAdminReply.body}
                          </p>
                        </div>
                      ) : (
                        <p className="text-muted-foreground text-xs italic">
                          Your request has been submitted and is awaiting a response from the
                          Build-X support team.
                        </p>
                      )}

                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setActiveTicketId(ticket.id)}
                        className="text-accent-brand border-accent-brand/30 hover:bg-accent-brand/10 shrink-0 self-start sm:self-center"
                      >
                        <MessageSquare className="size-3.5" aria-hidden />
                        {latestAdminReply ? "Contact" : "View Conversation"}
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </section>

      <RaiseTicketDialog
        open={raiseOpen}
        onOpenChange={setRaiseOpen}
        cooldownBlocked={!cooldown.isEligible}
        cooldownMessage={
          !cooldown.isEligible
            ? `You can raise another ticket in ${cooldown.remainingText}. You can continue communicating through your existing support requests.`
            : undefined
        }
        onCreated={(created) => {
          setNow(new Date());
          setFilter("all");
          setActiveTicketId(created.ticketId);
        }}
      />

      <TicketConversationDrawer
        key={activeTicket?.id ?? "closed"}
        ticket={activeTicket}
        open={Boolean(activeTicket)}
        onOpenChange={(next) => {
          if (!next) setActiveTicketId(null);
        }}
      />
    </div>
  );
}
