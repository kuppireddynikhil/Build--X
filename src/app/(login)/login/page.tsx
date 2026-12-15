"use client";

import { Eye, EyeOff, Loader2, LogIn, MailCheck } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useSyncExternalStore } from "react";
import {
  AuthCardShell,
  GoogleIcon,
  OrDivider,
  PendingBackendNotice,
} from "@/components/auth/auth-card-shell";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/sonner";
import {
  AUTH_CONFIG,
  authService,
  validateLoginInput,
  type LoginFieldErrors,
} from "@/lib/auth-config";
import { useStudentStore } from "@/lib/student-store";

const CALLBACK_ERROR_MAP: Record<string, string> = {
  unauthorized_domain: "Only official @svce.edu.in college Google accounts are permitted.",
  verification_failed:
    "Email verification link expired or invalid. Try signing in to request a new link.",
  oauth_failed: "Google sign-in failed. Please try again.",
  oauth_missing_code: "Authentication callback is missing a verification code.",
  supabase_not_configured: "Supabase environment variables are not configured.",
};

const emptySubscribe = () => () => {};

export default function LoginPage() {
  const router = useRouter();
  const { actions } = useStudentStore();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<LoginFieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [dismissCallbackError, setDismissCallbackError] = useState(false);
  const [unverifiedEmail, setUnverifiedEmail] = useState<string | null>(null);
  const [unverifiedMessage, setUnverifiedMessage] = useState<string | null>(null);
  const [resendingVerification, setResendingVerification] = useState(false);
  const [pendingMessage, setPendingMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [googleSubmitting, setGoogleSubmitting] = useState(false);

  const searchQuery = useSyncExternalStore(
    emptySubscribe,
    () => window.location.search,
    () => "",
  );
  const callbackErrorCode = searchQuery ? new URLSearchParams(searchQuery).get("error") : null;
  const callbackErrorMessage =
    !dismissCallbackError && callbackErrorCode
      ? (CALLBACK_ERROR_MAP[callbackErrorCode] ?? "Authentication failed. Please try again.")
      : null;
  const displayError = formError ?? callbackErrorMessage;

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || googleSubmitting) return;

    setDismissCallbackError(true);
    setFormError(null);
    setUnverifiedEmail(null);
    setUnverifiedMessage(null);
    setPendingMessage(null);

    const trimmedUsername = username.trim();
    const errors = validateLoginInput({ username: trimmedUsername, password });
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    setSubmitting(true);
    try {
      const result = await authService.loginWithUsernamePassword({
        username: trimmedUsername,
        password,
      });

      if (result.status === "success") {
        await actions.refreshPortalData();
        toast.success("Signed in successfully.");
        router.push(result.redirectTo);
        return;
      }

      if (result.status === "verification_required") {
        setUnverifiedMessage(result.message);
        setUnverifiedEmail(result.email ?? (trimmedUsername.includes("@") ? trimmedUsername.toLowerCase() : null));
        return;
      }

      if (result.status === "pending_backend") {
        setPendingMessage(result.message);
        toast.info("Supabase authentication is not yet configured in .env.local.");
        return;
      }

      // Generic non-enumerating error
      setFormError(result.message || "Invalid username or password.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleResendVerification = async () => {
    if (!unverifiedEmail || resendingVerification) return;
    setResendingVerification(true);
    try {
      const res = await fetch("/api/auth/resend-verification", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: unverifiedEmail }),
      });
      const data = (await res.json()) as { status?: string; message?: string };
      if (!res.ok || data.status === "error") {
        toast.error(data.message || "Unable to resend verification email.");
        return;
      }
      toast.success(data.message || `Verification email re-sent to ${unverifiedEmail}.`);
    } finally {
      setResendingVerification(false);
    }
  };

  const handleGoogleLogin = async () => {
    if (submitting || googleSubmitting) return;
    setFormError(null);
    setPendingMessage(null);
    setGoogleSubmitting(true);

    try {
      const result = await authService.signInWithGoogle("login");
      if (result.status === "success") {
        if (result.redirectTo.startsWith("http")) {
          window.location.href = result.redirectTo;
        } else {
          await actions.refreshPortalData();
          router.push(result.redirectTo);
        }
        return;
      }
      if (result.status === "pending_backend") {
        setPendingMessage(result.message);
        toast.info("Google OAuth provider configuration is pending.");
        return;
      }
      setFormError(result.message);
    } finally {
      setGoogleSubmitting(false);
    }
  };

  return (
    <AuthCardShell title="Welcome to BuildX" subtitle="Login to your account.">
      {displayError ? (
        <div
          role="alert"
          className="border-danger/40 bg-danger/10 text-danger rounded-lg border px-3.5 py-2.5 text-xs font-medium"
        >
          {displayError}
        </div>
      ) : null}

      {unverifiedMessage ? (
        <div
          role="alert"
          className="border-accent-brand/40 bg-accent-brand/10 text-foreground grid gap-2 rounded-lg border px-3.5 py-3 text-xs"
        >
          <div className="flex items-start gap-2">
            <MailCheck className="text-accent-brand mt-0.5 size-4 shrink-0" aria-hidden />
            <p className="font-medium leading-relaxed">{unverifiedMessage}</p>
          </div>
          {unverifiedEmail ? (
            <div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={resendingVerification}
                onClick={handleResendVerification}
                className="h-7 text-xs"
              >
                {resendingVerification ? (
                  <>
                    <Loader2 className="size-3 animate-spin" aria-hidden /> Sending...
                  </>
                ) : (
                  `Resend verification email to ${unverifiedEmail}`
                )}
              </Button>
            </div>
          ) : null}
        </div>
      ) : null}

      {pendingMessage ? <PendingBackendNotice message={pendingMessage} /> : null}

      <form onSubmit={handleLogin} className="grid gap-4" noValidate>
        <FormField
          label="Username or Email"
          htmlFor="login-username"
          required
          error={fieldErrors.username}
        >
          <Input
            id="login-username"
            type="text"
            autoComplete="username"
            placeholder="Enter your username or @svce.edu.in email"
            value={username}
            onChange={(e) => {
              setUsername(e.target.value);
              if (fieldErrors.username) {
                setFieldErrors((prev) => ({ ...prev, username: undefined }));
              }
            }}
            required
          />
        </FormField>

        <div className="grid gap-1.5">
          <FormField
            label="Password"
            htmlFor="login-password"
            required
            error={fieldErrors.password}
          >
            <div className="relative">
              <Input
                id="login-password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                placeholder="Enter your password"
                className="pr-10"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (fieldErrors.password) {
                    setFieldErrors((prev) => ({ ...prev, password: undefined }));
                  }
                }}
                required
              />
              <button
                type="button"
                aria-label={showPassword ? "Hide password" : "Show password"}
                aria-pressed={showPassword}
                onClick={() => setShowPassword((prev) => !prev)}
                className="text-muted-foreground hover:text-foreground absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-1"
              >
                {showPassword ? (
                  <EyeOff className="size-4" aria-hidden />
                ) : (
                  <Eye className="size-4" aria-hidden />
                )}
              </button>
            </div>
          </FormField>

          <div className="flex justify-end">
            <Link
              href="/forgot-password"
              className="text-accent-brand text-xs font-medium hover:underline"
            >
              Forgot Password?
            </Link>
          </div>
        </div>

        <Button
          type="submit"
          disabled={submitting || googleSubmitting}
          className="bg-accent-brand hover:bg-accent-brand/90 w-full text-white"
        >
          {submitting ? (
            <>
              <Loader2 className="size-4 animate-spin" aria-hidden /> Logging in...
            </>
          ) : (
            <>
              <LogIn className="size-4" aria-hidden /> Login
            </>
          )}
        </Button>
      </form>

      <OrDivider />

      <div className="grid gap-2">
        <Button
          type="button"
          variant="outline"
          disabled={submitting || googleSubmitting}
          onClick={handleGoogleLogin}
          className="w-full"
          data-hosted-domain={AUTH_CONFIG.googleHostedDomainHint}
        >
          {googleSubmitting ? (
            <Loader2 className="size-4 animate-spin" aria-hidden />
          ) : (
            <GoogleIcon />
          )}
          Continue with Google
        </Button>
        <p className="text-muted-foreground text-center text-xs">
          Only official SVCE college email accounts are permitted.
        </p>
      </div>

      <p className="text-muted-foreground pt-1 text-center text-sm">
        Don&apos;t have an account?{" "}
        <Link href="/signup" className="text-accent-brand font-semibold hover:underline">
          Sign Up
        </Link>
      </p>
    </AuthCardShell>
  );
}
