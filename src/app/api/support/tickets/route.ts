import { NextResponse } from "next/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { notifyUserAndAdmins } from "@/lib/supabase/notifications";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import {
  MAX_SCREENSHOT_BYTES,
  MAX_TICKET_SCREENSHOTS,
  sanitizePlainText,
  validateScreenshotFile,
  validateTicketSubmissionInput,
} from "@/lib/support-validation";
import type {
  SupportTicketAttachment,
  SupportTicketCategory,
  SupportTicketPriority,
  SupportTicketType,
} from "@/lib/types";

export async function POST(request: Request) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { ok: false, error: "Supabase is not configured in .env.local." },
      { status: 503 },
    );
  }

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

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid multipart form data." }, { status: 400 });
  }

  const rawPayload = formData.get("payload");
  if (typeof rawPayload !== "string") {
    return NextResponse.json({ ok: false, error: "Missing ticket payload." }, { status: 400 });
  }

  let parsed: {
    type: SupportTicketType;
    category: SupportTicketCategory;
    priority: SupportTicketPriority;
    departmentCode: string;
    contactNumber: string;
    isProjectRelated: boolean;
    projectId: string | null;
    subject: string;
    description: string;
  };
  try {
    parsed = JSON.parse(rawPayload);
  } catch {
    return NextResponse.json({ ok: false, error: "Malformed ticket payload." }, { status: 400 });
  }

  const [{ data: deptRows }, { data: studentProfile }] = await Promise.all([
    supabase.from("departments").select("code"),
    supabase.from("profiles").select("full_name").eq("id", user.id).maybeSingle(),
  ]);
  const validDepts = (deptRows ?? []).map((d) => d.code);

  const files = formData
    .getAll("screenshots")
    .filter((entry): entry is File => entry instanceof File);

  if (files.length > MAX_TICKET_SCREENSHOTS) {
    return NextResponse.json(
      { ok: false, error: `Maximum ${MAX_TICKET_SCREENSHOTS} screenshots allowed.` },
      { status: 400 },
    );
  }

  const validatedMeta: {
    file: File;
    mimeType: "image/png" | "image/jpeg" | "image/webp";
    storageKey: string;
  }[] = [];

  for (const file of files) {
    if (file.size > MAX_SCREENSHOT_BYTES) {
      return NextResponse.json(
        { ok: false, error: `"${file.name}" exceeds the 5 MB limit.` },
        { status: 400 },
      );
    }
    const check = await validateScreenshotFile(file);
    if (!check.ok) {
      return NextResponse.json({ ok: false, error: check.error }, { status: 400 });
    }
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-60);
    validatedMeta.push({
      file,
      mimeType: check.mimeType,
      storageKey: `${user.id}/${crypto.randomUUID()}-${safeName}`,
    });
  }

  const fieldErrors = validateTicketSubmissionInput(
    {
      ...parsed,
      projectId: parsed.isProjectRelated ? parsed.projectId : null,
      attachments: [],
    },
    validDepts.length ? validDepts : [parsed.departmentCode],
  );
  const firstError = Object.values(fieldErrors)[0];
  if (firstError) {
    return NextResponse.json({ ok: false, error: firstError }, { status: 400 });
  }

  // Upload validated screenshots to private Supabase Storage bucket
  const uploadedKeys: string[] = [];
  const attachmentRpcPayload: {
    storage_key: string;
    file_name: string;
    mime_type: string;
    size_bytes: number;
  }[] = [];

  for (const item of validatedMeta) {
    const buffer = Buffer.from(await item.file.arrayBuffer());
    const { error: uploadErr } = await supabase.storage
      .from("support-attachments")
      .upload(item.storageKey, buffer, {
        contentType: item.mimeType,
        upsert: false,
      });

    if (uploadErr) {
      if (uploadedKeys.length > 0) {
        await supabase.storage.from("support-attachments").remove(uploadedKeys);
      }
      return NextResponse.json(
        { ok: false, error: `Screenshot upload failed: ${uploadErr.message}` },
        { status: 500 },
      );
    }

    uploadedKeys.push(item.storageKey);
    attachmentRpcPayload.push({
      storage_key: item.storageKey,
      file_name: item.file.name,
      mime_type: item.mimeType,
      size_bytes: item.file.size,
    });
  }

  // Call concurrency-safe RPC enforcing the rolling 48-hour cooldown
  const { data: ticketRow, error: rpcError } = await supabase.rpc("create_help_support_ticket", {
    p_ticket_type: parsed.type,
    p_category: parsed.category,
    p_priority: parsed.priority,
    p_department_code: parsed.departmentCode,
    p_contact_number: parsed.contactNumber.trim(),
    p_project_id: parsed.isProjectRelated ? parsed.projectId : null,
    p_subject: sanitizePlainText(parsed.subject.trim()),
    p_description: sanitizePlainText(parsed.description.trim()),
    p_attachments: attachmentRpcPayload,
  });

  if (rpcError || !ticketRow) {
    // Clean up orphaned storage objects if RPC rejected (e.g. 48-hour cooldown active)
    if (uploadedKeys.length > 0) {
      await supabase.storage.from("support-attachments").remove(uploadedKeys);
    }
    const msg = rpcError?.message ?? "Unable to create support ticket.";
    const isCooldown = msg.includes("COOLDOWN_ACTIVE");
    return NextResponse.json(
      {
        ok: false,
        error: isCooldown
          ? "You can raise only one Help & Support ticket every rolling 48 hours. Please wait until your cooldown ends."
          : msg,
      },
      { status: isCooldown ? 429 : 400 },
    );
  }

  // Return signed URLs for the newly attached screenshots
  const hydratedAttachments: SupportTicketAttachment[] = await Promise.all(
    attachmentRpcPayload.map(async (att) => {
      const { data: signed } = await supabase.storage
        .from("support-attachments")
        .createSignedUrl(att.storage_key, 3600);
      return {
        id: crypto.randomUUID(),
        fileName: att.file_name,
        mimeType: att.mime_type as SupportTicketAttachment["mimeType"],
        sizeBytes: att.size_bytes,
        storageKey: att.storage_key,
        previewUrl: signed?.signedUrl ?? "",
        uploadedAt: ticketRow.created_at,
      };
    }),
  );

  // Notify admin & support staff accounts alongside the student notification
  const studentDisplayName = studentProfile?.full_name || user.email || "Student";
  const cleanSubject = sanitizePlainText(parsed.subject.trim());
  await notifyUserAndAdmins({
    supabase,
    userId: user.id,
    type: "support.ticket_created",
    userTitle: `Support ticket ${ticketRow.reference_number} submitted`,
    userBody: cleanSubject,
    adminTitle: `New support ticket ${ticketRow.reference_number} raised`,
    adminBody: `${studentDisplayName} (${parsed.departmentCode}): ${cleanSubject}`,
    href: "/help",
    skipUserInsert: true, // create_help_support_ticket RPC already inserts student notification
  });

  return NextResponse.json(
    {
      ok: true,
      ticketId: ticketRow.id,
      referenceNumber: ticketRow.reference_number,
      attachments: hydratedAttachments,
    },
    { status: 201 },
  );
}
