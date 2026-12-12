import { NextResponse } from "next/server";
import {
  DOMAIN_ERROR_MESSAGE,
  isAllowedCollegeEmail,
  normalizeEmail,
  validateSignUpInput,
} from "@/lib/auth-config";
import { DEPARTMENTS } from "@/lib/seed-data";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createAdminSupabaseClient, createServerSupabaseClient } from "@/lib/supabase/server";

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
    fullName?: string;
    username?: string;
    rollNumber?: string;
    email?: string;
    departmentCode?: string;
    studyYear?: number | string;
    password?: string;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ status: "error", message: "Invalid request payload." }, { status: 400 });
  }

  const fullName = (body.fullName ?? "").trim();
  const username = (body.username ?? "").trim().toLowerCase();
  const rollNumber = (body.rollNumber ?? "").trim().toUpperCase();
  const email = normalizeEmail(body.email ?? "");
  const departmentCode = (body.departmentCode ?? "").trim().toUpperCase();
  const studyYear = String(body.studyYear ?? "");
  const password = body.password ?? "";

  if (!isAllowedCollegeEmail(email)) {
    return NextResponse.json({ status: "error", message: DOMAIN_ERROR_MESSAGE }, { status: 400 });
  }

  const validationErrors = validateSignUpInput({
    fullName,
    username,
    rollNumber,
    email,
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

  // Verify department exists (auto-seed valid institutional department if DB was not seeded yet)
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
    const knownDept = DEPARTMENTS.find((d) => d.code === departmentCode);
    if (!knownDept) {
      return NextResponse.json(
        { status: "error", message: "Selected branch/department does not exist." },
        { status: 400 },
      );
    }
    const { error: seedDeptErr } = await admin
      .from("departments")
      .upsert({ code: knownDept.code, name: knownDept.name }, { onConflict: "code" });
    if (seedDeptErr) {
      return NextResponse.json(
        {
          status: "error",
          message: `Could not verify branch in Supabase (${seedDeptErr.message}). Check SUPABASE_SERVICE_ROLE_KEY in .env.local.`,
        },
        { status: 500 },
      );
    }
  }

  // Check uniqueness of username, roll_number, email without exposing private info
  const { data: conflict } = await admin
    .from("profiles")
    .select("id")
    .or(`username.ilike.${username},roll_number.ilike.${rollNumber},email.ilike.${email}`)
    .limit(1);

  if (conflict && conflict.length > 0) {
    return NextResponse.json(
      {
        status: "error",
        message: "An account with this username, roll number, or email already exists.",
      },
      { status: 409 },
    );
  }

  // Create Supabase Auth user (verified email ownership handled via Supabase Auth settings)
  const { data: signUpData, error: signUpError } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: {
        full_name: fullName,
        username,
        roll_number: rollNumber,
        department_code: departmentCode,
        study_year: Number(studyYear),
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

  // Insert student profile with hardcoded 'student' role (never trust client role)
  const { error: profileError } = await admin.from("profiles").insert({
    id: signUpData.user.id,
    full_name: fullName,
    username,
    roll_number: rollNumber,
    email,
    department_code: departmentCode,
    study_year: Number(studyYear),
    role: "student",
  });

  if (profileError) {
    await admin.auth.admin.deleteUser(signUpData.user.id);
    return NextResponse.json(
      { status: "error", message: "Could not initialize student profile. Please try again." },
      { status: 500 },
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
    message:
      "Account created! Please verify your @svce.edu.in email address from your inbox before logging in.",
  });
}
