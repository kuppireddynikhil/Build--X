import { formatDate } from "./utils";

export const NOTIFICATION_RETENTION_DAYS = 10;
export const NOTIFICATION_RETENTION_MS = NOTIFICATION_RETENTION_DAYS * 24 * 60 * 60 * 1000;

export function getNotificationCutoffIso(now: Date = new Date()): string {
  return new Date(now.getTime() - NOTIFICATION_RETENTION_MS).toISOString();
}

export function isNotificationWithinRetention(
  createdAt: string | Date,
  now: Date = new Date(),
): boolean {
  const ts = new Date(createdAt).getTime();
  if (!Number.isFinite(ts)) return false;
  return now.getTime() - ts <= NOTIFICATION_RETENTION_MS;
}

export function pruneExpiredNotifications<T extends { createdAt: string }>(
  items: readonly T[],
  now: Date = new Date(),
): T[] {
  return items.filter((item) => isNotificationWithinRetention(item.createdAt, now));
}

export function withNotificationDateMessage(
  message: string | null | undefined,
  createdAt: string | Date = new Date(),
): string {
  const dateStr = formatDate(createdAt, "medium");
  const clean = (message ?? "").trim();
  if (!clean) return `Date: ${dateStr}`;
  if (clean.includes(dateStr)) return clean;
  return `${clean} · Date: ${dateStr}`;
}
