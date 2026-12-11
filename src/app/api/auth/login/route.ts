import { NextResponse } from "next/server";
import { isAllowedCollegeEmail, normalizeEmail, validateLoginInput } from "@/lib/auth-config";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createAdminSupabaseClient, createServerSupabaseClient } from "@/lib/supabase/server";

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

    // Server-side-only username -> email resolution (never exposed to browser)
    const { data: profileRow, error: lookupError } = await admin
      .from("profiles")
      .select("email, role")
      .ilike("username", identifier)
      .maybeSingle();

    if (lookupError || !profileRow?.email) {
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

    targetEmail = profileRow.email;
  }

  const { data: signInData, error: signInError } = await supabase.auth.signInWithPassword({
    email: targetEmail,
    password,
  });

  if (signInError || !signInData.session) {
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
