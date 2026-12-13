import assert from "node:assert/strict";
import test from "node:test";
import { extractAiReplyText, resolveAiCandidateUrls } from "../ai-assistant";
import { MOCK_EVENTS, MOCK_ORGANIZATIONS } from "../organizations/organizationMockData";
import { INITIAL_PROJECTS, INITIAL_TEAMS, INITIAL_VIEWER } from "../seed-data";
import { extractR2KeyFromUrl, isValidR2MediaKey, verifyImageBuffer } from "../storage/r2";
import {
  getOrganizationGmailComposeUrl,
  getOrganizationSupportEmail,
  isInReviewProjectStatus,
  isProjectEditableStatus,
  isUnverifiedProjectStatus,
  isVerifiedProjectStatus,
  sortOrganizationEventsByPriority,
  toEmbedVideoUrl,
} from "../utils";

test("toEmbedVideoUrl extracts Google Drive, YouTube, and Loom embed URLs", () => {
  assert.equal(
    toEmbedVideoUrl("https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz123456/view?usp=sharing"),
    "https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz123456/preview",
  );
  assert.equal(
    toEmbedVideoUrl("https://drive.google.com/open?id=1AbCdEf_GhIj123"),
    "https://drive.google.com/file/d/1AbCdEf_GhIj123/preview",
  );
  assert.equal(
    toEmbedVideoUrl("https://drive.google.com/uc?export=download&id=1FileId999"),
    "https://drive.google.com/file/d/1FileId999/preview",
  );
  assert.equal(
    toEmbedVideoUrl("https://www.youtube.com/watch?v=dQw4w9WgXcQ"),
    "https://www.youtube.com/embed/dQw4w9WgXcQ",
  );
  assert.equal(
    toEmbedVideoUrl("https://youtu.be/dQw4w9WgXcQ"),
    "https://www.youtube.com/embed/dQw4w9WgXcQ",
  );
  assert.equal(
    toEmbedVideoUrl("https://www.loom.com/share/abc123def456"),
    "https://www.loom.com/embed/abc123def456",
  );
  assert.equal(toEmbedVideoUrl(""), null);
  assert.equal(toEmbedVideoUrl("https://example.com/demo"), null);
});

test("verifyImageBuffer accepts valid PNG/JPEG/WebP signatures and rejects spoofed executables", () => {
  const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
  const jpegBytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
  const webpBytes = new Uint8Array([
    0x52, 0x49, 0x46, 0x46, 0x12, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
  ]);
  const spoofedExe = new Uint8Array([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00, 0x00, 0x00]);

  assert.equal(verifyImageBuffer(pngBytes, "image/png", "cover.png").ok, true);
  assert.equal(verifyImageBuffer(jpegBytes, "image/jpeg", "photo.jpg").ok, true);
  assert.equal(verifyImageBuffer(webpBytes, "image/webp", "diagram.webp").ok, true);

  const rejected = verifyImageBuffer(spoofedExe, "image/png", "malware.png");
  assert.equal(rejected.ok, false);
});

test("isValidR2MediaKey permits scoped media prefixes and blocks traversal", () => {
  assert.equal(isValidR2MediaKey("avatar/user-1/170000-abcd.png"), true);
  assert.equal(isValidR2MediaKey("project-cover/user-1/170000-abcd.webp"), true);
  assert.equal(isValidR2MediaKey("project-gallery/user-1/170000-abcd.jpg"), true);

  assert.equal(isValidR2MediaKey("avatar/../etc/passwd"), false);
  assert.equal(isValidR2MediaKey("/avatar/user-1/photo.png"), false);
  assert.equal(isValidR2MediaKey("other-bucket/photo.png"), false);
});

