import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { isAllowedCollegeEmail } from "@/lib/auth-config";
import { createAdminSupabaseClient, createServerSupabaseClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const otpType = searchParams.get("type") as EmailOtpType | null;

  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return NextResponse.redirect(`${origin}/login?error=supabase_not_configured`);
  }

  let verifiedUser: { id: string; email?: string | null } | null = null;

  if (code) {
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (error || !data.user) {
      return NextResponse.redirect(`${origin}/login?error=oauth_failed`);
    }
    verifiedUser = data.user;
  } else if (tokenHash && otpType) {
    const { data, error } = await supabase.auth.verifyOtp({
      type: otpType,
      token_hash: tokenHash,
    });
    if (error || !data.user) {
      return NextResponse.redirect(`${origin}/login?error=verification_failed`);
    }
    verifiedUser = data.user;
  } else {
    return NextResponse.redirect(`${origin}/login?error=oauth_missing_code`);
  }

  const email = verifiedUser.email ?? "";
  if (!isAllowedCollegeEmail(email)) {
    await supabase.auth.signOut();
    return NextResponse.redirect(`${origin}/login?error=unauthorized_domain`);
  }

  const admin = createAdminSupabaseClient();
  if (admin) {
    const { data: profile } = await admin
      .from("profiles")
      .select("id")
      .eq("id", verifiedUser.id)
      .maybeSingle();

    if (!profile) {
      await supabase.auth.signOut();
      return NextResponse.redirect(`${origin}/signup?error=complete_onboarding`);
    }
  }

  return NextResponse.redirect(`${origin}/`);
}
