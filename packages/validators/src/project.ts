import { z } from "zod";
import { optionalUrl, url, uuid } from "./common";
import { PROJECT_KINDS, REVIEW_DECISIONS } from "./enums";

export const teamInviteMemberSchema = z.object({
  name: z.string().trim().min(2, "Enter teammate's full name").max(120),
  email: z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address")),
  roleLabel: z.string().trim().min(2, "Enter a project role").max(60),
  departmentId: uuid.optional(),
});
export type TeamInviteMemberInput = z.input<typeof teamInviteMemberSchema>;

export const projectMediaInputSchema = z.object({
  kind: z.enum(["image", "video"]),
  url,
  storageKey: z.string().trim().max(300).optional(),
  alt: z.string().trim().max(200).optional(),
});

export const projectBasicsSchema = z.object({
  title: z.string().trim().min(3, "Title is too short").max(100),
  tagline: z.string().trim().min(10, "Add a one-line pitch").max(160),
  problem: z.string().trim().max(4000).optional(),
  solution: z.string().trim().max(4000).optional(),
  impact: z.string().trim().max(4000).optional(),
  departmentId: uuid,
  kind: z.enum(PROJECT_KINDS),
  repoUrl: optionalUrl,
  demoUrl: optionalUrl,
  videoUrl: optionalUrl,
  coverUrl: optionalUrl,
  techStack: z.array(z.string().trim().min(1).max(40)).max(20).default([]),
  categories: z.array(z.string().trim().min(1).max(60)).max(5).default([]),
  tags: z.array(z.string().trim().min(1).max(40)).max(10).default([]),
  media: z.array(projectMediaInputSchema).max(12).default([]),
});

export const createProjectSchema = projectBasicsSchema.extend({
  inviteEmails: z
    .array(z.email().transform((v) => v.toLowerCase()))
    .max(8)
    .default([]),
  teamMembers: z.array(teamInviteMemberSchema).max(4).default([]),
});
export type CreateProjectInput = z.input<typeof createProjectSchema>;

export const updateProjectSchema = projectBasicsSchema.partial().extend({
  id: uuid,
  teamMembers: z.array(teamInviteMemberSchema).max(4).optional(),
});

export const submitProjectSchema = z.object({ projectId: uuid });

export const projectCommentSchema = z.object({
  projectId: uuid,
  parentId: uuid.optional(),
  body: z
    .string()
    .trim()
    .min(1, "Enter a comment")
    .max(2000, "Comment must be 2000 characters or fewer"),
});

export const deleteCommentSchema = z.object({
  commentId: uuid,
  projectId: uuid,
});

export const toggleCommentLikeSchema = z.object({
  commentId: uuid,
  projectId: uuid,
});

export const rubricScoreSchema = z.object({
  criterionKey: z.string().min(1),
  score: z.number().int().min(0).max(10),
});

export const reviewProjectSchema = z
  .object({
    projectId: uuid,
    decision: z.enum(REVIEW_DECISIONS),
    scores: z.array(rubricScoreSchema).min(1, "Score every rubric criterion"),
    feedback: z.string().trim().max(4000).optional(),
    requiredChanges: z.array(z.string().trim().min(1).max(300)).max(20).default([]),
  })
  .refine(
    (v) => v.decision !== "request_revision" || v.requiredChanges.length > 0 || !!v.feedback,
    {
      message: "Tell the team what to change",
      path: ["feedback"],
    },
  );
export type ReviewProjectInput = z.input<typeof reviewProjectSchema>;

export const publishProjectSchema = z.object({
  projectId: uuid,
  featured: z.boolean().default(false),
});
