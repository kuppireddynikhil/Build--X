"use client";

import { PageHeader } from "@/components/blocks/page-header";
import { EmptyState } from "@/components/blocks/states";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { toast } from "@/components/ui/sonner";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { pruneExpiredNotifications } from "@/lib/notifications";
import { useStudentStore } from "@/lib/student-store";
import { cn, formatDateTime, timeAgo } from "@/lib/utils";
import { Bell, CheckCheck, SlidersHorizontal } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

export default function NotificationsPage() {
  const { state, actions } = useStudentStore();
  const [filter, setFilter] = useState<"all" | "unread">("all");

  const recentNotifications = pruneExpiredNotifications(state.notifications);
  const unreadCount = recentNotifications.filter((n) => !n.readAt).length;
  const visible =
    filter === "unread" ? recentNotifications.filter((n) => !n.readAt) : recentNotifications;

  return (
    <div className="grid max-w-4xl gap-6">
      <PageHeader
        title="Notifications"
        description="Real-time alerts for project status, team invites, followed peers, and organization events. Notifications remain visible for 10 days."
        breadcrumbs={[{ label: "Home", href: "/" }, { label: "Notifications" }]}
        actions={
          <div className="flex flex-wrap gap-2">
            {unreadCount > 0 ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  actions.markAllNotificationsRead();
                  toast.success("All notifications marked as read.");
                }}
              >
                <CheckCheck className="size-4" aria-hidden /> Mark all read
              </Button>
            ) : null}
            <Button asChild size="sm" variant="outline">
              <Link href="/notifications/preferences">
                <SlidersHorizontal className="size-4" aria-hidden /> Preferences
              </Link>
            </Button>
          </div>
        }
      />

      <Tabs value={filter} onValueChange={(v) => setFilter(v as "all" | "unread")}>
        <TabsList>
          <TabsTrigger value="all">All ({state.notifications.length})</TabsTrigger>
          <TabsTrigger value="unread">Unread ({unreadCount})</TabsTrigger>
        </TabsList>
      </Tabs>

      {visible.length === 0 ? (
        <EmptyState
          icon={Bell}
          title={filter === "unread" ? "No unread notifications" : "No notifications yet"}
          description="You are completely caught up."
        />
      ) : (
        <Card>
          <CardContent className="divide-y p-0">
            {visible.map((n) => (
              <div
                key={n.id}
                className={cn(
                  "flex flex-col justify-between gap-2 p-4 sm:flex-row sm:items-center",
                  !n.readAt && "bg-accent/35",
                )}
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2">
                    {!n.readAt ? (
                      <span className="bg-accent-brand size-2 shrink-0 rounded-full" />
                    ) : null}
                    <p className={cn("text-sm", !n.readAt && "font-semibold")}>{n.title}</p>
                  </div>
                  {n.body ? <p className="text-muted-foreground text-xs">{n.body}</p> : null}
                  <p className="text-muted-foreground text-[11px]">
                    {formatDateTime(n.createdAt)} · {timeAgo(n.createdAt)}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  {n.href ? (
                    <Button asChild size="sm" variant="outline">
                      <Link href={n.href} onClick={() => actions.markNotificationRead(n.id)}>
                        Open
                      </Link>
                    </Button>
                  ) : null}
                  {!n.readAt ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => actions.markNotificationRead(n.id)}
                    >
                      Mark read
                    </Button>
                  ) : null}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
