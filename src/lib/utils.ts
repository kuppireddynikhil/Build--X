import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const LOCALE = "en-IN";
const TZ = "Asia/Kolkata";

export function formatDate(
  d: string | Date | null | undefined,
  style: "short" | "medium" | "long" = "medium",
) {
  if (!d) return "—";
  return new Intl.DateTimeFormat(LOCALE, { dateStyle: style, timeZone: TZ }).format(new Date(d));
}

export function formatDateTime(d: string | Date | null | undefined) {
  if (!d) return "—";
  return new Intl.DateTimeFormat(LOCALE, {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: TZ,
  }).format(new Date(d));
}

const UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
  ["year", 31_536_000],
  ["month", 2_592_000],
  ["week", 604_800],
  ["day", 86_400],
  ["hour", 3_600],
  ["minute", 60],
  ["second", 1],
];

export function timeAgo(d: string | Date, now: Date = new Date()) {
  const diff = (new Date(d).getTime() - now.getTime()) / 1000;
  const rtf = new Intl.RelativeTimeFormat(LOCALE, { numeric: "auto" });
  for (const [unit, secs] of UNITS) {
    if (Math.abs(diff) >= secs || unit === "second") {
      return rtf.format(Math.round(diff / secs), unit);
    }
  }
  return "";
}

export function initials(name?: string | null) {
  if (!name) return "?";
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");
}

export function formatStudentTag(fullName?: string | null, rollNumber?: string | null) {
  const cleanName = (fullName ?? "")
    .trim()
    .replace(/[.\s]+/g, "_")
    .replace(/^_+|_+$/g, "");
  const roll = rollNumber?.trim();
  if (cleanName && roll) return `${cleanName}_x_${roll}`;
  if (cleanName) return fullName?.trim() || cleanName;
  return roll || "BuildX Student";
}

