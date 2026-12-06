"use server";

import { authActionClient } from "@buildx/auth/actions";
import { requireAccess } from "@buildx/auth/server";
import { createClient } from "@buildx/db/server";
import { createSignedDownloadUrl } from "@buildx/storage";
import { AppError } from "@buildx/utils";
import { uuid } from "@buildx/validators";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";

/** Redirects to a 60-second signed URL for the caller's own certificate PDF (private R2 bucket). */
export async function downloadCertificateAction(certificateId: string) {
  const access = await requireAccess();
  const { data: cert } = await (
    await createClient()
  )
    .from("certificates")
    .select("code, pdf_key, status")
    .eq("id", certificateId)
    .eq("recipient_id", access.userId)
    .maybeSingle();
  if (!cert?.pdf_key || cert.status === "revoked") notFound();
  redirect(
    await createSignedDownloadUrl(cert.pdf_key, {
      expiresIn: 60,
      filename: `BuildX-${cert.code}.pdf`,
    }),
  );
}

/** Returns a short-lived signed download URL for interactive preview dialogs. */
export const getCertificateDownloadUrlAction = authActionClient
  .metadata({ actionName: "certificates.getDownloadUrl" })
  .inputSchema(z.object({ certificateId: uuid }))
  .action(async ({ parsedInput: { certificateId }, ctx: { access } }) => {
    const { data: cert } = await (
      await createClient()
    )
      .from("certificates")
      .select("code, pdf_key, status")
      .eq("id", certificateId)
      .eq("recipient_id", access.userId)
      .maybeSingle();

    if (!cert) throw new AppError("NOT_FOUND", "Certificate not found.");
    if (cert.status === "revoked") {
      throw new AppError(
        "FORBIDDEN",
        "This certificate has been revoked and cannot be downloaded.",
      );
    }
    if (!cert.pdf_key) {
      throw new AppError(
        "VALIDATION",
        "The PDF file for this certificate is still being generated. Try again shortly.",
      );
    }

    const url = await createSignedDownloadUrl(cert.pdf_key, {
      expiresIn: 60,
      filename: `BuildX-${cert.code}.pdf`,
    });
    return { url };
  });
