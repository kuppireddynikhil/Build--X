import { NextResponse } from "next/server";
import { DOMAIN_ERROR_MESSAGE, isAllowedCollegeEmail, normalizeEmail } from "@/lib/auth-config";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      {
        status: "pending_backend",
        message:
          "Password recovery email delivery requires Supabase credentials in .env.local.",
      },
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
  if (!email || !isAllowedCollegeEmail(email)) {
    return NextResponse.json({ status: "error", message: DOMAIN_ERROR_MESSAGE }, { status: 400 });
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return NextResponse.json(
      { status: "pending_backend", message: "Supabase client unavailable." },
      { status: 503 },
    );
  }

  const origin = new URL(request.url).origin;
  await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${origin}/login`,
  });

  // Always return a non-enumerating success response
  return NextResponse.json({
    status: "success",
    message:
      "If an eligible @svce.edu.in account exists for that email, recovery instructions have been sent.",
  });
}
