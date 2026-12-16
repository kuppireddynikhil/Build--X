/**
 * Centralized authentication configuration, @svce.edu.in domain policy,
 * validation helpers, and integration-ready auth service contracts.
 *
 * NOTE: The Build--X standalone frontend (`frontend-part`) does not yet have
 * Supabase Auth / OAuth / Edge Functions wired up. All auth actions go through
 * `AuthServiceAdapter` so the backend team can connect Supabase Auth without
 * rewriting UI components.
 */

import { createBrowserSupabaseClient } from "./supabase/client";

export const AUTH_CONFIG = {
  allowedEmailDomain: "svce.edu.in",
  legacySeedEmailDomain: "svce.ac.in",
  googleHostedDomainHint: "svce.edu.in",
  passwordMinLength: 8,
} as const;

export const STUDY_YEAR_OPTIONS = [
  { value: 1, label: "1st Year" },
  { value: 2, label: "2nd Year" },
  { value: 3, label: "3rd Year" },
  { value: 4, label: "4th Year" },
] as const;

export const DOMAIN_ERROR_MESSAGE =
  "Please use your official SVCE college email address ending in @svce.edu.in.";

export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

/**
 * Strictly validates that an email address is syntactically valid and belongs
 * to the exact `svce.edu.in` domain (rejects subdomains, lookalikes, and
 * personal email providers).
 */
export function isAllowedCollegeEmail(raw: string): boolean {
  const email = normalizeEmail(raw);
  const parts = email.split("@");
  if (parts.length !== 2) return false;
  const [localPart, domain] = parts;
  if (!localPart || !domain) return false;
  if (!/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+$/i.test(localPart)) return false;
  return domain === AUTH_CONFIG.allowedEmailDomain;
}

export function validateUsername(raw: string): string | null {
  const value = raw.trim();
  if (!value) return "Username is required.";
  if (value.length < 3) return "Username must be at least 3 characters.";
  if (value.length > 30) return "Username must be 30 characters or fewer.";
  if (!/^[a-zA-Z0-9._-]+$/.test(value)) {
    return "Username may only contain letters, numbers, dots, underscores, or hyphens.";
  }
  return null;
}

export function validateFullName(raw: string): string | null {
  const value = raw.trim();
  if (!value) return "Full name is required.";
  if (value.length < 2) return "Full name must be at least 2 characters.";
  if (value.length > 100) return "Full name must be 100 characters or fewer.";
  return null;
}

export function validateRollNumber(raw: string): string | null {
  const value = raw.trim();
  if (!value) return "Roll number is required.";
  if (value.length < 3 || value.length > 24) {
    return "Roll number must be between 3 and 24 characters.";
  }
  if (!/^[a-zA-Z0-9-]+$/.test(value)) {
    return "Roll number may only contain letters, numbers, and hyphens.";
  }
  return null;
}

export function getPasswordRequirements(password: string) {
  return [
    {
      id: "length",
      label: `At least ${AUTH_CONFIG.passwordMinLength} characters`,
      met: password.length >= AUTH_CONFIG.passwordMinLength,
    },
    {
      id: "upper",
      label: "One uppercase letter (A–Z)",
      met: /[A-Z]/.test(password),
    },
    {
      id: "lower",
      label: "One lowercase letter (a–z)",
      met: /[a-z]/.test(password),
    },
    {
      id: "number",
      label: "One number (0–9)",
      met: /\d/.test(password),
    },
  ];
}

export function validatePassword(password: string): string | null {
  if (!password) return "Password is required.";
  if (password.length < AUTH_CONFIG.passwordMinLength) {
    return `Password must be at least ${AUTH_CONFIG.passwordMinLength} characters.`;
  }
  const reqs = getPasswordRequirements(password);
  const failed = reqs.find((r) => !r.met);
  if (failed) return `Password requirement not met: ${failed.label.toLowerCase()}.`;
  return null;
}

export type LoginFieldErrors = Partial<Record<"username" | "password", string>>;

export function validateLoginIdentifier(raw: string): string | null {
  const value = raw.trim();
  if (!value) return "Username or college email is required.";
  if (value.includes("@")) {
    if (!isAllowedCollegeEmail(value)) {
      return DOMAIN_ERROR_MESSAGE;
    }
    return null;
  }
  return validateUsername(value);
}