test("extractR2KeyFromUrl parses proxy and R2_PUBLIC_URL paths and ignores static covers", () => {
  assert.equal(
    extractR2KeyFromUrl("/api/storage/r2/project-cover/user-1/cover.png"),
    "project-cover/user-1/cover.png",
  );
  assert.equal(
    extractR2KeyFromUrl(
      "https://cdn.buildx.svce.edu.in/project-gallery/user-1/shot%201.webp",
      "https://cdn.buildx.svce.edu.in",
    ),
    "project-gallery/user-1/shot 1.webp",
  );
  assert.equal(extractR2KeyFromUrl("/images/covers/ai.svg"), null);
  assert.equal(extractR2KeyFromUrl("/api/storage/r2/project-cover/../secret.png"), null);
});

test("isProjectEditableStatus allows editing only Drafts, Revision Required, and Unverified projects", () => {
  assert.equal(isProjectEditableStatus("draft"), true);
  assert.equal(isProjectEditableStatus("revision_required"), true);
  assert.equal(isProjectEditableStatus("unverified"), true);
  assert.equal(isProjectEditableStatus("rejected"), true);

  assert.equal(isProjectEditableStatus("submitted"), false);
  assert.equal(isProjectEditableStatus("under_review"), false);
  assert.equal(isProjectEditableStatus("approved"), false);
  assert.equal(isProjectEditableStatus("published"), false);
  assert.equal(isProjectEditableStatus("featured"), false);
});

test("extractAiReplyText and resolveAiCandidateUrls handle apiai.buildxsvce.me payloads", () => {
  assert.equal(extractAiReplyText({ reply: "Use Upload Project on the top right." }), "Use Upload Project on the top right.");
  assert.equal(extractAiReplyText({ data: { answer: "Open Teams to invite members." } }), "Open Teams to invite members.");
  assert.equal(
    extractAiReplyText({ choices: [{ message: { content: "Raise a ticket in Help & Support." } }] }),
    "Raise a ticket in Help & Support.",
  );
  assert.equal(extractAiReplyText("  Plain text guidance  "), "Plain text guidance");
  assert.equal(extractAiReplyText({ empty: "" }), null);

  assert.deepEqual(resolveAiCandidateUrls("https://apiai.buildxsvce.me"), [
    "https://apiai.buildxsvce.me",
    "https://apiai.buildxsvce.me/chat",
    "https://apiai.buildxsvce.me/api/chat",
    "https://apiai.buildxsvce.me/ask",
  ]);
  assert.deepEqual(resolveAiCandidateUrls("https://apiai.buildxsvce.me/v1/ask"), [
    "https://apiai.buildxsvce.me/v1/ask",
  ]);
});

test("sortOrganizationEventsByPriority orders Upcoming -> Ongoing -> Completed with date sorting", () => {
  const sorted = sortOrganizationEventsByPriority([
    { id: "c-old", status: "completed", date: "2026-11-10" },
    { id: "o-late", status: "ongoing", date: "2026-12-14" },
    { id: "u-late", status: "upcoming", date: "2026-12-25" },
    { id: "c-new", status: "completed", date: "2026-12-01" },
    { id: "u-soon", status: "upcoming", date: "2026-12-18" },
    { id: "o-soon", status: "ongoing", date: "2026-12-13" },
  ]);

  assert.deepEqual(
    sorted.map((e) => e.id),
    ["u-soon", "u-late", "o-soon", "o-late", "c-new", "c-old"],
  );
});

