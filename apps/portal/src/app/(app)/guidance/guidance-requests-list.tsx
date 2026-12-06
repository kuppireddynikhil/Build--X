"use client";

import type { GuidanceTicketItem } from "@buildx/db/queries/portal";
import { EmptyState } from "@buildx/ui/blocks/states";
import { StatusBadge } from "@buildx/ui/blocks/status-badge";
import { Badge } from "@buildx/ui/components/badge";
import { Button } from "@buildx/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@buildx/ui/components/card";
import { Textarea } from "@buildx/ui/components/input";
import { toast } from "@buildx/ui/components/sonner";
import { cn } from "@buildx/ui/lib/utils";
import { formatDate, timeAgo } from "@buildx/utils";
import { ChevronDown, ChevronUp, ExternalLink, LifeBuoy, MessageSquare } from "lucide-react";
import { useAction } from "next-safe-action/hooks";
import Link from "next/link";
import { useState } from "react";
import { firstError } from "@/lib/action-errors";
import { replyGuidanceRequestAction } from "./actions";

function GuidanceTicketCard({ ticket }: { ticket: GuidanceTicketItem }) {
  const [open, setOpen] = useState(false);
  const [reply, setReply] = useState("");

  const replyAction = useAction(replyGuidanceRequestAction, {
    onSuccess: () => {
      setReply("");
      toast.success("Reply sent.");
    },
    onError: ({ error }) => toast.error(firstError(error) ?? "Could not send reply."),
  });

  const lastMessage = ticket.messages[ticket.messages.length - 1];
  const lastResponseAt = lastMessage?.createdAt ?? ticket.updated_at;

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-muted-foreground font-mono text-xs">#{ticket.number}</span>
              <StatusBadge status={ticket.status} />
              {ticket.department ? (
                <Badge variant="secondary">{ticket.department.code}</Badge>
              ) : null}
              {ticket.project ? (
                <Link
                  href={`/projects/${ticket.project.id}`}
                  className="text-primary text-xs font-medium hover:underline"
                >
                  Project: {ticket.project.title}
                </Link>
              ) : null}
            </div>
            <CardTitle className="text-base">{ticket.subject}</CardTitle>
            <CardDescription className="text-xs">
              Submitted {formatDate(ticket.created_at)} · Last activity {timeAgo(lastResponseAt)}
            </CardDescription>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-expanded={open}
            onClick={() => setOpen((o) => !o)}
          >
            {open ? (
              <>
                Hide details <ChevronUp className="size-3.5" aria-hidden />
              </>
            ) : (
              <>
                View details ({ticket.messages.length}){" "}
                <ChevronDown className="size-3.5" aria-hidden />
              </>
            )}
          </Button>
        </div>
      </CardHeader>

      {open ? (
        <CardContent className="grid gap-4 border-t pt-4">
          {ticket.abstract ? (
            <div className="bg-muted/40 rounded-lg border p-3 text-sm">
              <p className="text-muted-foreground mb-1 text-xs font-medium uppercase">Abstract</p>
              <p className="whitespace-pre-line">{ticket.abstract}</p>
            </div>
          ) : null}

          <div className="text-muted-foreground flex flex-wrap gap-x-4 gap-y-1 text-xs">
            <span>Contact: {ticket.requester_email}</span>
            {ticket.contact_phone ? <span>Phone: {ticket.contact_phone}</span> : null}
            {ticket.repo_url ? (
              <a
                href={ticket.repo_url}
                target="_blank"
                rel="noopener noreferrer"
                className="text-primary inline-flex items-center gap-1 hover:underline"
              >
                GitHub repository <ExternalLink className="size-3" aria-hidden />
              </a>
            ) : null}
          </div>

          <div className="grid gap-3">
            <p className="flex items-center gap-1.5 text-xs font-medium uppercase">
              <MessageSquare className="size-3.5" aria-hidden />
              Conversation
            </p>
            <ul className="grid gap-2.5">
              {ticket.messages.map((m) => (
                <li
                  key={m.id}
                  className={cn(
                    "rounded-lg border p-3 text-sm",
                    m.isMine ? "bg-background" : "border-primary/25 bg-primary/5",
                  )}
                >
                  <div className="mb-1 flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold">{m.authorName}</span>
                    <span className="text-muted-foreground">{timeAgo(m.createdAt)}</span>
                  </div>
                  <p className="whitespace-pre-line">{m.body}</p>
                </li>
              ))}
            </ul>
          </div>

          {ticket.status !== "closed" ? (
            <form
              className="grid gap-2 border-t pt-3"
              onSubmit={(e) => {
                e.preventDefault();
                if (!reply.trim()) return;
                replyAction.execute({ ticketId: ticket.id, body: reply });
              }}
            >
              <Textarea
                rows={2}
                maxLength={4000}
                value={reply}
                onChange={(e) => setReply(e.target.value)}
                placeholder="Add a follow-up note for your mentor…"
                aria-label="Follow-up message"
              />
              <div className="flex justify-end">
                <Button type="submit" size="sm" disabled={replyAction.isPending || !reply.trim()}>
                  {replyAction.isPending ? "Sending…" : "Send reply"}
                </Button>
              </div>
            </form>
          ) : null}
        </CardContent>
      ) : null}
    </Card>
  );
}

export function GuidanceRequestsList({
  tickets,
  onCreateNew,
}: {
  tickets: GuidanceTicketItem[];
  onCreateNew?: () => void;
}) {
  if (tickets.length === 0) {
    return (
      <EmptyState
        icon={LifeBuoy}
        title="No guidance requests yet"
        description="Need help unblocking an unfinished or challenging project? Create a guidance request to connect with mentors."
        action={
          onCreateNew ? (
            <Button size="sm" onClick={onCreateNew}>
              Create Guidance Request
            </Button>
          ) : undefined
        }
      />
    );
  }

  return (
    <div className="grid gap-4">
      {tickets.map((t) => (
        <GuidanceTicketCard key={t.id} ticket={t} />
      ))}
    </div>
  );
}
