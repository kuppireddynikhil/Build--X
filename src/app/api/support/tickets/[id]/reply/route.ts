import { NextResponse } from "next/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { sanitizePlainText, validateReplyMessage } from "@/lib/support-validation";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { ok: false, error: "Supabase is not configured." },
      { status: 503 },
    );
  }

  const { id: ticketId } = await context.params;
  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return NextResponse.json({ ok: false, error: "Supabase unavailable." }, { status: 503 });
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json({ ok: false, error: "Authentication required." }, { status: 401 });
  }

  let body: { body?: string };
  try {
    body = (await request.json()) as { body?: string };
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid request payload." }, { status: 400 });
  }

  const rawBody = body.body ?? "";
  const validationErr = validateReplyMessage(rawBody);
  if (validationErr) {
    return NextResponse.json({ ok: false, error: validationErr }, { status: 400 });
  }

  const [{ data: ticket }, { data: profile }] = await Promise.all([
    supabase
      .from("support_tickets")
      .select("id, student_id, status")
      .eq("id", ticketId)
      .maybeSingle(),
    supabase.from("profiles").select("full_name").eq("id", user.id).maybeSingle(),
  ]);

  if (!ticket || ticket.student_id !== user.id) {
    return NextResponse.json(
      { ok: false, error: "Support ticket not found or unauthorized." },
      { status: 404 },
    );
  }

  if (ticket.status === "closed") {
    return NextResponse.json(
      { ok: false, error: "This ticket is closed and no longer accepts replies." },
      { status: 400 },
    );
  }

  const cleanBody = sanitizePlainText(rawBody.trim());
  const { data: inserted, error: insertError } = await supabase
    .from("ticket_messages")
    .insert({
      ticket_id: ticketId,
      author_id: user.id,
      author_name: profile?.full_name ?? "Student",
      author_role: "student",
      body: cleanBody,
      is_internal: false,
    })
    .select("*")
    .single();

  if (insertError || !inserted) {
    return NextResponse.json(
      { ok: false, error: insertError?.message ?? "Failed to send reply." },
      { status: 400 },
    );
  }

  await supabase
    .from("support_tickets")
    .update({ updated_at: inserted.created_at, unread_admin_reply_count: 0 })
    .eq("id", ticketId);

  return NextResponse.json({ ok: true, message: inserted }, { status: 201 });
}
