"use client";

import { Button } from "@/components/ui/button";
import {
  AI_PORTAL_GUIDES,
  AI_QUICK_PROMPTS,
  type AiChatMessage,
} from "@/lib/ai-assistant";
import { useStudentStore } from "@/lib/student-store";
import { cn } from "@/lib/utils";
import {
  Bot,
  Loader2,
  MessageCircle,
  RotateCcw,
  Send,
  Sparkles,
  X,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

function createWelcomeMessage(): AiChatMessage {
  return {
    id: "welcome-ai",
    role: "assistant",
    content:
      "Hi! I am the Build-X AI Assistant. Ask me anything about uploading a project, checking or editing your projects, raising a support ticket, creating a team, or requesting mentor guidance.",
    createdAt: new Date().toISOString(),
  };
}

export function AiAssistantWidget() {
  const pathname = usePathname();
  const { state } = useStudentStore();
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [messages, setMessages] = useState<AiChatMessage[]>(() => [createWelcomeMessage()]);

  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (open) {
      scrollEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, open, sending]);

  useEffect(() => {
    if (open) {
      const timer = window.setTimeout(() => inputRef.current?.focus(), 60);
      return () => window.clearTimeout(timer);
    }
  }, [open]);

  const sendQuestion = async (rawQuestion: string) => {
    const trimmed = rawQuestion.trim();
    if (!trimmed || sending) return;

    const userMsg: AiChatMessage = {
      id: `usr-${crypto.randomUUID()}`,
      role: "user",
      content: trimmed,
      createdAt: new Date().toISOString(),
    };

    const nextHistory = [...messages, userMsg].filter((m) => !m.isError);
    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setSending(true);

    try {
      const res = await fetch("/api/ai-assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: trimmed,
          history: nextHistory.map((m) => ({ role: m.role, content: m.content })),
          context: {
            currentPath: pathname,
            studentName: state.viewer.fullName,
          },
        }),
      });

      const data = (await res.json().catch(() => null)) as
        | { ok?: boolean; reply?: string; error?: string }
        | null;

      if (res.ok && data?.ok && data.reply) {
        setMessages((prev) => [
          ...prev,
          {
            id: `ai-${crypto.randomUUID()}`,
            role: "assistant",
            content: data.reply!,
            createdAt: new Date().toISOString(),
          },
        ]);
        return;
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `ai-err-${crypto.randomUUID()}`,
          role: "assistant",
          isError: true,
          content:
            data?.error ||
            "Could not reach apiai.buildxsvce.me right now. Please try again in a moment or use the quick links below.",
          createdAt: new Date().toISOString(),
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `ai-err-${crypto.randomUUID()}`,
          role: "assistant",
          isError: true,
          content:
            "Network error while contacting apiai.buildxsvce.me. Check your connection or use the quick links below.",
          createdAt: new Date().toISOString(),
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  return (
    <>
      {open ? (
        <section
          role="dialog"
          aria-label="Build-X AI Assistant"
          className="bg-card border-border fixed right-4 bottom-20 z-50 flex h-[min(540px,calc(100svh-6.5rem))] w-[calc(100vw-2rem)] max-w-[390px] flex-col overflow-hidden rounded-2xl border shadow-2xl sm:right-5"
        >
          {/* Header */}
          <div className="flex items-center justify-between gap-3 bg-gradient-to-r from-[var(--hero-from)] via-[var(--hero-via)] to-[var(--hero-to)] px-4 py-3 text-white">
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-white/15">
                <Bot className="size-5" aria-hidden />
              </div>
              <div className="min-w-0">
                <h2 className="truncate text-sm font-bold">Build-X AI Assistant</h2>
                <p className="truncate text-[11px] text-white/80">
                  Powered by apiai.buildxsvce.me
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                aria-label="Reset conversation"
                title="New conversation"
                onClick={() => setMessages([createWelcomeMessage()])}
                className="inline-flex size-8 items-center justify-center rounded-lg text-white/85 transition hover:bg-white/15 hover:text-white"
              >
                <RotateCcw className="size-4" aria-hidden />
              </button>
              <button
                type="button"
                aria-label="Close AI Assistant"
                onClick={() => setOpen(false)}
                className="inline-flex size-8 items-center justify-center rounded-lg text-white/85 transition hover:bg-white/15 hover:text-white"
              >
                <X className="size-4" aria-hidden />
              </button>
            </div>
          </div>

          {/* Conversation */}
          <div className="bg-muted/20 flex-1 space-y-3 overflow-y-auto p-3.5">
            {messages.map((msg) => {
              const isUser = msg.role === "user";
              return (
                <div
                  key={msg.id}
                  className={cn("flex flex-col gap-1", isUser ? "items-end" : "items-start")}
                >
                  <div
                    className={cn(
                      "max-w-[88%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-wrap shadow-2xs",
                      isUser
                        ? "bg-accent-brand rounded-br-xs text-white"
                        : msg.isError
                          ? "border-warning/40 bg-warning/10 text-foreground rounded-bl-xs border"
                          : "bg-card border-border text-foreground rounded-bl-xs border",
                    )}
                  >
                    {msg.content}
                    {msg.isError ? (
                      <div className="mt-2.5 flex flex-wrap gap-1.5 border-t border-current/15 pt-2">
                        {AI_PORTAL_GUIDES.map((guide) => (
                          <Link
                            key={guide.href}
                            href={guide.href}
                            onClick={() => setOpen(false)}
                            className="bg-background text-accent-brand hover:bg-accent rounded-md border px-2 py-1 text-[11px] font-medium"
                          >
                            {guide.label}
                          </Link>
                        ))}
                      </div>
                    ) : null}
                  </div>
                </div>
              );
            })}

            {messages.length <= 1 && !sending ? (
              <div className="space-y-2 pt-1">
                <p className="text-muted-foreground flex items-center gap-1 text-[11px] font-medium">
                  <Sparkles className="size-3" aria-hidden /> Suggested questions
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {AI_QUICK_PROMPTS.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => void sendQuestion(prompt)}
                      className="bg-background border-border hover:border-accent-brand/50 hover:bg-accent text-foreground rounded-full border px-2.5 py-1 text-left text-xs transition"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}

            {sending ? (
              <div className="flex items-start">
                <div className="bg-card border-border text-muted-foreground inline-flex items-center gap-2 rounded-2xl rounded-bl-xs border px-3.5 py-2.5 text-xs">
                  <Loader2 className="text-accent-brand size-3.5 animate-spin" aria-hidden />
                  Analyzing with apiai.buildxsvce.me...
                </div>
              </div>
            ) : null}

            <div ref={scrollEndRef} />
          </div>

          {/* Input Composer */}
          <form
            className="bg-background flex items-end gap-2 border-t p-3"
            onSubmit={(e) => {
              e.preventDefault();
              void sendQuestion(input);
            }}
          >
            <textarea
              ref={inputRef}
              rows={1}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void sendQuestion(input);
                }
              }}
              placeholder="Ask how to upload, edit, create teams..."
              aria-label="Ask Build-X AI Assistant"
              disabled={sending}
              className="border-input bg-muted/30 placeholder:text-muted-foreground focus-visible:ring-ring max-h-24 min-h-9 flex-1 resize-none rounded-xl border px-3 py-2 text-sm focus-visible:ring-2 focus-visible:outline-none"
            />
            <Button
              type="submit"
              size="icon"
              disabled={sending || !input.trim()}
              aria-label="Send question"
              className="bg-accent-brand hover:bg-accent-brand/90 size-9 shrink-0 rounded-xl text-white"
            >
              {sending ? (
                <Loader2 className="size-4 animate-spin" aria-hidden />
              ) : (
                <Send className="size-4" aria-hidden />
              )}
            </Button>
          </form>
        </section>
      ) : null}

      {/* Floating Bottom-Right Launcher Button */}
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={open ? "Close Build-X AI Assistant" : "Open Build-X AI Assistant"}
        aria-expanded={open}
        className="bg-accent-brand hover:bg-accent-brand/90 focus-visible:ring-ring fixed right-5 bottom-5 z-50 flex size-13 items-center justify-center rounded-full text-white shadow-xl transition hover:scale-105 focus-visible:ring-2 focus-visible:outline-none"
      >
        {open ? (
          <X className="size-6" aria-hidden />
        ) : (
          <MessageCircle className="size-6" aria-hidden />
        )}
        {!open ? (
          <span
            aria-hidden
            className="bg-success border-background absolute top-0.5 right-0.5 size-3 rounded-full border-2"
          />
        ) : null}
      </button>
    </>
  );
}
