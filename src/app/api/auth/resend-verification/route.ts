import { NextResponse } from "next/server";
import { DOMAIN_ERROR_MESSAGE, isAllowedCollegeEmail, normalizeEmail } from "@/lib/auth-config";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createServerSupabaseClient } from "@/lib/supabase/server";

function resolveAppOrigin(request: Request): string {
  const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const forwardedProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() || "https";
  if (forwardedHost) {
    return `${forwardedProto}://${forwardedHost}`;
  }
  return new URL(request.url).origin;
}

export async function POST(request: Request) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { status: "pending_backend", message: "Supabase is not configured." },
      { status: 503 },
    );
  }

  let body: { email?: string };
  try {
    body = (await request.json()) as { email?: string };
  } catch {
    return NextResponse.json({ status: "error", message: "Invalid request payload." }, { status: 400 });
  }

  const email = normalizeEmail(body.email ?? "");
  if (!isAllowedCollegeEmail(email)) {
    return NextResponse.json({ status: "error", message: DOMAIN_ERROR_MESSAGE }, { status: 400 });
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return NextResponse.json(
      { status: "pending_backend", message: "Supabase SSR client unavailable." },
      { status: 503 },
    );
  }

  const origin = resolveAppOrigin(request);
  const { error } = await supabase.auth.resend({
    type: "signup",
    email,
    options: {
      emailRedirectTo: `${origin}/api/auth/callback`,
    },
  });

  if (error) {
    return NextResponse.json(
      { status: "error", message: error.message || "Unable to resend verification email." },
      { status: 400 },
    );
  }

  return NextResponse.json({
    status: "verification_required",
    message: `Verification email re-sent to ${email}. Please check your inbox and spam folder.`,
  });
}
