import { NextResponse } from "next/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createAdminSupabaseClient, createServerSupabaseClient } from "@/lib/supabase/server";
import { isValidEmailLookupPrefix } from "@/lib/utils";

function escapeIlikePattern(value: string): string {
  return value.replace(/[\\%_]/g, "\\$&");
}

export async function GET(request: Request) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { ok: false, error: "Supabase is not configured.", members: [] },
      { status: 503 },
    );
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return NextResponse.json(
      { ok: false, error: "Supabase client unavailable.", members: [] },
      { status: 503 },
    );
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json(
      { ok: false, error: "Authentication required.", members: [] },
      { status: 401 },
    );
  }

  const { searchParams } = new URL(request.url);
  const rawQuery = (searchParams.get("email") ?? "").trim().toLowerCase();

  // Require year + branch (e.g. 2024csm, 2024csm.r1) or email with '@' / dotted prefix
  if (!isValidEmailLookupPrefix(rawQuery)) {
    return NextResponse.json({
      ok: true,
      requiresBranchOrEmail: true,
      members: [],
    });
  }

  const escaped = escapeIlikePattern(rawQuery);
  const runLookup = (client: NonNullable<ReturnType<typeof createAdminSupabaseClient>> | typeof supabase) =>
    client
      .from("profiles")
      .select("id, full_name, roll_number, username, email, department_code, avatar_url, role")
      .ilike("email", `${escaped}%`)
      .neq("id", user.id)
      .order("email", { ascending: true })
      .limit(500);

  const adminClient = createAdminSupabaseClient();
  let { data, error } = adminClient ? await runLookup(adminClient) : await runLookup(supabase);

  // If the service-role client failed (e.g. misconfigured key), fall back to the authenticated SSR client
  if (error && adminClient) {
    ({ data, error } = await runLookup(supabase));
  }

  if (error) {
    return NextResponse.json(
      { ok: false, error: error.message, members: [] },
      { status: 500 },
    );
  }

  const members = (data ?? [])
    .filter((row) => Boolean(row.email && row.full_name))
    .map((row) => ({
      id: row.id as string,
      fullName: row.full_name as string,
      rollNumber: (row.roll_number as string | null) ?? "",
      username: (row.username as string | null) ?? "",
      email: row.email as string,
      departmentCode: (row.department_code as string | null) ?? null,
      avatarUrl: (row.avatar_url as string | null) ?? null,
    }))
    .sort((a, b) => a.email.localeCompare(b.email, undefined, { numeric: true, sensitivity: "base" }));

  return NextResponse.json({
    ok: true,
    requiresBranchOrEmail: false,
    members,
  });
}
