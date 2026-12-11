import type {
  SupportTicket,
  SupportTicketAttachment,
  SupportTicketCategory,
  SupportTicketPriority,
  SupportTicketStatus,
  SupportTicketType,
} from "./types";

export const COOLDOWN_HOURS = 48;
export const COOLDOWN_MS = COOLDOWN_HOURS * 60 * 60 * 1000;

export const MAX_TICKET_SCREENSHOTS = 2;
export const MAX_SCREENSHOT_BYTES = 5 * 1024 * 1024; // 5 MB
export const ALLOWED_IMAGE_MIME_TYPES = ["image/png", "image/jpeg", "image/webp"] as const;

export const SUBJECT_MIN_LENGTH = 5;
export const SUBJECT_MAX_LENGTH = 150;
export const DESCRIPTION_MIN_LENGTH = 10;
export const DESCRIPTION_MAX_LENGTH = 3000;
export const REPLY_MAX_LENGTH = 2000;

export const SUPPORT_TICKET_TYPES: {
  value: SupportTicketType;
  label: string;
  dbEnum: string;
  description: string;
}[] = [
  {
    value: "student_support",
    label: "Student Support",
    dbEnum: "student_support",
    description: "Account, login, project upload, file error, or technical issues.",
  },
  {
    value: "team_request",
    label: "Team Request",
    dbEnum: "team_request",
    description: "Team membership updates, invite issues, or team permissions.",
  },
];

export const SUPPORT_TICKET_CATEGORIES: {
  value: SupportTicketCategory;
  label: string;
}[] = [
  { value: "login_problem", label: "Login Problem" },
  { value: "registration_problem", label: "Registration Problem" },
  { value: "project_uploading_failure", label: "Project Uploading Failure" },
  { value: "file_upload_error", label: "File Upload Error" },
  { value: "technical_problem", label: "Technical Problem" },
  { value: "profile_problem", label: "Profile Problem" },
  { value: "incorrect_project_information", label: "Incorrect Project Information" },
  { value: "approval_question", label: "Approval Question" },
  { value: "team_membership_issue", label: "Team Membership Issue" },
  { value: "other", label: "Other" },
];

export const SUPPORT_TICKET_PRIORITIES: {
  value: SupportTicketPriority;
  label: string;
}[] = [
  { value: "low", label: "Low" },
  { value: "normal", label: "Normal" },
  { value: "high", label: "High" },
  { value: "urgent", label: "Urgent" },
];

export const SUPPORT_STATUS_META: Record<
  SupportTicketStatus,
  {
    label: string;
    badgeClassName: string;
    dotClassName: string;
  }
> = {
  unchecked: {
    label: "Unchecked",
    badgeClassName: "border-border bg-muted text-muted-foreground",
    dotClassName: "bg-muted-foreground",
  },
  unassigned: {
    label: "Unassigned",
    badgeClassName:
      "border-warning/30 bg-warning/15 text-warning-foreground dark:text-warning",
    dotClassName: "bg-warning",
  },
  under_verification: {
    label: "Under Verification",
    badgeClassName: "border-info/30 bg-info/15 text-info",
    dotClassName: "bg-info",
  },
  in_progress: {
    label: "In Progress",
    badgeClassName: "border-accent-brand/30 bg-accent-brand/15 text-accent-brand",
    dotClassName: "bg-accent-brand",
  },
  resolved: {
    label: "Resolved",
    badgeClassName: "border-success/30 bg-success/15 text-success",
    dotClassName: "bg-success",
  },
  closed: {
    label: "Closed",
    badgeClassName: "border-border bg-muted text-muted-foreground",
    dotClassName: "bg-muted-foreground",
  },
};

export function getTicketTypeLabel(type: SupportTicketType): string {
  return SUPPORT_TICKET_TYPES.find((t) => t.value === type)?.label ?? "Student Support";
}

export function getTicketCategoryLabel(category: SupportTicketCategory): string {
  return SUPPORT_TICKET_CATEGORIES.find((c) => c.value === category)?.label ?? "Other";
}

export function getTicketPriorityLabel(priority: SupportTicketPriority): string {
  return SUPPORT_TICKET_PRIORITIES.find((p) => p.value === priority)?.label ?? "Normal";
}

/**
 * Derives the user-facing ticket status from database/store status and
 * assignment/verification fields without exposing internal workflow nuances.
 */
export function deriveSupportTicketStatus(
  ticket: Pick<SupportTicket, "status" | "assignedTo" | "isVerified">,
): SupportTicketStatus {
  if (ticket.status === "closed" || ticket.status === "resolved") return ticket.status;
  if (ticket.status === "in_progress") return "in_progress";
  if (ticket.status === "under_verification" || ticket.isVerified) return "under_verification";
  if (ticket.status === "unassigned" || !ticket.assignedTo) {
    return ticket.status === "unchecked" ? "unchecked" : "unassigned";
  }
  return ticket.status;
}

