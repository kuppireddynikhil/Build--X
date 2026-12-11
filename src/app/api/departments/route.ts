import { NextResponse } from "next/server";
import { DEPARTMENTS } from "@/lib/seed-data";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export async function GET() {
  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return NextResponse.json({ departments: DEPARTMENTS, source: "fallback" });
  }

  const { data, error } = await supabase
    .from("departments")
    .select("id, code, name")
    .order("code", { ascending: true });

  if (error || !data || data.length === 0) {
    return NextResponse.json({ departments: DEPARTMENTS, source: "fallback" });
  }

  return NextResponse.json({ departments: data, source: "supabase" });
}
