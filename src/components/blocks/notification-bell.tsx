"use client";

import { Bell } from "lucide-react";
import Link from "next/link";
import * as React from "react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/overlay";
import { pruneExpiredNotifications } from "@/lib/notifications";
import { cn, formatDateTime } from "@/lib/utils";

export type BellNotification = {
  id: string;
  title: string;
  body?: string | null;
  href?: string | null;
  readAt?: string | null;
  createdAt: string;
};

/** Presentational bell. Data + realtime come from `@buildx/notifications/client`. */
export function NotificationBell({
  items,
  unreadCount: _unreadCount,
  onMarkAllRead,
  onItemClick,
  viewAllHref = "/notifications",
}: {
  items: BellNotification[];
  unreadCount: number;
  onMarkAllRead?: () => void;
  onItemClick?: (id: string) => void;
  viewAllHref?: string;
}) {
  const [open, setOpen] = React.useState(false);
  const openedByHoverRef = React.useRef(false);
  const closeTimerRef = React.useRef<number | null>(null);

  const visibleItems = pruneExpiredNotifications(items);
  const activeUnreadCount = visibleItems.filter((n) => !n.readAt).length;

  const cancelScheduledClose = () => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  };

  const scheduleHoverClose = () => {
    cancelScheduledClose();
    if (!openedByHoverRef.current) return;
    closeTimerRef.current = window.setTimeout(() => {
      if (openedByHoverRef.current) {
        openedByHoverRef.current = false;
        setOpen(false);
      }
    }, 180);
  };

  return (
    <Popover
      open={open}
      onOpenChange={(nextOpen) => {
        cancelScheduledClose();
        if (!nextOpen) {
          openedByHoverRef.current = false;
        }
        setOpen(nextOpen);
      }}
    >
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="relative size-10 rounded-full"
          aria-label={`Notifications (${activeUnreadCount} unread)`}
          onMouseEnter={() => {
            cancelScheduledClose();
            if (!open) {
              openedByHoverRef.current = true;
              setOpen(true);
            }
          }}
          onMouseLeave={scheduleHoverClose}
          onClick={(e) => {
            e.preventDefault();
            cancelScheduledClose();
            if (open && openedByHoverRef.current) {
              openedByHoverRef.current = false;
              setOpen(true);
              return;
            }
            openedByHoverRef.current = false;
            setOpen((prev) => !prev);
          }}
        >
          <Bell className="size-5" aria-hidden />
          {activeUnreadCount > 0 ? (
            <span className="bg-danger text-danger-foreground ring-background pointer-events-none absolute top-0.5 right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] leading-none font-bold ring-2">
              {activeUnreadCount > 9 ? "9+" : activeUnreadCount}
            </span>
          ) : null}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="w-[23.5rem] max-w-[calc(100vw-1.5rem)] p-0"
        onMouseEnter={cancelScheduledClose}
        onMouseLeave={scheduleHoverClose}
      >
        <div className="flex items-center justify-between border-b px-4 py-2.5">
          <p className="text-sm font-semibold">Notifications</p>
          {onMarkAllRead && activeUnreadCount > 0 ? (
            <button
              type="button"
              onClick={onMarkAllRead}
              className="text-primary text-xs hover:underline"
            >
              Mark all read
            </button>
          ) : null}
        </div>
        <ul className="max-h-96 overflow-y-auto" aria-live="polite">
          {visibleItems.length === 0 ? (
            <li className="text-muted-foreground px-4 py-8 text-center text-sm">
              You&apos;re all caught up.
            </li>
          ) : (
            visibleItems.map((n) => {
              const content = (
                <>
                  <p className={cn("text-sm", !n.readAt && "font-medium")}>{n.title}</p>
                  {n.body ? (
                    <p className="text-muted-foreground line-clamp-2 text-xs">{n.body}</p>
                  ) : null}
                  <p className="text-muted-foreground mt-1 text-[11px]">
                    {formatDateTime(n.createdAt)}
                  </p>
                </>
              );
              return (
                <li
                  key={n.id}
                  className={cn("border-b last:border-0", !n.readAt && "bg-accent/40")}
                >
                  {n.href ? (
                    <Link
                      href={n.href}
                      onClick={() => onItemClick?.(n.id)}
                      className="hover:bg-accent block px-4 py-3"
                    >
                      {content}
                    </Link>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onItemClick?.(n.id)}
                      className="hover:bg-accent block w-full px-4 py-3 text-left"
                    >
                      {content}
                    </button>
                  )}
                </li>
              );
            })
          )}
        </ul>
        <div className="border-t px-4 py-2 text-center">
          <Link href={viewAllHref} className="text-primary text-xs hover:underline">
            View all
          </Link>
        </div>
      </PopoverContent>
    </Popover>
  );
}

