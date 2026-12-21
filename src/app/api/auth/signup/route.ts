import { NextResponse } from "next/server";
import {
  DOMAIN_ERROR_MESSAGE,
  isAllowedCollegeEmail,
  joinNameParts,
  normalizeEmail,
  splitFullName,
  validateSignUpInput,
} from "@/lib/auth-config";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createAdminSupabaseClient, createServerSupabaseClient } from "@/lib/supabase/server";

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
      {
        status: "pending_backend",
        message:
          "Supabase environment variables are not configured in .env.local. Account creation requires a connected Supabase project.",
      },
      { status: 503 },
    );
  }

  let body: {
    firstName?: string;
    lastName?: string;
    fullName?: string;
    username?: string;
    rollNumber?: string;
    email?: string;
    phone?: string;
    departmentCode?: string;
    studyYear?: number | string;
    password?: string;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ status: "error", message: "Invalid request payload." }, { status: 400 });
  }

  const splitFallback = splitFullName(body.fullName ?? "");
  const firstName = (body.firstName ?? splitFallback.firstName).trim();
  const lastName = (body.lastName ?? splitFallback.lastName).trim();
  const fullName = joinNameParts(firstName, lastName) || (body.fullName ?? "").trim();
  const username = (body.username ?? "").trim().toLowerCase();
  const rollNumber = (body.rollNumber ?? "").trim().toUpperCase();
  const email = normalizeEmail(body.email ?? "");
  const phone = (body.phone ?? "").trim();
  const departmentCode = (body.departmentCode ?? "").trim().toUpperCase();
  const studyYear = String(body.studyYear ?? "");
  const password = body.password ?? "";

  if (!isAllowedCollegeEmail(email)) {
    return NextResponse.json({ status: "error", message: DOMAIN_ERROR_MESSAGE }, { status: 400 });
  }

  const validationErrors = validateSignUpInput({
    firstName,
    lastName,
    fullName,
    username,
    rollNumber,
    email,
    phone,
    departmentCode,
    studyYear,
    password,
    confirmPassword: password,
  });

  if (Object.keys(validationErrors).length > 0) {
    return NextResponse.json(
      {
        status: "error",
        message: Object.values(validationErrors)[0] ?? "Please review your registration details.",
      },
      { status: 400 },
    );
  }

  const admin = createAdminSupabaseClient();
  const supabase = await createServerSupabaseClient();
  if (!admin || !supabase) {
    return NextResponse.json(
      {
        status: "pending_backend",
        message: "SUPABASE_SERVICE_ROLE_KEY is required in .env.local to complete registration.",
      },
      { status: 503 },
    );
  }

  // Verify selected department exists strictly in Supabase public.departments
  const { data: dept, error: deptError } = await supabase
    .from("departments")
    .select("code")
    .eq("code", departmentCode)
    .maybeSingle();

  if (deptError) {
    return NextResponse.json(
      { status: "error", message: `Department lookup failed: ${deptError.message}` },
      { status: 500 },
    );
  }

  if (!dept) {
    return NextResponse.json(
      { status: "error", message: "Selected branch/department does not exist in Supabase." },
      { status: 400 },
    );
  }

  // Check uniqueness of username, roll_number, email using parameterized filters
  const checkConflicts = async (client: typeof admin | typeof supabase) =>
    Promise.all([
      client.from("profiles").select("id").ilike("username", username).limit(1),
      client.from("profiles").select("id").ilike("roll_number", rollNumber).limit(1),
      client.from("profiles").select("id").ilike("email", email).limit(1),
    ]);

  let [uRes, rRes, eRes] = await checkConflicts(admin);
  if (
    uRes.error?.code === "42501" ||
    rRes.error?.code === "42501" ||
    eRes.error?.code === "42501" ||
    uRes.error?.message?.toLowerCase().includes("permission denied") ||
    rRes.error?.message?.toLowerCase().includes("permission denied") ||
    eRes.error?.message?.toLowerCase().includes("permission denied")
  ) {
    return NextResponse.json(
      {
        status: "error",
        message:
          "Database permission denied on profiles. Run supabase/migrations/20261215000001_grant_service_role_and_profile_signup.sql in your Supabase SQL Editor and try again.",
      },
      { status: 500 },
    );
  }
  if ((uRes.error || rRes.error || eRes.error) && supabase) {
    [uRes, rRes, eRes] = await checkConflicts(supabase);
  }

  if (uRes.data?.length || rRes.data?.length || eRes.data?.length) {
    return NextResponse.json(
      {
        status: "error",
        message: "An account with this username, roll number, or email already exists.",
      },
      { status: 409 },
    );
  }

  const origin = resolveAppOrigin(request);
  const parsedYear = Number(studyYear);
  const graduationYear = new Date().getFullYear() + Math.max(0, 4 - parsedYear);

  // Create Supabase Auth user with email verification redirect to /api/auth/callback
  const { data: signUpData, error: signUpError } = await supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: `${origin}/api/auth/callback`,
      data: {
        first_name: firstName,
        last_name: lastName,
        full_name: fullName,
        username,
        roll_number: rollNumber,
        phone,
        department_code: departmentCode,
        study_year: parsedYear,
      },
    },
  });

  if (signUpError || !signUpData.user) {
    return NextResponse.json(
      {
        status: "error",
        message: signUpError?.message || "Unable to create student account.",
      },
      { status: 400 },
    );
  }

  // When email confirmation is enabled, Supabase returns an empty identities array for existing emails
  if (Array.isArray(signUpData.user.identities) && signUpData.user.identities.length === 0) {
    return NextResponse.json(
      {
        status: "error",
        message: "An account with this college email is already registered. Please log in or use Forgot Password.",
      },
      { status: 409 },
    );
  }

  // Upsert student profile so it succeeds both with and without an auth.users trigger
  const profilePayload = {
    id: signUpData.user.id,
    first_name: firstName,
    last_name: lastName,
    full_name: fullName,
    username,
    roll_number: rollNumber,
    email,
    phone: phone || null,
    department_code: departmentCode,
    study_year: parsedYear,
    graduation_year: graduationYear,
    visibility: "campus" as const,
    open_to_collab: true,
    role: "student" as const,
  };

  let { error: profileError } = await admin
    .from("profiles")
    .upsert(profilePayload, { onConflict: "id" });

  // Graceful fallback if first_name/last_name columns have not been migrated on the DB yet
  if (
    profileError &&
    (profileError.message.toLowerCase().includes("first_name") ||
      profileError.message.toLowerCase().includes("last_name"))
  ) {
    const { first_name: _fn, last_name: _ln, ...legacyPayload } = profilePayload;
    ({ error: profileError } = await admin
      .from("profiles")
      .upsert(legacyPayload, { onConflict: "id" }));
  }

  // Fallback to authenticated user client if a session was created and admin failed
  if (profileError && signUpData.session) {
    ({ error: profileError } = await supabase
      .from("profiles")
      .upsert(profilePayload, { onConflict: "id" }));
    if (
      profileError &&
      (profileError.message.toLowerCase().includes("first_name") ||
        profileError.message.toLowerCase().includes("last_name"))
    ) {
      const { first_name: _fn, last_name: _ln, ...legacyPayload } = profilePayload;
      ({ error: profileError } = await supabase
        .from("profiles")
        .upsert(legacyPayload, { onConflict: "id" }));
    }
  }

  if (profileError) {
    await admin.auth.admin.deleteUser(signUpData.user.id).catch(() => null);
    const isDuplicate = profileError.code === "23505";
    const isPermissionDenied =
      profileError.code === "42501" ||
      profileError.message.toLowerCase().includes("permission denied");
    return NextResponse.json(
      {
        status: "error",
        message: isDuplicate
          ? "An account with this username, roll number, or email already exists."
          : isPermissionDenied
            ? "Database permission denied on profiles. Run the SQL grant migration (20261215000001_grant_service_role_and_profile_signup.sql) in your Supabase SQL Editor and try again."
            : `Could not initialize student profile: ${profileError.message}`,
      },
      { status: isDuplicate ? 409 : 500 },
    );
  }

  if (signUpData.session) {
    return NextResponse.json({
      status: "success",
      redirectTo: "/",
      message: "Account created and signed in.",
    });
  }

  return NextResponse.json({
    status: "verification_required",
    message: `We sent a verification link to ${email}. Please check your SVCE email inbox and click the link to verify your account before logging in.`,
  });
}
