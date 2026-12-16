import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import type { Readable } from "node:stream";

export type UploadImageScope = "avatar" | "project-cover" | "project-gallery";

export const MAX_IMAGE_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB

const ALLOWED_IMAGE_MIMES = new Set(["image/png", "image/jpeg", "image/webp"]);
const ALLOWED_IMAGE_EXTS = new Set(["png", "jpg", "jpeg", "webp"]);
const ALLOWED_KEY_PREFIXES: readonly string[] = [
  "avatar/",
  "project-cover/",
  "project-gallery/",
];

type R2Config = {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucketName: string;
  publicUrl: string | null;
};

const PLACEHOLDER_RE = /^(your[-_]|placeholder|example|<)/i;

export function getR2ConfigError(): string | null {
  const accountId = process.env.R2_ACCOUNT_ID?.trim();
  const accessKeyId = process.env.R2_ACCESS_KEY_ID?.trim();
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY?.trim();
  const bucketName = process.env.R2_BUCKET_NAME?.trim();

  if (!accountId || !accessKeyId || !secretAccessKey || !bucketName) {
    return "Cloudflare R2 storage is not configured (R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET_NAME).";
  }

  if (
    PLACEHOLDER_RE.test(accountId) ||
    PLACEHOLDER_RE.test(accessKeyId) ||
    PLACEHOLDER_RE.test(secretAccessKey) ||
    !/^[a-f0-9]{32}$/i.test(accountId)
  ) {
    return "Cloudflare R2 credentials in .env.local are placeholders or invalid (R2_ACCOUNT_ID must be your 32-character Cloudflare Account ID). Replace them with real R2 keys and restart the server.";
  }

  return null;
}

export function getR2Config(): R2Config | null {
  if (getR2ConfigError()) {
    return null;
  }

  const accountId = process.env.R2_ACCOUNT_ID!.trim();
  const accessKeyId = process.env.R2_ACCESS_KEY_ID!.trim();
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY!.trim();
  const bucketName = process.env.R2_BUCKET_NAME!.trim();
  const publicUrl = process.env.R2_PUBLIC_URL?.trim().replace(/\/+$/, "") || null;
  return {
    accountId,
    accessKeyId,
    secretAccessKey,
    bucketName,
    publicUrl,
  };
}

export function isR2Configured(): boolean {
  return getR2Config() !== null;
}