export function slugify(input: string) {
  return input
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

/**
 * Returns true only for projects that are not yet verified or locked in review
 * (Drafts, Revision Required, and Unverified/Rejected).
 */
export function isProjectEditableStatus(status: string | null | undefined): boolean {
  return (
    status === "draft" ||
    status === "revision_required" ||
    status === "unverified" ||
    status === "rejected"
  );
}

/**
 * Maps project status to the "Your Projects" category tab.
 */
export function isInReviewProjectStatus(status: string | null | undefined): boolean {
  return status === "submitted" || status === "under_review" || status === "in_progress";
}

export function isUnverifiedProjectStatus(status: string | null | undefined): boolean {
  return status === "unverified" || status === "rejected";
}

export function isVerifiedProjectStatus(status: string | null | undefined): boolean {
  return status === "approved" || status === "published" || status === "featured";
}

const EVENT_STATUS_PRIORITY: Record<string, number> = {
  upcoming: 1,
  ongoing: 2,
  completed: 3,
};

/**
 * Sorts organization events in one unified list:
 * Priority 1 = Upcoming, Priority 2 = Ongoing, Priority 3 = Completed.
 * Within each priority level, Upcoming/Ongoing sort earliest date first and Completed newest first.
 */
export function sortOrganizationEventsByPriority<T extends { status: string; date: string }>(
  events: readonly T[],
): T[] {
  return [...events].sort((a, b) => {
    const rankA = EVENT_STATUS_PRIORITY[a.status] ?? 99;
    const rankB = EVENT_STATUS_PRIORITY[b.status] ?? 99;
    if (rankA !== rankB) return rankA - rankB;

    const timeA = Number.isNaN(new Date(a.date).getTime()) ? 0 : new Date(a.date).getTime();
    const timeB = Number.isNaN(new Date(b.date).getTime()) ? 0 : new Date(b.date).getTime();

    if (rankA === 3) {
      return timeB - timeA;
    }
    return timeA - timeB;
  });
}

const ORG_SUPPORT_PREFIX_BY_ID: Record<string, string> = {
  "org-gdg": "gdg",
  "org-robotics": "robotics",
  "org-cultural": "aarambh",
  "org-enterprise": "entrepreneur",
  "org-photo": "shutter",
  "org-service": "nirmaan",
  "org-sports": "sports",
};

/**
 * Generates the organization-specific support email in `<prefix>.support@buildx.com` format.
 */
export function getOrganizationSupportEmail(organization: {
  id?: string | null;
  slug?: string | null;
  name: string;
}): string {
  const mapped =
    (organization.id && ORG_SUPPORT_PREFIX_BY_ID[organization.id]) ||
    (organization.slug === "google-developer-groups-on-campus"
      ? "gdg"
      : organization.slug === "entrepreneurship-cell"
        ? "entrepreneur"
        : undefined);

  if (mapped) {
    return `${mapped}.support@buildx.com`;
  }

  const normalized = organization.name
    .trim()
    .toLowerCase()
    .replace(/^svce\s+/i, "");
  const firstWord = normalized.split(/[^a-z0-9]+/).find(Boolean) || "campus";
  const prefix = firstWord.startsWith("entrepreneur") ? "entrepreneur" : firstWord;
  return `${prefix}.support@buildx.com`;
}

/**
 * Builds a Gmail compose URL opening Chrome directly to the compose window with `To:` filled.
 */
export function getOrganizationGmailComposeUrl(organization: {
  id?: string | null;
  slug?: string | null;
  name: string;
}): string {
  const to = getOrganizationSupportEmail(organization);
  return `https://mail.google.com/mail/u/0/?fs=1&to=${to}&tf=cm`;
}

/**
 * Extracts an embeddable player URL from Google Drive, YouTube, or Loom demo links.
 */
export function toEmbedVideoUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;

  // Google Drive:
  // - https://drive.google.com/file/d/<FILE_ID>/view?usp=sharing
  // - https://drive.google.com/open?id=<FILE_ID>
  // - https://drive.google.com/uc?id=<FILE_ID>&export=download
  const drivePathMatch = trimmed.match(/drive\.google\.com\/file\/d\/([\w-]+)/i);
  if (drivePathMatch?.[1]) {
    return `https://drive.google.com/file/d/${drivePathMatch[1]}/preview`;
  }
  const driveQueryMatch = trimmed.match(/drive\.google\.com\/(?:open|uc)\?(?:[^#]*&)?id=([\w-]+)/i);
  if (driveQueryMatch?.[1]) {
    return `https://drive.google.com/file/d/${driveQueryMatch[1]}/preview`;
  }

  const ytMatch = trimmed.match(
    /(?:youtube\.com\/(?:watch\?(?:[^#]*&)?v=|shorts\/|embed\/)|youtu\.be\/)([\w-]+)/i,
  );
  if (ytMatch?.[1]) {
    return `https://www.youtube.com/embed/${ytMatch[1]}`;
  }

  const loomMatch = trimmed.match(/loom\.com\/share\/([\w-]+)/i);
  if (loomMatch?.[1]) {
    return `https://www.loom.com/embed/${loomMatch[1]}`;
  }

  return null;
}

/**
 * Validates whether a teammate search string is a specific college email prefix
 * (e.g. `2024csm`, `2024csm.r1`, or `sri.yamini@svce.edu.in`). Rejects bare years
 * like `2024` / `2025` (to avoid thousands of broad matches) and plain non-email names.
 */
export function isValidEmailLookupPrefix(raw: string): boolean {
  const q = raw.trim().toLowerCase();
  if (!q || /\s/.test(q)) return false;
  if (!/^[a-z0-9.!#$%&'*+/=?^_`{|}~@-]+$/.test(q)) return false;

  if (/^\d/.test(q)) {
    return /^\d{4}[a-z]{2,}/.test(q);
  }

  if (q.includes("@")) {
    const [localPart] = q.split("@");
    return Boolean(localPart && localPart.length >= 2);
  }

  if (q.includes(".") && !q.startsWith(".") && q.length >= 5) {
    const [firstSeg] = q.split(".");
    return Boolean(firstSeg && firstSeg.length >= 2);
  }

  return false;
}
