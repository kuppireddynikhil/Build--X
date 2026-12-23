"use client";

import { CheckCircle2, Circle, Eye, EyeOff, Loader2, MailCheck, RefreshCw, UserPlus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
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
  STUDY_YEAR_OPTIONS,
  authService,
  getPasswordRequirements,
  joinNameParts,
  validateSignUpInput,
  type SignUpFieldErrors,
} from "@/lib/auth-config";
import { useStudentStore } from "@/lib/student-store";
import type { DepartmentOption } from "@/lib/types";
import { cn } from "@/lib/utils";

const selectClass =
  "border-input focus-visible:ring-ring/50 flex h-9 w-full min-w-0 max-w-full rounded-md border bg-background px-3 text-sm shadow-xs outline-none focus-visible:ring-[3px] disabled:cursor-not-allowed disabled:opacity-50";

export default function SignUpPage() {
  const router = useRouter();
  const { taxonomy, actions } = useStudentStore();

  const [departments, setDepartments] = useState<DepartmentOption[]>(taxonomy.departments);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [username, setUsername] = useState("");
  const [rollNumber, setRollNumber] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [departmentCode, setDepartmentCode] = useState("");
  const [studyYear, setStudyYear] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [fieldErrors, setFieldErrors] = useState<SignUpFieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pendingMessage, setPendingMessage] = useState<string | null>(null);
  const [verificationEmail, setVerificationEmail] = useState<string | null>(null);
  const [resendingVerification, setResendingVerification] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [googleSubmitting, setGoogleSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/departments")
      .then((res) => res.json())
      .then((data: { departments?: DepartmentOption[] }) => {
        if (active && Array.isArray(data.departments) && data.departments.length > 0) {
          setDepartments(data.departments);
        }
      })
      .catch(() => {
        // Keep store fallback departments
      });
    return () => {
      active = false;
    };
  }, []);

  const passwordReqs = getPasswordRequirements(password);

  const clearFieldError = (key: keyof SignUpFieldErrors) => {
    if (fieldErrors[key]) {
      setFieldErrors((prev) => ({ ...prev, [key]: undefined }));
    }
  };

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || googleSubmitting) return;

    setFormError(null);
    setPendingMessage(null);

    const formValues = {
      firstName,
      lastName,
      fullName: joinNameParts(firstName, lastName),
      username,
      rollNumber,
      email,
      phone,
      departmentCode,
      studyYear,
      password,
      confirmPassword,
    };

    const errors = validateSignUpInput(formValues);
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      toast.error("Please fix the highlighted registration fields.");
      return;
    }

    setSubmitting(true);
    try {
      const result = await authService.registerStudentAccount({
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        fullName: joinNameParts(firstName, lastName),
        username: username.trim().toLowerCase(),
        rollNumber: rollNumber.trim().toUpperCase(),
        email: email.trim().toLowerCase(),
        phone: phone.trim(),
        departmentCode,
        studyYear: Number(studyYear),
        password,
      });

      if (result.status === "success") {
        await actions.refreshPortalData();
        toast.success("Account created successfully.");
        router.push(result.redirectTo);
        return;
      }

      if (result.status === "verification_required") {
        setVerificationEmail(email.trim().toLowerCase());
        setPendingMessage(result.message);
        toast.success("Account created! Verify your @svce.edu.in email to continue.");
        return;
      }

      if (result.status === "pending_backend") {
        setPendingMessage(result.message);
        toast.info("Supabase registration requires .env.local configuration.");
        return;
      }

      setFormError(result.message || "Unable to create account right now.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleSignUp = async () => {
    if (submitting || googleSubmitting) return;
    setFormError(null);
    setPendingMessage(null);
    setGoogleSubmitting(true);

    try {
      const result = await authService.signInWithGoogle("signup");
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
        toast.info("Google OAuth onboarding integration is pending.");
        return;
      }
      setFormError(result.message);
    } finally {
      setGoogleSubmitting(false);
    }
  };

  const handleResendVerification = async () => {
    if (!verificationEmail || resendingVerification) return;
    setResendingVerification(true);
    setFormError(null);
    try {
      const res = await fetch("/api/auth/resend-verification", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: verificationEmail }),
      });
      const data = (await res.json().catch(() => null)) as
        | { status?: string; message?: string }
        | null;
      if (!res.ok || data?.status === "error") {
        toast.error(data?.message ?? "Unable to resend verification email.");
        return;
      }
      setPendingMessage(
        data?.message ?? `Verification email re-sent to ${verificationEmail}.`,
      );
      toast.success("Verification email sent!");
    } catch {
      toast.error("Network error while resending verification email.");
    } finally {
      setResendingVerification(false);
    }
  };

  if (verificationEmail) {
    return (
      <AuthCardShell
        title="Verify Your Email"
        subtitle="Confirm your official SVCE email to activate your Build-X account."
        maxWidthClass="max-w-lg"
      >
        <div className="bg-muted/30 grid justify-items-center gap-3 rounded-xl border p-6 text-center">
          <div className="bg-accent-brand/10 text-accent-brand flex size-14 items-center justify-center rounded-full">
            <MailCheck className="size-7" aria-hidden />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-base font-semibold">Check your SVCE inbox</h2>
            <p className="text-muted-foreground text-sm leading-relaxed">
              We sent a verification link to{" "}
              <span className="text-foreground font-semibold">{verificationEmail}</span>. Click the
              link in that email to verify your account and sign in to Build-X.
            </p>
          </div>
          {pendingMessage ? (
            <p className="text-muted-foreground text-xs">{pendingMessage}</p>
          ) : null}
        </div>

        <div className="grid gap-2.5 sm:grid-cols-2">
          <Button
            type="button"
            variant="outline"
            disabled={resendingVerification}
            onClick={() => void handleResendVerification()}
            className="w-full"
          >
            {resendingVerification ? (
              <Loader2 className="size-4 animate-spin" aria-hidden />
            ) : (
              <RefreshCw className="size-4" aria-hidden />
            )}
            Resend Verification
          </Button>
          <Button asChild className="bg-accent-brand hover:bg-accent-brand/90 w-full text-white">
            <Link href="/login">Go to Login</Link>
          </Button>
        </div>

        <p className="text-muted-foreground text-center text-xs">
          Entered the wrong email?{" "}
          <button
            type="button"
            onClick={() => {
              setVerificationEmail(null);
              setPendingMessage(null);
            }}
            className="text-accent-brand font-semibold hover:underline"
          >
            Edit registration details
          </button>
        </p>
      </AuthCardShell>
    );
  }

  return (
    <AuthCardShell
      title="Welcome to BuildX"
      subtitle="Create your student account."
      maxWidthClass="max-w-xl"
    >
      {formError ? (
        <div
          role="alert"
          className="border-danger/40 bg-danger/10 text-danger rounded-lg border px-3.5 py-2.5 text-xs font-medium"
        >
          {formError}
        </div>
      ) : null}

      {pendingMessage ? <PendingBackendNotice message={pendingMessage} /> : null}

      <form onSubmit={handleSignUp} className="grid gap-4" noValidate>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField
            label="First Name"
            htmlFor="signup-firstname"
            required
            error={fieldErrors.firstName}
          >
            <Input
              id="signup-firstname"
              type="text"
              autoComplete="given-name"
              placeholder="Enter your first name"
              value={firstName}
              onChange={(e) => {
                setFirstName(e.target.value);
                clearFieldError("firstName");
              }}
              required
            />
          </FormField>

          <FormField
            label="Last Name"
            htmlFor="signup-lastname"
            required
            error={fieldErrors.lastName}
          >
            <Input
              id="signup-lastname"
              type="text"
              autoComplete="family-name"
              placeholder="Enter your last name"
              value={lastName}
              onChange={(e) => {
                setLastName(e.target.value);
                clearFieldError("lastName");
              }}
              required
            />
          </FormField>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <FormField
            label="Roll Number"
            htmlFor="signup-roll"
            required
            error={fieldErrors.rollNumber}
          >
            <Input
              id="signup-roll"
              type="text"
              placeholder="e.g. 22B81A6601"
              value={rollNumber}
              onChange={(e) => {
                setRollNumber(e.target.value);
                clearFieldError("rollNumber");
              }}
              required
            />
          </FormField>

          <FormField
            label="Username"
            htmlFor="signup-username"
            required
            error={fieldErrors.username}
          >
            <Input
              id="signup-username"
              type="text"
              autoComplete="username"
              placeholder="Choose a username"
              value={username}
              onChange={(e) => {
                setUsername(e.target.value);
                clearFieldError("username");
              }}
              required
            />
          </FormField>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <FormField
            label="College Email"
            htmlFor="signup-email"
            required
            error={fieldErrors.email}
          >
            <Input
              id="signup-email"
              type="email"
              autoComplete="email"
              placeholder={`student@${AUTH_CONFIG.allowedEmailDomain}`}
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                clearFieldError("email");
              }}
              required
            />
          </FormField>

          <FormField
            label="Contact Number"
            htmlFor="signup-phone"
            required
            error={fieldErrors.phone}
          >
            <Input
              id="signup-phone"
              type="tel"
              autoComplete="tel"
              placeholder="e.g. +91 9876543210"
              value={phone}
              onChange={(e) => {
                setPhone(e.target.value);
                clearFieldError("phone");
              }}
              required
            />
          </FormField>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <FormField
            label="Branch"
            htmlFor="signup-branch"
            required
            error={fieldErrors.departmentCode}
          >
            <select
              id="signup-branch"
              className={selectClass}
              value={departmentCode}
              onChange={(e) => {
                setDepartmentCode(e.target.value);
                clearFieldError("departmentCode");
              }}
              required
            >
              <option value="">Select your branch</option>
              {departments.map((dept) => (
                <option key={dept.id} value={dept.code}>
                  {dept.code} — {dept.name}
                </option>
              ))}
            </select>
          </FormField>

          <FormField
            label="Year"
            htmlFor="signup-year"
            required
            error={fieldErrors.studyYear}
          >
            <select
              id="signup-year"
              className={selectClass}
              value={studyYear}
              onChange={(e) => {
                setStudyYear(e.target.value);
                clearFieldError("studyYear");
              }}
              required
            >
              <option value="">Select your study year</option>
              {STUDY_YEAR_OPTIONS.map((yr) => (
                <option key={yr.value} value={String(yr.value)}>
                  {yr.label}
                </option>
              ))}
            </select>
          </FormField>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <FormField
            label="Password"
            htmlFor="signup-password"
            required
            error={fieldErrors.password}
          >
            <div className="relative">
              <Input
                id="signup-password"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                placeholder="Create a password"
                className="pr-10"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  clearFieldError("password");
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

          <FormField
            label="Re-enter Password"
            htmlFor="signup-confirm-password"
            required
            error={fieldErrors.confirmPassword}
          >
            <div className="relative">
              <Input
                id="signup-confirm-password"
                type={showConfirmPassword ? "text" : "password"}
                autoComplete="new-password"
                placeholder="Re-enter your password"
                className="pr-10"
                value={confirmPassword}
                onChange={(e) => {
                  setConfirmPassword(e.target.value);
                  clearFieldError("confirmPassword");
                }}
                required
              />
              <button
                type="button"
                aria-label={
                  showConfirmPassword ? "Hide confirm password" : "Show confirm password"
                }
                aria-pressed={showConfirmPassword}
                onClick={() => setShowConfirmPassword((prev) => !prev)}
                className="text-muted-foreground hover:text-foreground absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-1"
              >
                {showConfirmPassword ? (
                  <EyeOff className="size-4" aria-hidden />
                ) : (
                  <Eye className="size-4" aria-hidden />
                )}
              </button>
            </div>
          </FormField>
        </div>

        {/* Password requirements */}
        <ul
          aria-label="Password requirements"
          className="bg-muted/40 grid gap-1.5 rounded-lg border px-3.5 py-2.5 text-xs sm:grid-cols-2"
        >
          {passwordReqs.map((req) => (
            <li
              key={req.id}
              className={cn(
                "flex items-center gap-1.5",
                req.met ? "text-success font-medium" : "text-muted-foreground",
              )}
            >
              {req.met ? (
                <CheckCircle2 className="size-3.5 shrink-0" aria-hidden />
              ) : (
                <Circle className="size-3.5 shrink-0" aria-hidden />
              )}
              <span>{req.label}</span>
            </li>
          ))}
        </ul>

        <Button
          type="submit"
          disabled={submitting || googleSubmitting}
          className="bg-accent-brand hover:bg-accent-brand/90 w-full text-white"
        >
          {submitting ? (
            <>
              <Loader2 className="size-4 animate-spin" aria-hidden /> Creating Account...
            </>
          ) : (
            <>
              <UserPlus className="size-4" aria-hidden /> Create Account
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
          onClick={handleGoogleSignUp}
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
        Already have an account?{" "}
        <Link href="/login" className="text-accent-brand font-semibold hover:underline">
          Login
        </Link>
      </p>
    </AuthCardShell>
  );
}
