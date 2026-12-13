import { getObjectFromR2, isR2Configured, isValidR2MediaKey } from "@/lib/storage/r2";
import { NextResponse } from "next/server";

export async function GET(
  _request: Request,
  context: { params: Promise<{ key: string[] }> },
) {
  if (!isR2Configured()) {
    return NextResponse.json(
      { error: "Cloudflare R2 storage is not configured." },
      { status: 503 },
    );
  }

  const { key: segments } = await context.params;
  const objectKey = Array.isArray(segments) ? segments.join("/") : "";

  if (!isValidR2MediaKey(objectKey)) {
    return NextResponse.json({ error: "Invalid media key." }, { status: 400 });
  }

  try {
    const obj = await getObjectFromR2(objectKey);
    if (!obj) {
      return NextResponse.json({ error: "Image not found." }, { status: 404 });
    }

    return new NextResponse(Buffer.from(obj.bytes), {
      status: 200,
      headers: {
        "Content-Type": obj.contentType,
        "Cache-Control": "public, max-age=31536000, immutable",
      },
    });
  } catch {
    return NextResponse.json({ error: "Unable to load image from R2." }, { status: 404 });
  }
}
