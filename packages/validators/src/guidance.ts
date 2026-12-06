import { z } from "zod";
import { optionalUrl, uuid } from "./common";

export const createGuidanceSchema = z.object({
  departmentId: uuid,
  title: z.string().trim().min(4, "Enter a problem title").max(160),
  abstract: z.string().trim().min(10, "Add a brief abstract").max(1500),
  description: z.string().trim().min(15, "Describe the issue you need help with").max(4000),
  contactEmail: z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address")),
  contactPhone: z
    .string()
    .trim()
    .max(20)
    .regex(/^[+0-9\s()-]*$/, "Enter a valid phone number")
    .optional(),
  repoUrl: optionalUrl,
  projectId: uuid.optional(),
});
export type CreateGuidanceInput = z.input<typeof createGuidanceSchema>;

export const replyGuidanceSchema = z.object({
  ticketId: uuid,
  body: z.string().trim().min(2, "Enter a message").max(4000),
});

export const contactSupportSchema = z.object({
  name: z.string().trim().min(2, "Enter your name").max(120),
  email: z.string().trim().toLowerCase().pipe(z.email("Enter a valid campus email")),
  role: z.enum(["Student", "Team Lead", "Faculty Mentor", "Club Lead"]),
  message: z.string().trim().min(10, "Please share at least 10 characters").max(4000),
});
export type ContactSupportInput = z.input<typeof contactSupportSchema>;