function createR2Client(config: R2Config): S3Client {
  return new S3Client({
    region: "auto",
    endpoint: `https://${config.accountId}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
    },
  });
}

export function verifyImageBuffer(
  bytes: Uint8Array,
  mimeType: string,
  fileName: string,
): { ok: true; ext: string; mimeType: "image/png" | "image/jpeg" | "image/webp" } | { ok: false; error: string } {
  const ext = fileName.split(".").pop()?.toLowerCase() ?? "";
  if (!ALLOWED_IMAGE_EXTS.has(ext)) {
    return { ok: false, error: "Only PNG, JPG, JPEG, and WebP images are allowed." };
  }
  if (!ALLOWED_IMAGE_MIMES.has(mimeType)) {
    return { ok: false, error: `Unsupported image MIME type (${mimeType || "unknown"}).` };
  }
  if (bytes.byteLength === 0) {
    return { ok: false, error: "Uploaded image file is empty." };
  }
  if (bytes.byteLength > MAX_IMAGE_UPLOAD_BYTES) {
    return { ok: false, error: "Image must be 5 MB or smaller." };
  }

  const isPng =
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47;
  const isJpeg =
    bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  const isWebp =
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50;

  if (mimeType === "image/png" && isPng) {
    return { ok: true, ext: "png", mimeType: "image/png" };
  }
  if (mimeType === "image/jpeg" && isJpeg) {
    return { ok: true, ext: ext === "jpg" ? "jpg" : "jpeg", mimeType: "image/jpeg" };
  }
  if (mimeType === "image/webp" && isWebp) {
    return { ok: true, ext: "webp", mimeType: "image/webp" };
  }

  return { ok: false, error: "Image failed file signature verification." };
}

export async function uploadImageBufferToR2(params: {
  scope: UploadImageScope;
  ownerSegment: string;
  ext: string;
  contentType: string;
  body: Uint8Array;
}): Promise<{ key: string; url: string }> {
  const config = getR2Config();
  if (!config) {
    throw new Error("Cloudflare R2 is not configured.");
  }

  const safeOwner = params.ownerSegment.replace(/[^a-zA-Z0-9_-]/g, "") || "user";
  const key = `${params.scope}/${safeOwner}/${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${params.ext}`;

  const client = createR2Client(config);
  await client.send(
    new PutObjectCommand({
      Bucket: config.bucketName,
      Key: key,
      Body: params.body,
      ContentType: params.contentType,
      CacheControl: "public, max-age=31536000, immutable",
    }),
  );

  const url = config.publicUrl
    ? `${config.publicUrl}/${key}`
    : `/api/storage/r2/${key}`;

  return { key, url };
}

export function isValidR2MediaKey(key: string): boolean {
  if (!key || key.includes("..") || key.startsWith("/")) return false;
  return ALLOWED_KEY_PREFIXES.some((prefix) => key.startsWith(prefix));
}

async function bodyToBuffer(body: unknown): Promise<Uint8Array | null> {
  if (!body) return null;
  if (typeof (body as { transformToByteArray?: () => Promise<Uint8Array> }).transformToByteArray === "function") {
    return (body as { transformToByteArray: () => Promise<Uint8Array> }).transformToByteArray();
  }
  const chunks: Buffer[] = [];
  for await (const chunk of body as Readable) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}

export async function getObjectFromR2(key: string): Promise<{
  bytes: Uint8Array;
  contentType: string;
} | null> {
  if (!isValidR2MediaKey(key)) return null;
  const config = getR2Config();
  if (!config) return null;

  const client = createR2Client(config);
  const res = await client.send(
    new GetObjectCommand({
      Bucket: config.bucketName,
      Key: key,
    }),
  );

  const bytes = await bodyToBuffer(res.Body);
  if (!bytes) return null;
  return {
    bytes,
    contentType: res.ContentType || "application/octet-stream",
  };
}

/**
 * Extracts an internal R2 object key from `/api/storage/r2/...` or `R2_PUBLIC_URL/...`.
 * Ignores bundled static paths like `/images/covers/ai.svg`.
 */
export function extractR2KeyFromUrl(
  url: string | null | undefined,
  publicUrlBase?: string | null,
): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;

  let candidate: string | null = null;
  const proxyPrefix = "/api/storage/r2/";

  if (trimmed.startsWith(proxyPrefix)) {
    candidate = trimmed.slice(proxyPrefix.length);
  } else {
    const base = (publicUrlBase ?? process.env.R2_PUBLIC_URL ?? "").trim().replace(/\/+$/, "");
    if (base && trimmed.startsWith(`${base}/`)) {
      candidate = trimmed.slice(base.length + 1);
    } else if (trimmed.includes(proxyPrefix)) {
      const idx = trimmed.indexOf(proxyPrefix);
      candidate = trimmed.slice(idx + proxyPrefix.length);
    }
  }

  if (!candidate) return null;
  const withoutQuery = candidate.split("?")[0]?.split("#")[0] ?? "";
  let decoded = withoutQuery;
  try {
    decoded = decodeURIComponent(withoutQuery);
  } catch {
    decoded = withoutQuery;
  }

  return isValidR2MediaKey(decoded) ? decoded : null;
}

/**
 * Deletes project cover/gallery images owned by `ownerSegment` from Cloudflare R2.
 */
export async function deleteProjectMediaFromR2(
  urls: (string | null | undefined)[],
  ownerSegment?: string,
): Promise<{ deletedKeys: string[]; errors: string[] }> {
  const config = getR2Config();
  if (!config) {
    return { deletedKeys: [], errors: [] };
  }

  const safeOwner = ownerSegment ? ownerSegment.replace(/[^a-zA-Z0-9_-]/g, "") : null;
  const uniqueKeys = new Set<string>();

  for (const url of urls) {
    const key = extractR2KeyFromUrl(url, config.publicUrl);
    if (!key) continue;
    if (!key.startsWith("project-cover/") && !key.startsWith("project-gallery/")) continue;
    if (safeOwner && !key.startsWith(`project-cover/${safeOwner}/`) && !key.startsWith(`project-gallery/${safeOwner}/`)) {
      continue;
    }
    uniqueKeys.add(key);
  }

  if (uniqueKeys.size === 0) {
    return { deletedKeys: [], errors: [] };
  }

  const client = createR2Client(config);
  const deletedKeys: string[] = [];
  const errors: string[] = [];

  for (const key of uniqueKeys) {
    try {
      await client.send(
        new DeleteObjectCommand({
          Bucket: config.bucketName,
          Key: key,
        }),
      );
      deletedKeys.push(key);
    } catch (err) {
      errors.push(err instanceof Error ? err.message : `Failed to delete ${key}`);
    }
  }

  return { deletedKeys, errors };
}