export type CooldownStatus = {
  isEligible: boolean;
  latestTicketAt: string | null;
  nextEligibleAt: string | null;
  remainingMs: number;
  remainingHours: number;
  remainingMinutes: number;
  remainingText: string;
};

/**
 * Computes rolling 48-hour ticket creation eligibility for a student across
 * all Help & Support tickets (`student_support` and `team_request`), regardless
 * of whether those tickets have been resolved or closed.
 */
export function computeTicketCooldown(
  tickets: Pick<SupportTicket, "studentId" | "createdAt">[],
  studentId: string,
  now: Date = new Date(),
): CooldownStatus {
  const studentTickets = tickets.filter((t) => t.studentId === studentId);
  if (studentTickets.length === 0) {
    return {
      isEligible: true,
      latestTicketAt: null,
      nextEligibleAt: null,
      remainingMs: 0,
      remainingHours: 0,
      remainingMinutes: 0,
      remainingText: "0 hours and 0 minutes",
    };
  }

  let latestMs = -Infinity;
  for (const t of studentTickets) {
    const ms = new Date(t.createdAt).getTime();
    if (!Number.isNaN(ms) && ms > latestMs) {
      latestMs = ms;
    }
  }

  if (!Number.isFinite(latestMs)) {
    return {
      isEligible: true,
      latestTicketAt: null,
      nextEligibleAt: null,
      remainingMs: 0,
      remainingHours: 0,
      remainingMinutes: 0,
      remainingText: "0 hours and 0 minutes",
    };
  }

  const nextEligibleMs = latestMs + COOLDOWN_MS;
  const remainingMs = Math.max(0, nextEligibleMs - now.getTime());
  const isEligible = remainingMs === 0;

  const totalMinutes = isEligible ? 0 : Math.ceil(remainingMs / 60_000);
  const remainingHours = Math.floor(totalMinutes / 60);
  const remainingMinutes = totalMinutes % 60;

  const hourLabel = remainingHours === 1 ? "hour" : "hours";
  const minuteLabel = remainingMinutes === 1 ? "minute" : "minutes";

  return {
    isEligible,
    latestTicketAt: new Date(latestMs).toISOString(),
    nextEligibleAt: new Date(nextEligibleMs).toISOString(),
    remainingMs,
    remainingHours,
    remainingMinutes,
    remainingText: `${remainingHours} ${hourLabel} and ${remainingMinutes} ${minuteLabel}`,
  };
}

/**
 * Validates Indian / institutional telephone numbers (10-digit mobile starting 6-9,
 * optionally prefixed with +91 or 0 and spaces/hyphens).
 */
export function validateContactNumber(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return "Contact number is required.";
  const compact = trimmed.replace(/[\s()-]/g, "");
  if (!/^(?:\+91|91|0)?[6-9]\d{9}$/.test(compact)) {
    return "Enter a valid 10-digit Indian mobile number (e.g. +91 9876543210).";
  }
  return null;
}

export type CreateTicketFormInput = {
  type: SupportTicketType;
  category: SupportTicketCategory;
  priority: SupportTicketPriority;
  departmentCode: string;
  contactNumber: string;
  isProjectRelated: boolean;
  projectId: string | null;
  subject: string;
  description: string;
  attachments: SupportTicketAttachment[];
};

export type CreateTicketFieldErrors = Partial<
  Record<
    | "type"
    | "category"
    | "priority"
    | "departmentCode"
    | "contactNumber"
    | "projectId"
    | "subject"
    | "description"
    | "attachments",
    string
  >
>;

