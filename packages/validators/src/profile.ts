import { z } from "zod";
import { handle, optionalUrl, uuid } from "./common";

export const onboardingSchema = z.object({
  fullName: z.string().trim().min(2, "Enter your full name").max(120),
  handle,
  departmentId: uuid,
  graduationYear: z.coerce.number().int().min(2000).max(2100),
  rollNumber: z.string().trim().min(3).max(32),
  skills: z.array(z.string().trim().min(1).max(40)).max(20).default([]),
  githubUrl: optionalUrl,
  linkedinUrl: optionalUrl,
  bio: z.string().trim().max(500).optional(),
  consent: z.literal(true, { error: "You must accept the privacy policy to continue" }),
});
export type OnboardingInput = z.input<typeof onboardingSchema>;

export const profileVisibilitySchema = z.enum(["public", "campus", "private"]);

export const updateProfileSchema = z.object({
  fullName: z.string().trim().min(2, "Enter your full name").max(120),
  handle,
  rollNumber: z.string().trim().min(3, "Enter a valid roll number").max(32).optional(),
  bio: z.string().trim().max(500).optional(),
  avatarUrl: optionalUrl,
  githubUrl: optionalUrl,
  linkedinUrl: optionalUrl,
  portfolioUrl: optionalUrl,
  visibility: profileVisibilitySchema.optional(),
  openToCollab: z.boolean().optional(),
  skills: z.array(z.string().trim().min(1).max(40)).max(20).default([]),
});
export type UpdateProfileInput = z.input<typeof updateProfileSchema>;

export const updatePasswordSchema = z
  .object({
    currentPassword: z.string().min(6, "Enter your current password"),
    newPassword: z.string().min(8, "New password must be at least 8 characters").max(128),
    confirmPassword: z.string().min(8, "Confirm your new password").max(128),
  })
  .refine((v) => v.newPassword === v.confirmPassword, {
    message: "New passwords do not match",
    path: ["confirmPassword"],
  });
export type UpdatePasswordInput = z.input<typeof updatePasswordSchema>;