test("Demo seed data provides 20 viewer projects (4 per section), >=3 teams, and >=5 verified projects per org", () => {
  const mine = INITIAL_PROJECTS.filter(
    (p) => p.ownerId === INITIAL_VIEWER.id || p.members.some((m) => m.id === INITIAL_VIEWER.id),
  );
  assert.equal(mine.length, 20);
  assert.equal(mine.filter((p) => p.status === "draft").length, 4);
  assert.equal(mine.filter((p) => isInReviewProjectStatus(p.status)).length, 4);
  assert.equal(mine.filter((p) => p.status === "revision_required").length, 4);
  assert.equal(mine.filter((p) => isUnverifiedProjectStatus(p.status)).length, 4);
  assert.equal(mine.filter((p) => isVerifiedProjectStatus(p.status)).length, 4);

  for (const revProj of mine.filter((p) => p.status === "revision_required")) {
    assert.ok(revProj.latestReview?.feedback);
    assert.ok((revProj.latestReview?.requiredChanges.length ?? 0) > 0);
  }

  assert.ok(INITIAL_TEAMS.length >= 3);

  const exploreVerified = INITIAL_PROJECTS.filter((p) => isVerifiedProjectStatus(p.status));
  assert.ok(
    exploreVerified.length >= 15,
    `Expected >= 15 Explore verified projects, found ${exploreVerified.length}`,
  );

  for (const org of MOCK_ORGANIZATIONS) {
    const orgVerified = INITIAL_PROJECTS.filter(
      (p) => p.organizationId === org.id && isVerifiedProjectStatus(p.status),
    );
    assert.ok(orgVerified.length >= 5, `Expected >= 5 verified projects for ${org.id}, found ${orgVerified.length}`);
    const orgEvents = MOCK_EVENTS.filter((e) => e.organizationId === org.id);
    assert.ok(orgEvents.length >= 4, `Expected >= 4 events for ${org.id}, found ${orgEvents.length}`);
    assert.ok(orgEvents.filter((e) => e.status === "upcoming").length >= 2, `Expected >= 2 upcoming events for ${org.id}`);
    assert.ok(orgEvents.filter((e) => e.status === "ongoing").length >= 1, `Expected >= 1 ongoing event for ${org.id}`);
    assert.ok(orgEvents.filter((e) => e.status === "completed").length >= 1, `Expected >= 1 completed event for ${org.id}`);
  }
});

test("getOrganizationSupportEmail and getOrganizationGmailComposeUrl build Gmail compose URLs per organization", () => {
  assert.equal(
    getOrganizationSupportEmail({ id: "org-robotics", name: "SVCE Robotics Club" }),
    "robotics.support@buildx.com",
  );
  assert.equal(
    getOrganizationSupportEmail({ id: "org-enterprise", name: "Entrepreneurship Cell" }),
    "entrepreneur.support@buildx.com",
  );
  assert.equal(
    getOrganizationGmailComposeUrl({ id: "org-sports", name: "SVCE Sports Collective" }),
    "https://mail.google.com/mail/u/0/?fs=1&to=sports.support@buildx.com&tf=cm",
  );
  assert.equal(
    getOrganizationGmailComposeUrl({ name: "SVCE Coding Society" }),
    "https://mail.google.com/mail/u/0/?fs=1&to=coding.support@buildx.com&tf=cm",
  );
  assert.equal(
    getOrganizationGmailComposeUrl({ id: "org-gdg", name: "Google Developer Groups on Campus" }),
    "https://mail.google.com/mail/u/0/?fs=1&to=gdg.support@buildx.com&tf=cm",
  );
});

test("Google Developer Groups on Campus is first priority with Lead Sri Yamini, 19 executives, 6 projects, and 4 events", () => {
  const firstOrg = MOCK_ORGANIZATIONS[0];
  assert.equal(firstOrg?.id, "org-gdg");
  assert.equal(firstOrg?.name, "Google Developer Groups on Campus");

  const lead = firstOrg?.teamMembers?.find((m) => m.role === "lead");
  assert.equal(lead?.name, "Sri Yamini");
  assert.equal(lead?.studyYear, 4);

  const executives = firstOrg?.teamMembers?.filter((m) => m.role === "member") ?? [];
  assert.equal(executives.length, 19);

  const gdgProjects = INITIAL_PROJECTS.filter(
    (p) => p.organizationId === "org-gdg" && isVerifiedProjectStatus(p.status),
  );
  assert.equal(gdgProjects.length, 6);

  const gdgEvents = MOCK_EVENTS.filter((e) => e.organizationId === "org-gdg");
  assert.equal(gdgEvents.length, 4);
  assert.equal(gdgEvents.filter((e) => e.status === "upcoming").length, 2);
  assert.equal(gdgEvents.filter((e) => e.status === "ongoing").length, 1);
  assert.equal(gdgEvents.filter((e) => e.status === "completed").length, 1);
});
