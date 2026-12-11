"use client";

import { Info } from "lucide-react";
import { ThemeToggle } from "@/components/blocks/theme";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export function GoogleIcon({ className }: { className?: string }) {
  return (
    <svg
      className={cn("size-4 shrink-0", className)}
      viewBox="0 0 24 24"
      aria-hidden="true"
    >
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
      />
    </svg>
  );
}

export function OrDivider() {
  return (
    <div className="relative flex items-center py-1" role="separator">
      <div className="border-border flex-1 border-t" />
      <span className="text-muted-foreground px-3 text-xs font-medium tracking-wider uppercase">
        OR
      </span>
      <div className="border-border flex-1 border-t" />
    </div>
  );
}

export function PendingBackendNotice({ message }: { message: string }) {
  return (
    <div
      role="status"
      className="border-info/35 bg-info/10 text-foreground flex items-start gap-2.5 rounded-lg border p-3 text-xs leading-relaxed"
    >
      <Info className="text-info mt-0.5 size-4 shrink-0" aria-hidden />
      <span>{message}</span>
    </div>
  );
}

export function AuthCardShell({
  title,
  subtitle,
  children,
  maxWidthClass = "max-w-md",
}: {
  title: string;
  subtitle: string;
  children: React.ReactNode;
  maxWidthClass?: string;
}) {
  return (
    <div className="bg-background relative flex min-h-svh flex-col justify-between px-4 py-8 sm:px-6">
      {/* Subtle deep-navy ambient header glow matching Build-X brand */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-64 bg-gradient-to-b from-[var(--hero-from)]/8 via-[var(--hero-to)]/4 to-transparent"
      />

      <div aria-hidden />

      <main className="relative z-10 mx-auto my-8 flex w-full flex-col items-center">
        <Card className={cn("shadow-card relative w-full rounded-2xl border", maxWidthClass)}>
          <div className="absolute top-4 right-4 z-10">
            <ThemeToggle />
          </div>
          <CardHeader className="space-y-2 pb-4 text-center">
            <div className="mx-auto mb-1 flex size-11 items-center justify-center rounded-xl bg-gradient-to-br from-[var(--hero-from)] to-[var(--hero-to)] text-sm font-extrabold text-white shadow-xs">
              BX
            </div>
            <CardTitle className="text-2xl font-bold tracking-tight">{title}</CardTitle>
            <CardDescription className="text-sm">{subtitle}</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4">{children}</CardContent>
        </Card>
      </main>

      <footer className="relative z-10 text-center">
        <p className="text-muted-foreground text-xs">
          Build-X Student Innovation Platform · Sri Venkateswara College of Engineering
        </p>
      </footer>
    </div>
  );
}
