import { NextResponse } from "next/server";
import { isAllowedCollegeEmail, normalizeEmail, validateLoginInput } from "@/lib/auth-config";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createAdminSupabaseClient, createServerSupabaseClient } from "@/lib/supabase/server";

function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, "\\$&");
}

function isPermissionDeniedError(
  error: { code?: string; message?: string } | null | undefined,
): boolean {
  if (!error) return false;
  return (
    error.code === "42501" ||
    (error.message?.toLowerCase().includes("permission denied") ?? false)
  );
}

export async function POST(request: Request) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      {
        status: "pending_backend",
        message:
          "Supabase environment variables (NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY or NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) are not configured in .env.local.",
      },
      { status: 503 },
    );
  }

  let body: { username?: string; identifier?: string; password?: string };
  try {
    body = (await request.json()) as {
      username?: string;
      identifier?: string;
      password?: string;
    };
  } catch {
    return NextResponse.json(
      { status: "error", message: "Invalid request payload." },
      { status: 400 },
    );
  }

  const identifier = (body.identifier ?? body.username ?? "").trim();
  const password = body.password ?? "";

  const errors = validateLoginInput({ username: identifier, password });
  if (Object.keys(errors).length > 0) {
    return NextResponse.json(
      { status: "error", message: Object.values(errors)[0] ?? "Invalid credentials." },
      { status: 400 },
    );
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return NextResponse.json(
      {
        status: "pending_backend",
        message: "Supabase SSR client unavailable.",
      },
      { status: 503 },
    );
  }

  let targetEmail = "";

  if (identifier.includes("@")) {
    const normalized = normalizeEmail(identifier);
    if (!isAllowedCollegeEmail(normalized)) {
      return NextResponse.json(
        { status: "error", message: "Invalid username/email or password." },
        { status: 401 },
      );
    }
    targetEmail = normalized;
  } else {
    const admin = createAdminSupabaseClient();
    if (!admin) {
      return NextResponse.json(
        {
          status: "pending_backend",
          message:
            "Server-side SUPABASE_SERVICE_ROLE_KEY is required in .env.local to log in by username (or log in with your @svce.edu.in email).",
        },
        { status: 503 },
      );
    }

    const escapedIdentifier = escapeLikePattern(identifier);

    // Server-side-only username -> email resolution (never exposed to browser)
    const { data: usernameMatches, error: lookupError } = await admin
      .from("profiles")
      .select("email, role")
      .ilike("username", escapedIdentifier)
      .limit(2);

    if (isPermissionDeniedError(lookupError)) {
      return NextResponse.json(
        {
          status: "error",
          message:
            "Database permission denied while looking up username. Run supabase/migrations/20261215000001_grant_service_role_and_profile_signup.sql in Supabase SQL Editor, or log in with your @svce.edu.in email.",
        },
        { status: 500 },
      );
    }

    if (lookupError) {
      return NextResponse.json(
        {
          status: "error",
          message: "Unable to verify username right now. Please try again or sign in with your @svce.edu.in email.",
        },
        { status: 500 },
      );
    }

    let profileRow = usernameMatches?.length === 1 ? usernameMatches[0] : null;

    // Fallback: allow students to sign in using their exact roll number
    if (!profileRow) {
      const { data: rollMatches, error: rollError } = await admin
        .from("profiles")
        .select("email, role")
        .ilike("roll_number", escapedIdentifier)
        .limit(2);

      if (isPermissionDeniedError(rollError)) {
        return NextResponse.json(
          {
            status: "error",
            message:
              "Database permission denied while looking up profile. Run supabase/migrations/20261215000001_grant_service_role_and_profile_signup.sql in Supabase SQL Editor.",
          },
          { status: 500 },
        );
      }

      if (!rollError && rollMatches?.length === 1) {
        profileRow = rollMatches[0];
      }
    }

    if (!profileRow?.email) {
      return NextResponse.json(
        { status: "error", message: "Invalid username/email or password." },
        { status: 401 },
      );
    }

    if (profileRow.role === "student" && !isAllowedCollegeEmail(profileRow.email)) {
      return NextResponse.json(
        { status: "error", message: "Invalid username/email or password." },
        { status: 401 },
      );
    }

    targetEmail = normalizeEmail(profileRow.email);
  }

  const { data: signInData, error: signInError } = await supabase.auth.signInWithPassword({
    email: targetEmail,
    password,
  });

  if (signInError || !signInData.session) {
    const errorCode = (signInError as { code?: string } | null)?.code;
    const errorStatus = (signInError as { status?: number } | null)?.status ?? 401;
    const errorMsg = signInError?.message ?? "";

    if (errorCode === "email_not_confirmed" || /email not confirmed/i.test(errorMsg)) {
      return NextResponse.json(
        {
          status: "verification_required",
          email: targetEmail,
          message:
            "Your @svce.edu.in email has not been verified yet. Please click the verification link in your inbox before logging in.",
        },
        { status: 403 },
      );
    }

    if (errorStatus >= 500) {
      return NextResponse.json(
        {
          status: "error",
          message: `Authentication service error: ${errorMsg || "Unexpected Supabase Auth failure."}`,
        },
        { status: 500 },
      );
    }

    return NextResponse.json(
      { status: "error", message: "Invalid username/email or password." },
      { status: 401 },
    );
  }

  return NextResponse.json({
    status: "success",
    redirectTo: "/",
  });
}
