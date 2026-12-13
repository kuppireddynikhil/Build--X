import {
  isR2Configured,
  uploadImageBufferToR2,
  verifyImageBuffer,
  type UploadImageScope,
} from "@/lib/storage/r2";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";

const ALLOWED_SCOPES = new Set<UploadImageScope>([
  "avatar",
  "project-cover",
  "project-gallery",
]);

export async function POST(request: Request) {
  let ownerSegment = "local-student";

  if (isSupabaseConfigured()) {
    const supabase = await createServerSupabaseClient();
    if (!supabase) {
      return NextResponse.json(
        { ok: false, error: "Supabase client could not be initialized." },
        { status: 500 },
      );
    }
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser();
    if (error || !user) {
      return NextResponse.json(
        { ok: false, error: "Authentication required to upload images." },
        { status: 401 },
      );
    }
    ownerSegment = user.id;
  }

  if (!isR2Configured()) {
    return NextResponse.json(
      {
        ok: false,
        configured: false,
        error:
          "Cloudflare R2 storage is not configured (R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET_NAME).",
      },
      { status: 503 },
    );
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid multipart form request." }, { status: 400 });
  }

  const rawScope = String(formData.get("scope") || "").trim() as UploadImageScope;
  if (!ALLOWED_SCOPES.has(rawScope)) {
    return NextResponse.json({ ok: false, error: "Invalid upload scope." }, { status: 400 });
  }

  const entry = formData.get("file");
  if (!(entry instanceof File)) {
    return NextResponse.json({ ok: false, error: "No image file provided." }, { status: 400 });
  }

  const arrayBuffer = await entry.arrayBuffer();
  const bytes = new Uint8Array(arrayBuffer);
  const check = verifyImageBuffer(bytes, entry.type, entry.name);
  if (!check.ok) {
    return NextResponse.json({ ok: false, error: check.error }, { status: 400 });
  }

  try {
    const uploaded = await uploadImageBufferToR2({
      scope: rawScope,
      ownerSegment,
      ext: check.ext,
      contentType: check.mimeType,
      body: bytes,
    });
    return NextResponse.json({
      ok: true,
      storage: "r2",
      key: uploaded.key,
      url: uploaded.url,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "R2 upload failed.";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
