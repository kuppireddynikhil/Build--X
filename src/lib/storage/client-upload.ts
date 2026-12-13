"use client";

import { validateScreenshotFile } from "@/lib/support-validation";

export type ClientUploadScope = "avatar" | "project-cover" | "project-gallery";

export type UploadImageResult =
  | { ok: true; url: string; storage: "r2" | "local-fallback"; warning?: string }
  | { ok: false; error: string };

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
      } else {
        reject(new Error("Could not read file as data URL."));
      }
    };
    reader.onerror = () => reject(new Error("Failed to read selected image."));
    reader.readAsDataURL(file);
  });
}

/**
 * Validates PNG/JPEG/WebP image client-side and uploads it to Cloudflare R2
 * via `/api/storage/upload`. If R2 environment variables are not configured in local dev,
 * falls back cleanly to a browser data URL with a warning notice.
 */
export async function uploadImageFile(
  file: File,
  scope: ClientUploadScope,
): Promise<UploadImageResult> {
  const check = await validateScreenshotFile(file);
  if (!check.ok) {
    return { ok: false, error: check.error };
  }

  const formData = new FormData();
  formData.append("file", file);
  formData.append("scope", scope);

  try {
    const res = await fetch("/api/storage/upload", {
      method: "POST",
      body: formData,
    });
    const data = (await res.json().catch(() => null)) as
      | { ok?: boolean; configured?: boolean; url?: string; error?: string }
      | null;

    if (res.ok && data?.ok && data.url) {
      return { ok: true, url: data.url, storage: "r2" };
    }

    if (res.status === 503 && data?.configured === false) {
      const fallbackUrl = await readFileAsDataUrl(file);
      return {
        ok: true,
        url: fallbackUrl,
        storage: "local-fallback",
        warning:
          "Cloudflare R2 credentials are not set in .env.local yet; saved temporary local preview instead.",
      };
    }

    return {
      ok: false,
      error: data?.error || "Failed to upload image to Cloudflare R2.",
    };
  } catch {
    return {
      ok: false,
      error: "Network error while uploading image to storage.",
    };
  }
}
