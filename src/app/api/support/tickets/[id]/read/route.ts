import { NextResponse } from "next/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ ok: true });
  }

  const { id: ticketId } = await context.params;
  const supabase = await createServerSupabaseClient();
  if (!supabase) return NextResponse.json({ ok: true });

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ ok: false }, { status: 401 });

  await supabase
    .from("support_tickets")
    .update({ unread_admin_reply_count: 0 })
    .eq("id", ticketId)
    .eq("student_id", user.id);

  return NextResponse.json({ ok: true });
}
