export type AiChatMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
  createdAt: string;
  isError?: boolean;
};

export const AI_QUICK_PROMPTS = [
  "How do I upload a project?",
  "How can I view or edit my projects?",
  "How do I raise a support ticket?",
  "How do I create a team?",
  "How do I request project guidance?",
] as const;

export const AI_PORTAL_GUIDES: { label: string; href: string }[] = [
  { label: "Upload Project", href: "/projects/new" },
  { label: "Your Projects", href: "/projects" },
  { label: "Raise a Ticket", href: "/help" },
  { label: "Teams & Invites", href: "/teams" },
  { label: "Request Guidance", href: "/projects/new?mode=guidance" },
];

/**
 * Extracts a displayable assistant answer from common JSON/text shapes returned by
 * `apiai.buildxsvce.me` or compatible LLM proxy endpoints.
 */
export function extractAiReplyText(payload: unknown): string | null {
  if (typeof payload === "string") {
    const trimmed = payload.trim();
    return trimmed.length > 0 ? trimmed : null;
  }

  if (!payload || typeof payload !== "object") {
    return null;
  }

  const obj = payload as Record<string, unknown>;
  const directKeys = ["reply", "answer", "response", "output", "text", "content", "message"];
  for (const key of directKeys) {
    const val = obj[key];
    if (typeof val === "string" && val.trim().length > 0) {
      return val.trim();
    }
  }

  if (obj.data && typeof obj.data === "object") {
    const nested = extractAiReplyText(obj.data);
    if (nested) return nested;
  }

  if (Array.isArray(obj.choices) && obj.choices.length > 0) {
    const first = obj.choices[0] as Record<string, unknown> | undefined;
    if (first?.message && typeof first.message === "object") {
      const msgContent = (first.message as Record<string, unknown>).content;
      if (typeof msgContent === "string" && msgContent.trim().length > 0) {
        return msgContent.trim();
      }
    }
    if (typeof first?.text === "string" && first.text.trim().length > 0) {
      return first.text.trim();
    }
  }

  return null;
}

export function resolveAiCandidateUrls(configuredBase?: string): string[] {
  const raw = (configuredBase?.trim() || "https://apiai.buildxsvce.me").replace(/\/+$/, "");
  try {
    const parsed = new URL(raw);
    if (parsed.pathname && parsed.pathname !== "/") {
      return [raw];
    }
    return [raw, `${raw}/chat`, `${raw}/api/chat`, `${raw}/ask`];
  } catch {
    return ["https://apiai.buildxsvce.me", "https://apiai.buildxsvce.me/chat"];
  }
}
