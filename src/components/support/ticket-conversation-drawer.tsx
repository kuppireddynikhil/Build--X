"use client";

import { Headset, Lock, Paperclip, Send, ShieldCheck } from "lucide-react";
import Image from "next/image";
import { useEffect, useMemo, useRef, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/input";
import { toast } from "@/components/ui/sonner";
import { useStudentStore } from "@/lib/student-store";
import {
  REPLY_MAX_LENGTH,
  SUPPORT_STATUS_META,
  deriveSupportTicketStatus,
  getTicketCategoryLabel,
  getTicketTypeLabel,
  validateReplyMessage,
} from "@/lib/support-validation";
import type { SupportTicket, SupportTicketAttachment } from "@/lib/types";
import { cn, formatDateTime } from "@/lib/utils";

export function TicketConversationDrawer({
  ticket,
  open,
  onOpenChange,
}: {
  ticket: SupportTicket | null;
  open: boolean;
  onOpenChange: (next: boolean) => void;
}) {
  const { actions } = useStudentStore();
  const [replyText, setReplyText] = useState("");
  const [replyError, setReplyError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [previewAttachment, setPreviewAttachment] = useState<SupportTicketAttachment | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  const visibleMessages = useMemo(() => {
    if (!ticket) return [];
    return [...ticket.messages]
      .filter((m) => !m.isInternal)
      .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
  }, [ticket]);

  const descriptionAlreadyInFirstMessage = useMemo(() => {
    if (!ticket || visibleMessages.length === 0) return false;
    return visibleMessages[0].body.trim() === ticket.description.trim();
  }, [ticket, visibleMessages]);

  useEffect(() => {
    if (open && ticket) {
      actions.markSupportTicketRead(ticket.id);
    }
  }, [open, ticket, actions]);

  useEffect(() => {
    if (open) {
      bottomRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [open, visibleMessages.length]);

  if (!ticket) {
    return (
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent side="right" className="w-full max-w-full sm:max-w-[460px]">
          <SheetHeader>
            <SheetTitle>Support Conversation</SheetTitle>
            <SheetDescription>Select a support ticket to view messages.</SheetDescription>
          </SheetHeader>
        </SheetContent>
      </Sheet>
    );
  }

  const derivedStatus = deriveSupportTicketStatus(ticket);
  const statusMeta = SUPPORT_STATUS_META[derivedStatus];
  const isClosed = derivedStatus === "closed";

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (sending || isClosed) return;

    const validationErr = validateReplyMessage(replyText);
    if (validationErr) {
      setReplyError(validationErr);
      return;
    }

    setSending(true);
    setReplyError(null);
    try {
      const res = await actions.sendSupportReply(ticket.id, replyText);
      if (!res.ok) {
        setReplyError(res.error);
        toast.error(res.error);
        return;
      }
      setReplyText("");
      toast.success("Reply sent to Build-X Support Team.");
    } finally {
      setSending(false);
    }
  };

  return (
    <>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent
          side="right"
          className="flex h-full w-full max-w-full flex-col gap-0 overflow-hidden p-0 sm:max-w-[460px]"
        >
          {/* Drawer Header */}
          <SheetHeader className="bg-muted/30 shrink-0 border-b px-5 py-4 pr-12 text-left">
            <div className="flex flex-wrap items-center gap-2">
              <span className="bg-accent-brand/10 text-accent-brand inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold">
                <Headset className="size-3.5" aria-hidden />
                Support Team
              </span>
              <Badge variant="outline" className="font-mono text-xs">
                {ticket.referenceNumber}
              </Badge>
              <Badge className={cn("gap-1.5 border", statusMeta.badgeClassName)}>
                <span className={cn("size-1.5 rounded-full", statusMeta.dotClassName)} aria-hidden />
                {statusMeta.label}
              </Badge>
            </div>
            <SheetTitle className="mt-2 line-clamp-2 text-base leading-snug">
              {ticket.subject}
            </SheetTitle>
            <SheetDescription className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
              <span>{getTicketTypeLabel(ticket.type)}</span>
              <span aria-hidden>·</span>
              <span>{getTicketCategoryLabel(ticket.category)}</span>
              {ticket.projectTitle ? (
                <>
                  <span aria-hidden>·</span>
                  <span className="truncate font-medium">{ticket.projectTitle}</span>
                </>
              ) : null}
            </SheetDescription>
          </SheetHeader>

          {/* Conversation History */}
          <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
            {!descriptionAlreadyInFirstMessage ? (
              <div className="bg-muted/40 rounded-xl border p-3.5 text-sm">
                <div className="text-muted-foreground mb-1 flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold">Initial Issue Description</span>
                  <span>{formatDateTime(ticket.createdAt)}</span>
                </div>
                <p className="text-foreground/90 whitespace-pre-wrap break-words leading-relaxed">
                  {ticket.description}
                </p>
              </div>
            ) : null}

            {ticket.attachments.length > 0 ? (
              <div className="bg-muted/30 grid gap-2 rounded-xl border p-3">
                <p className="text-muted-foreground flex items-center gap-1.5 text-xs font-medium">
                  <Paperclip className="size-3.5" aria-hidden />
                  Error Screenshots ({ticket.attachments.length})
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {ticket.attachments.map((att) => (
                    <button
                      key={att.id}
                      type="button"
                      onClick={() => setPreviewAttachment(att)}
                      className="bg-card hover:border-accent-brand group overflow-hidden rounded-lg border text-left transition"
                    >
                      <Image
                        src={att.previewUrl}
                        alt={att.fileName}
                        width={200}
                        height={96}
                        unoptimized
                        className="h-24 w-full object-cover transition-transform group-hover:scale-[1.02]"
                      />
                      <p className="truncate px-2 py-1 text-[11px] font-medium">{att.fileName}</p>
                    </button>
                  ))}
                </div>
              </div>
            ) : null}

            {visibleMessages.length === 0 ? (
              <p className="text-muted-foreground py-6 text-center text-xs">
                Your request has been submitted and is awaiting a response from the Build-X support
                team.
              </p>
            ) : (
              <div className="space-y-3">
                {visibleMessages.map((msg) => {
                  const isStudent = msg.authorRole === "student";
                  return (
                    <div
                      key={msg.id}
                      className={cn("flex flex-col gap-1", isStudent ? "items-end" : "items-start")}
                    >
                      <div className="text-muted-foreground flex items-center gap-1.5 px-1 text-[11px]">
                        {!isStudent ? (
                          <span className="text-foreground inline-flex items-center gap-1 font-semibold">
                            <ShieldCheck className="text-accent-brand size-3" aria-hidden />
                            {msg.authorName || "Support Team"}
                          </span>
                        ) : (
                          <span className="font-medium">You</span>
                        )}
                        <span aria-hidden>·</span>
                        <span>{formatDateTime(msg.createdAt)}</span>
                      </div>

                      <div
                        className={cn(
                          "max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-wrap break-words shadow-xs",
                          isStudent
                            ? "bg-accent-brand rounded-br-sm text-white"
                            : "bg-muted text-foreground rounded-bl-sm border",
                        )}
                      >
                        {msg.body}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
            <div ref={bottomRef} />
          </div>

          {/* Reply Composer */}
          <div className="bg-background shrink-0 border-t px-5 py-3.5">
            {isClosed ? (
              <div className="bg-muted/50 text-muted-foreground flex items-center gap-2 rounded-lg border px-3.5 py-2.5 text-xs">
                <Lock className="size-3.5 shrink-0" aria-hidden />
                <span>
                  This support ticket is closed. Raise a new ticket if you need further assistance.
                </span>
              </div>
            ) : (
              <form onSubmit={handleSend} className="grid gap-2">
                <Textarea
                  rows={3}
                  maxLength={REPLY_MAX_LENGTH}
                  value={replyText}
                  onChange={(e) => {
                    setReplyText(e.target.value);
                    if (replyError) setReplyError(null);
                  }}
                  placeholder="Type your message..."
                  aria-label="Reply to support team"
                  className="resize-none text-sm"
                  onKeyDown={(e) => {
                    if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                      e.preventDefault();
                      void handleSend(e);
                    }
                  }}
                />
                {replyError ? (
                  <p role="alert" className="text-danger text-xs font-medium">
                    {replyError}
                  </p>
                ) : null}
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground text-[11px]">
                    Replies do not count toward the 48h cooldown · Ctrl/Cmd+Enter to send
                  </span>
                  <Button
                    type="submit"
                    size="sm"
                    disabled={sending || !replyText.trim()}
                    className="bg-accent-brand hover:bg-accent-brand/90 shrink-0 text-white"
                  >
                    <Send className="size-3.5" aria-hidden />
                    {sending ? "Sending..." : "Send"}
                  </Button>
                </div>
              </form>
            )}
          </div>
        </SheetContent>
      </Sheet>

      <Dialog
        open={Boolean(previewAttachment)}
        onOpenChange={(next) => {
          if (!next) setPreviewAttachment(null);
        }}
      >
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="truncate pr-8 text-sm">
              {previewAttachment?.fileName ?? "Screenshot Preview"}
            </DialogTitle>
          </DialogHeader>
          {previewAttachment ? (
            <Image
              src={previewAttachment.previewUrl}
              alt={previewAttachment.fileName}
              width={800}
              height={600}
              unoptimized
              className="max-h-[70svh] w-full rounded-lg border object-contain"
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}