export function validateTicketSubmissionInput(
  input: CreateTicketFormInput,
  validDepartmentCodes: string[],
): CreateTicketFieldErrors {
  const errors: CreateTicketFieldErrors = {};

  if (!SUPPORT_TICKET_TYPES.some((t) => t.value === input.type)) {
    errors.type = "Please choose a valid ticket type.";
  }

  if (!SUPPORT_TICKET_CATEGORIES.some((c) => c.value === input.category)) {
    errors.category = "Please choose an issue category.";
  }

  if (!SUPPORT_TICKET_PRIORITIES.some((p) => p.value === input.priority)) {
    errors.priority = "Please choose a priority level.";
  }

  if (!input.departmentCode || !validDepartmentCodes.includes(input.departmentCode)) {
    errors.departmentCode = "Please select a valid department.";
  }

  const phoneErr = validateContactNumber(input.contactNumber);
  if (phoneErr) errors.contactNumber = phoneErr;

  if (input.isProjectRelated && !input.projectId) {
    errors.projectId = "Please select the related project.";
  }

  const subject = input.subject.trim();
  if (!subject) {
    errors.subject = "Subject is required.";
  } else if (subject.length < SUBJECT_MIN_LENGTH) {
    errors.subject = `Subject must be at least ${SUBJECT_MIN_LENGTH} characters.`;
  } else if (subject.length > SUBJECT_MAX_LENGTH) {
    errors.subject = `Subject must be ${SUBJECT_MAX_LENGTH} characters or fewer.`;
  }

  const description = input.description.trim();
  if (!description) {
    errors.description = "Description is required.";
  } else if (description.length < DESCRIPTION_MIN_LENGTH) {
    errors.description = `Description must be at least ${DESCRIPTION_MIN_LENGTH} characters.`;
  } else if (description.length > DESCRIPTION_MAX_LENGTH) {
    errors.description = `Description must be ${DESCRIPTION_MAX_LENGTH} characters or fewer.`;
  }

  if (input.attachments.length > MAX_TICKET_SCREENSHOTS) {
    errors.attachments = `You can attach at most ${MAX_TICKET_SCREENSHOTS} screenshots.`;
  } else {
    for (const att of input.attachments) {
      if (!ALLOWED_IMAGE_MIME_TYPES.includes(att.mimeType)) {
        errors.attachments = "Only PNG, JPG, JPEG, and WebP images are supported.";
        break;
      }
      if (att.sizeBytes <= 0 || att.sizeBytes > MAX_SCREENSHOT_BYTES) {
        errors.attachments = "Each screenshot must be 5 MB or smaller.";
        break;
      }
    }
  }

  return errors;
}

export function validateReplyMessage(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return "Please enter a message before sending.";
  if (trimmed.length > REPLY_MAX_LENGTH) {
    return `Message must be ${REPLY_MAX_LENGTH} characters or fewer.`;
  }
  return null;
}

/**
 * Verifies image extension, MIME type, size limit, and magic-byte header so
 * disguised executables or unsupported files are rejected client-side before upload.
 */
export async function validateScreenshotFile(
  file: File,
): Promise<{ ok: true; mimeType: "image/png" | "image/jpeg" | "image/webp" } | { ok: false; error: string }> {
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  const allowedExts = ["png", "jpg", "jpeg", "webp"];
  if (!allowedExts.includes(ext)) {
    return {
      ok: false,
      error: `"${file.name}" is not supported. Upload PNG, JPG, JPEG, or WebP images only.`,
    };
  }

  if (!ALLOWED_IMAGE_MIME_TYPES.includes(file.type as (typeof ALLOWED_IMAGE_MIME_TYPES)[number])) {
    return {
      ok: false,
      error: `"${file.name}" has an unsupported file type (${file.type || "unknown"}).`,
    };
  }

  if (file.size === 0) {
    return { ok: false, error: `"${file.name}" is empty.` };
  }

  if (file.size > MAX_SCREENSHOT_BYTES) {
    return { ok: false, error: `"${file.name}" exceeds the 5 MB file size limit.` };
  }

  const header = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const isPng =
    header.length >= 8 &&
    header[0] === 0x89 &&
    header[1] === 0x50 &&
    header[2] === 0x4e &&
    header[3] === 0x47;
  const isJpeg =
    header.length >= 3 && header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff;
  const isWebp =
    header.length >= 12 &&
    header[0] === 0x52 && // R
    header[1] === 0x49 && // I
    header[2] === 0x46 && // F
    header[3] === 0x46 && // F
    header[8] === 0x57 && // W
    header[9] === 0x45 && // E
    header[10] === 0x42 && // B
    header[11] === 0x50; // P

  if (file.type === "image/png" && isPng) return { ok: true, mimeType: "image/png" };
  if (file.type === "image/jpeg" && isJpeg) return { ok: true, mimeType: "image/jpeg" };
  if (file.type === "image/webp" && isWebp) return { ok: true, mimeType: "image/webp" };

  return {
    ok: false,
    error: `"${file.name}" failed image signature verification and was rejected for safety.`,
  };
}

/**
 * Strips non-printable control characters while preserving newlines and tabs
 * for safe plain-text rendering.
 */
export function sanitizePlainText(raw: string): string {
  return raw.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "");
}

/**
 * Integration-ready contract for Supabase + Cloudflare R2 ticket operations.
 * Local standalone frontend implements these operations in `student-store.tsx`.
 */
export interface SupportServiceAdapter {
  createTicket(
    input: CreateTicketFormInput,
  ): Promise<{ ok: true; ticket: SupportTicket } | { ok: false; error: string }>;
  sendReply(
    ticketId: string,
    body: string,
  ): Promise<{ ok: true } | { ok: false; error: string }>;
  getSignedScreenshotUploadUrl?(meta: {
    fileName: string;
    mimeType: string;
    sizeBytes: number;
  }): Promise<{ uploadUrl: string; storageKey: string }>;
}