export function validateLoginInput(input: {
  username: string;
  password: string;
}): LoginFieldErrors {
  const errors: LoginFieldErrors = {};
  const idErr = validateLoginIdentifier(input.username);
  if (idErr) errors.username = idErr;
  if (!input.password) errors.password = "Password is required.";
  return errors;
}

export type SignUpInput = {
  fullName: string;
  username: string;
  rollNumber: string;
  email: string;
  departmentCode: string;
  studyYear: string;
  password: string;
  confirmPassword: string;
};

export type SignUpFieldErrors = Partial<Record<keyof SignUpInput, string>>;

export function validateSignUpInput(input: SignUpInput): SignUpFieldErrors {
  const errors: SignUpFieldErrors = {};

  const fullNameErr = validateFullName(input.fullName);
  if (fullNameErr) errors.fullName = fullNameErr;

  const usernameErr = validateUsername(input.username);
  if (usernameErr) errors.username = usernameErr;

  const rollErr = validateRollNumber(input.rollNumber);
  if (rollErr) errors.rollNumber = rollErr;

  const trimmedEmail = input.email.trim();
  if (!trimmedEmail) {
    errors.email = "College email is required.";
  } else if (!isAllowedCollegeEmail(trimmedEmail)) {
    errors.email = DOMAIN_ERROR_MESSAGE;
  }

  if (!input.departmentCode.trim()) {
    errors.departmentCode = "Please select your branch.";
  }

  const parsedYear = Number(input.studyYear);
  if (!input.studyYear || ![1, 2, 3, 4].includes(parsedYear)) {
    errors.studyYear = "Please select your current study year.";
  }

  const pwErr = validatePassword(input.password);
  if (pwErr) errors.password = pwErr;

  if (!input.confirmPassword) {
    errors.confirmPassword = "Please re-enter your password.";
  } else if (input.password !== input.confirmPassword) {
    errors.confirmPassword = "Passwords do not match.";
  }

  return errors;
}

export type AuthActionResult =
  | { status: "success"; redirectTo: string; message?: string }
  | { status: "verification_required"; message: string; email?: string }
  | { status: "pending_backend"; message: string }
  | { status: "error"; message: string };

export interface AuthServiceAdapter {
  loginWithUsernamePassword(payload: {
    username: string;
    password: string;
  }): Promise<AuthActionResult>;
  signInWithGoogle(intent: "login" | "signup"): Promise<AuthActionResult>;
  requestPasswordReset(collegeEmail: string): Promise<AuthActionResult>;
  registerStudentAccount(payload: {
    fullName: string;
    username: string;
    rollNumber: string;
    email: string;
    departmentCode: string;
    studyYear: number;
    password: string;
  }): Promise<AuthActionResult>;
}

/**
 * Live Supabase Auth adapter backed by Next.js server routes & Supabase SSR.
 * When Supabase environment variables are absent in `.env.local`, server routes
 * return `{ status: "pending_backend" }` without faking a session.
 */
export const authService: AuthServiceAdapter = {
  async loginWithUsernamePassword(payload) {
    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    return (await res.json()) as AuthActionResult;
  },

  async signInWithGoogle() {
    const supabase = createBrowserSupabaseClient();
    if (!supabase) {
      return {
        status: "pending_backend",
        message:
          "Google OAuth (@svce.edu.in) requires NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY in .env.local plus Google provider setup in Supabase.",
      };
    }

    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: `${window.location.origin}/api/auth/callback`,
        queryParams: {
          hd: AUTH_CONFIG.googleHostedDomainHint,
        },
      },
    });

    if (error || !data.url) {
      return {
        status: "error",
        message: error?.message || "Unable to initiate Google sign-in.",
      };
    }

    return { status: "success", redirectTo: data.url };
  },

  async requestPasswordReset(collegeEmail) {
    const res = await fetch("/api/auth/forgot-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: collegeEmail }),
    });
    return (await res.json()) as AuthActionResult;
  },

  async registerStudentAccount(payload) {
    const res = await fetch("/api/auth/signup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    return (await res.json()) as AuthActionResult;
  },
};

export const pendingBackendAuthService = authService;
