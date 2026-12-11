"use client";

import { ArrowLeft, KeyRound, Loader2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import {
  AuthCardShell,
  PendingBackendNotice,
} from "@/components/auth/auth-card-shell";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/sonner";
import {
  AUTH_CONFIG,
  DOMAIN_ERROR_MESSAGE,
  authService,
  isAllowedCollegeEmail,
} from "@/lib/auth-config";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [emailError, setEmailError] = useState<string | undefined>(undefined);
  const [pendingMessage, setPendingMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    setPendingMessage(null);
    const trimmed = email.trim();
    if (!trimmed) {
      setEmailError("College email is required.");
      return;
    }
    if (!isAllowedCollegeEmail(trimmed)) {
      setEmailError(DOMAIN_ERROR_MESSAGE);
      return;
    }

    setSubmitting(true);
    try {
      const result = await authService.requestPasswordReset(trimmed);
      if (result.status === "pending_backend") {
        setPendingMessage(result.message);
        toast.info("Password recovery email delivery requires Supabase configuration.");
        return;
      }
      if (result.status === "success") {
        const msg =
          result.message ??
          "If an eligible @svce.edu.in account exists for that email, recovery instructions have been dispatched.";
        setPendingMessage(msg);
        toast.success(msg);
      } else if (result.status === "error") {
        setEmailError(result.message);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthCardShell
      title="Reset Password"
      subtitle={`Enter your official @${AUTH_CONFIG.allowedEmailDomain} college email address.`}
    >
      {pendingMessage ? <PendingBackendNotice message={pendingMessage} /> : null}

      <form onSubmit={handleSubmit} className="grid gap-4" noValidate>
        <FormField
          label="College Email"
          htmlFor="forgot-email"
          required
          error={emailError}
        >
          <Input
            id="forgot-email"
            type="email"
            autoComplete="email"
            placeholder={`student@${AUTH_CONFIG.allowedEmailDomain}`}
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              if (emailError) setEmailError(undefined);
            }}
            required
          />
        </FormField>

        <Button
          type="submit"
          disabled={submitting}
          className="bg-accent-brand hover:bg-accent-brand/90 w-full text-white"
        >
          {submitting ? (
            <>
              <Loader2 className="size-4 animate-spin" aria-hidden /> Sending...
            </>
          ) : (
            <>
              <KeyRound className="size-4" aria-hidden /> Send Recovery Link
            </>
          )}
        </Button>
      </form>

      <div className="pt-1 text-center">
        <Link
          href="/login"
          className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 text-xs font-medium"
        >
          <ArrowLeft className="size-3.5" aria-hidden /> Back to Login
        </Link>
      </div>
    </AuthCardShell>
  );
}
