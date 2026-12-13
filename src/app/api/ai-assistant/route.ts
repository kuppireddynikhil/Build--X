import { extractAiReplyText, resolveAiCandidateUrls } from "@/lib/ai-assistant";
import { NextResponse } from "next/server";

const UPSTREAM_TIMEOUT_MS = 12_000;

export async function POST(request: Request) {
  let body: {
    message?: unknown;
    history?: { role?: string; content?: string }[];
    context?: { currentPath?: string; studentName?: string };
  };

  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON request body." }, { status: 400 });
  }

  const question = typeof body.message === "string" ? body.message.trim() : "";
  if (!question) {
    return NextResponse.json(
      { ok: false, error: "Please enter a question for the AI assistant." },
      { status: 400 },
    );
  }

  if (question.length > 2000) {
    return NextResponse.json(
      { ok: false, error: "Question must be 2,000 characters or fewer." },
      { status: 400 },
    );
  }

  const history = Array.isArray(body.history)
    ? body.history
        .filter(
          (item): item is { role: "user" | "assistant"; content: string } =>
            Boolean(item) &&
            (item.role === "user" || item.role === "assistant") &&
            typeof item.content === "string" &&
            item.content.trim().length > 0,
        )
        .slice(-10)
    : [];

  const candidateUrls = resolveAiCandidateUrls(process.env.BUILDX_AI_API_URL);
  const requestPayload = JSON.stringify({
    question,
    message: question,
    prompt: question,
    query: question,
    history,
    context: {
      platform: "Build-X Student Portal",
      currentPath: body.context?.currentPath ?? "/",
      studentName: body.context?.studentName ?? undefined,
    },
  });

  let lastStatus: number | null = null;
  let lastError = "Unable to connect to apiai.buildxsvce.me.";

  for (const endpoint of candidateUrls) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);

    try {
      const upstream = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json, text/plain;q=0.9",
        },
        body: requestPayload,
        signal: controller.signal,
        cache: "no-store",
      });

      clearTimeout(timer);
      lastStatus = upstream.status;

      // Try next candidate path if this subpath returns 404/405
      if ((upstream.status === 404 || upstream.status === 405) && endpoint !== candidateUrls.at(-1)) {
        continue;
      }

      const contentType = upstream.headers.get("content-type") || "";
      const rawText = await upstream.text();

      let parsedBody: unknown = rawText;
      if (contentType.includes("application/json")) {
        try {
          parsedBody = JSON.parse(rawText);
        } catch {
          parsedBody = rawText;
        }
      } else if (rawText.trim().startsWith("{")) {
        try {
          parsedBody = JSON.parse(rawText);
        } catch {
          parsedBody = rawText;
        }
      }

      if (!upstream.ok) {
        const upstreamMsg = extractAiReplyText(parsedBody);
        lastError =
          upstreamMsg || `apiai.buildxsvce.me responded with status ${upstream.status}.`;
        continue;
      }

      const reply = extractAiReplyText(parsedBody);
      if (reply) {
        return NextResponse.json({
          ok: true,
          source: "apiai.buildxsvce.me",
          endpoint,
          reply,
        });
      }

      lastError = "apiai.buildxsvce.me returned an empty or unrecognized response.";
    } catch (err) {
      clearTimeout(timer);
      lastError =
        err instanceof Error && err.name === "AbortError"
          ? "Request to apiai.buildxsvce.me timed out."
          : err instanceof Error
            ? err.message
            : "Network error contacting apiai.buildxsvce.me.";
    }
  }

  return NextResponse.json(
    {
      ok: false,
      source: "apiai.buildxsvce.me",
      status: lastStatus,
      error: lastError,
    },
    { status: 502 },
  );
}
