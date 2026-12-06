import { describe, expect, it } from "vitest";
import { collegeEmail } from "./common";
import { PROJECT_TRANSITIONS } from "./enums";
import { DEFAULT_ROLE_PERMISSIONS } from "./permissions";
import {
  createGuidanceSchema,
  createProjectSchema,
  projectCommentSchema,
  reviewProjectSchema,
  updateProfileSchema,
} from "./index";

const id = "00000000-0000-4000-8000-000000000001";

describe("collegeEmail", () => {
  const schema = collegeEmail(["svce.ac.in"]);
  it("accepts and normalises college addresses", () => {
    expect(schema.parse("  Student@SVCE.ac.in ")).toBe("student@svce.ac.in");
  });
  it("rejects other domains, including look-alikes", () => {
    expect(schema.safeParse("someone@gmail.com").success).toBe(false);
    expect(schema.safeParse("x@svce.ac.in.evil.com").success).toBe(false);
  });
});

describe("project state machine", () => {
  it("only lets archived be terminal", () => {
    expect(PROJECT_TRANSITIONS.archived).toEqual([]);
    expect(PROJECT_TRANSITIONS.draft).toContain("submitted");
    expect(PROJECT_TRANSITIONS.draft).not.toContain("published");
  });
});

describe("permissions", () => {
  it("students can never review or publish", () => {
    expect(DEFAULT_ROLE_PERMISSIONS.student).not.toContain("projects:review");
    expect(DEFAULT_ROLE_PERMISSIONS.student).not.toContain("projects:publish");
  });
  it("partners cannot read unpublished projects", () => {
    expect(DEFAULT_ROLE_PERMISSIONS.partner).not.toContain("projects:read");
  });
});

describe("project schemas", () => {
  it("lower-cases and caps teammate invites", () => {
    const base = {
      title: "StudySync",
      tagline: "Plan study groups in seconds",
      departmentId: id,
      kind: "team" as const,
    };
    expect(
      createProjectSchema.parse({ ...base, inviteEmails: ["A@SVCE.AC.IN"] }).inviteEmails,
    ).toEqual(["a@svce.ac.in"]);
    expect(
      createProjectSchema.safeParse({ ...base, inviteEmails: Array(9).fill("a@svce.ac.in") })
        .success,
    ).toBe(false);
  });
  it("requires feedback or changes when requesting a revision", () => {
    const review = {
      projectId: id,
      decision: "request_revision" as const,
      scores: [{ criterionKey: "impact", score: 5 }],
    };
    expect(reviewProjectSchema.safeParse(review).success).toBe(false);
    expect(reviewProjectSchema.safeParse({ ...review, feedback: "Add a demo video" }).success).toBe(
      true,
    );
  });
});

describe("student portal validators", () => {
  it("validates guidance requests with required abstract and issue description", () => {
    expect(
      createGuidanceSchema.safeParse({
        departmentId: id,
        title: "Need help with MQTT broker",
        abstract: "IoT telemetry gateway for lab monitoring.",
        description: "Packets drop when more than 12 nodes connect simultaneously.",
        contactEmail: "student01@svce.ac.in",
      }).success,
    ).toBe(true);

    expect(
      createGuidanceSchema.safeParse({
        departmentId: id,
        title: "Help",
        abstract: "Short",
        description: "Too short",
        contactEmail: "not-an-email",
      }).success,
    ).toBe(false);
  });

  it("validates project comments and profile updates", () => {
    expect(
      projectCommentSchema.safeParse({
        projectId: id,
        body: "Great architecture and clean UI!",
      }).success,
    ).toBe(true);
    expect(projectCommentSchema.safeParse({ projectId: id, body: "   " }).success).toBe(false);

    expect(
      updateProfileSchema.safeParse({
        fullName: "Nikhil K",
        handle: "nikhil-k",
        skills: ["React", "TypeScript"],
        portfolioUrl: "https://nikhil.dev",
      }).success,
    ).toBe(true);
    expect(
      updateProfileSchema.safeParse({
        fullName: "Nikhil K",
        handle: "nikhil-k",
        portfolioUrl: "javascript:alert(1)",
      }).success,
    ).toBe(false);
  });
});
