import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";

export async function GET() {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { departments: [], source: "error", error: "Supabase is not configured in .env.local." },
      { status: 503 },
    );
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return NextResponse.json(
      { departments: [], source: "error", error: "Supabase client could not be initialized." },
      { status: 503 },
    );
  }

  const { data, error } = await supabase
    .from("departments")
    .select("id, code, name")
    .order("code", { ascending: true });

  if (error) {
    return NextResponse.json(
      { departments: [], source: "error", error: error.message },
      { status: 500 },
    );
  }

  return NextResponse.json({ departments: data ?? [], source: "supabase" });
}
