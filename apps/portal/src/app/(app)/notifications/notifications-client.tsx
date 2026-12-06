"use client";

import { createClient } from "@buildx/db/client";
import { EmptyState } from "@buildx/ui/blocks/states";
import { Badge } from "@buildx/ui/components/badge";
import { Button } from "@buildx/ui/components/button";
import { cn } from "@buildx/ui/lib/utils";
import { timeAgo } from "@buildx/utils";
import { BellOff, Check, CheckCheck } from "lucide-react";
import { useAction } from "next-safe-action/hooks";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { markAllReadAction, markNotificationReadAction } from "./actions";

export type NotificationRow = {
  id: string;
  type: string;
  title: string;
  body: string | null;
  href: string | null;
  read_at: string | null;
  created_at: string;
};

type CategoryKey = "all" | "unread" | "projects" | "teams" | "certificates" | "network" | "other";

const CATEGORIES: { key: CategoryKey; label: string }[] = [
  { key: "all", label: "All" },
  { key: "unread", label: "Unread" },
  { key: "projects", label: "Projects" },
  { key: "teams", label: "Teams" },
  { key: "certificates", label: "Certificates" },
  { key: "network", label: "Networking" },
  { key: "other", label: "Guidance & Events" },
];

function categoryOf(type: string): Exclude<CategoryKey, "all" | "unread"> {
  if (type.startsWith("project.")) return "projects";
  if (type.startsWith("team.")) return "teams";
  if (type.startsWith("certificate.")) return "certificates";
  if (type.startsWith("network.")) return "network";
  return "other";
}

function typeLabel(type: string) {
  if (type.startsWith("project.")) return "Project";
  if (type.startsWith("team.")) return "Team";
  if (type.startsWith("certificate.")) return "Certificate";
  if (type.startsWith("network.")) return "Network";
  if (type.startsWith("guidance.")) return "Guidance";
  if (type.startsWith("event.")) return "Event";
  return "Update";
}

export function NotificationsClient({
  userId,
  initialItems,
}: {
  userId: string;
  initialItems: NotificationRow[];
}) {
  const [items, setItems] = useState<NotificationRow[]>(initialItems);
  const [category, setCategory] = useState<CategoryKey>("all");
  const supabase = useMemo(() => createClient(), []);

  useEffect(() => {
    const channel = supabase
      .channel(`notifications-page:${userId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "notifications",
          filter: `user_id=eq.${userId}`,
        },
        (payload) => {
          const row = payload.new as NotificationRow;
          setItems((prev) => (prev.some((p) => p.id === row.id) ? prev : [row, ...prev]));
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [supabase, userId]);

  const markRead = useAction(markNotificationReadAction);
  const markAll = useAction(markAllReadAction);

  const unreadCount = items.filter((n) => !n.read_at).length;

  const filtered = useMemo(() => {
    return items.filter((n) => {
      if (category === "all") return true;
      if (category === "unread") return !n.read_at;
      return categoryOf(n.type) === category;
    });
  }, [items, category]);

  const handleMarkRead = (id: string) => {
    const now = new Date().toISOString();
    setItems((prev) => prev.map((n) => (n.id === id ? { ...n, read_at: n.read_at ?? now } : n)));
    markRead.execute({ id });
  };

  const handleMarkAll = () => {
    const now = new Date().toISOString();
    setItems((prev) => prev.map((n) => ({ ...n, read_at: n.read_at ?? now })));
    markAll.execute();
  };

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Notification categories">
          {CATEGORIES.map((c) => {
            const active = category === c.key;
            return (
              <button
                key={c.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setCategory(c.key)}
                className={cn(
                  "rounded-full border px-3 py-1 text-xs font-medium transition",
                  active
                    ? "border-primary bg-primary text-primary-foreground"
                    : "bg-background text-muted-foreground hover:bg-accent",
                )}
              >
                {c.label}
                {c.key === "unread" && unreadCount > 0 ? ` (${unreadCount})` : ""}
              </button>
            );
          })}
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={unreadCount === 0 || markAll.isPending}
          onClick={handleMarkAll}
        >
          <CheckCheck className="size-4" aria-hidden />
          {markAll.isPending ? "Marking…" : "Mark all as read"}
        </Button>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={BellOff}
          title={category === "unread" ? "No unread notifications" : "You're all caught up"}
          description="Project updates, team invites, certificates, networking activity, and guidance replies appear here."
        />
      ) : (
        <ul className="bg-card shadow-card divide-y rounded-xl border">
          {filtered.map((n) => (
            <li
              key={n.id}
              className={cn(
                "flex items-start justify-between gap-3 p-4 transition-colors",
                !n.read_at && "bg-primary/5",
              )}
            >
              <div className="flex min-w-0 flex-1 items-start gap-3">
                <span
                  aria-hidden
                  className={cn(
                    "mt-2 size-2 shrink-0 rounded-full",
                    n.read_at ? "bg-transparent" : "bg-primary",
                  )}
                />
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="outline" className="px-1.5 py-0 text-[10px]">
                      {typeLabel(n.type)}
                    </Badge>
                    <span className="text-muted-foreground text-xs">{timeAgo(n.created_at)}</span>
                  </div>
                  {n.href ? (
                    <Link
                      href={n.href}
                      onClick={() => {
                        if (!n.read_at) handleMarkRead(n.id);
                      }}
                      className={cn(
                        "block text-sm hover:underline",
                        n.read_at ? "text-foreground" : "font-semibold",
                      )}
                    >
                      {n.title}
                    </Link>
                  ) : (
                    <p className={cn("text-sm", !n.read_at && "font-semibold")}>{n.title}</p>
                  )}
                  {n.body ? (
                    <p className="text-muted-foreground text-sm whitespace-pre-line">{n.body}</p>
                  ) : null}
                </div>
              </div>

              {!n.read_at ? (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => handleMarkRead(n.id)}
                  aria-label="Mark as read"
                  className="shrink-0"
                >
                  <Check className="size-3.5" aria-hidden />
                  <span className="hidden sm:inline">Mark read</span>
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
