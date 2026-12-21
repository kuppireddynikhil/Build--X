import assert from "node:assert/strict";
import test from "node:test";
import {
  DOMAIN_ERROR_MESSAGE,
  isAllowedCollegeEmail,
  joinNameParts,
  splitFullName,
  validateLoginInput,
  validateSignUpInput,
} from "../auth-config";
import {
  computeTicketCooldown,
  deriveSupportTicketStatus,
  validateContactNumber,
  validateScreenshotFile,
  validateTicketSubmissionInput,
} from "../support-validation";

test("College email validation strictly enforces exact svce.edu.in domain", () => {
  assert.equal(isAllowedCollegeEmail("student.name@svce.edu.in"), true);
  assert.equal(isAllowedCollegeEmail("  STUDENT.NAME@SVCE.EDU.IN  "), true);

  assert.equal(isAllowedCollegeEmail("student@gmail.com"), false);
  assert.equal(isAllowedCollegeEmail("student@yahoo.com"), false);
  assert.equal(isAllowedCollegeEmail("student@outlook.com"), false);
  assert.equal(isAllowedCollegeEmail("student@svce.edu.in.example.com"), false);
  assert.equal(isAllowedCollegeEmail("student@othersvce.edu.in"), false);
  assert.equal(isAllowedCollegeEmail("student@sub.svce.edu.in"), false);
  assert.equal(isAllowedCollegeEmail("nikhil@svce.ac.in"), false);
});

test("Sign up validation rejects personal email, mismatched passwords, and missing fields", () => {
  const errors = validateSignUpInput({
    fullName: "Demo Student",
    username: "demo_student",
    rollNumber: "DEMO001",
    email: "student@gmail.com",
    departmentCode: "CSE",
    studyYear: "3",
    password: "Password1",
    confirmPassword: "Password2",
  });

  assert.equal(errors.email, DOMAIN_ERROR_MESSAGE);
  assert.equal(errors.confirmPassword, "Passwords do not match.");
  assert.equal(errors.fullName, undefined);
  assert.equal(errors.departmentCode, undefined);

  const validErrors = validateSignUpInput({
    fullName: "Demo Student",
    username: "demo_student",
    rollNumber: "DEMO001",
    email: "demo.student@svce.edu.in",
    departmentCode: "CSE",
    studyYear: "3",
    password: "Password1",
    confirmPassword: "Password1",
  });
  assert.deepEqual(validErrors, {});

  const splitErrors = validateSignUpInput({
    firstName: "",
    lastName: "Student",
    username: "demo_student",
    rollNumber: "DEMO001",
    email: "demo.student@svce.edu.in",
    phone: "1234",
    departmentCode: "CSE",
    studyYear: "3",
    password: "Password1",
    confirmPassword: "Password1",
  });
  assert.ok(splitErrors.firstName);
  assert.ok(splitErrors.phone);
  assert.equal(splitErrors.lastName, undefined);

  assert.deepEqual(splitFullName("  K. Nikhil Kumar  "), {
    firstName: "K.",
    lastName: "Nikhil Kumar",
  });
  assert.equal(joinNameParts("  Nikhil ", " Kuppireddy "), "Nikhil Kuppireddy");
});

test("Login validation accepts username or @svce.edu.in email and requires password", () => {
  const errs = validateLoginInput({ username: "  ab ", password: "" });
  assert.ok(errs.username);
  assert.ok(errs.password);

  assert.deepEqual(
    validateLoginInput({ username: "  demo_student_one  ", password: "BuildX2026" }),
    {},
  );
  assert.deepEqual(
    validateLoginInput({ username: "  demo.student.one@svce.edu.in  ", password: "BuildX2026" }),
    {},
  );
  assert.ok(
    validateLoginInput({ username: "student@gmail.com", password: "BuildX2026" }).username,
  );
});

test("48-hour rolling cooldown boundary behavior", () => {
  const studentId = "student-test-cooldown";
  const t0 = new Date("2026-12-11T10:00:00.000Z");

  // 1. No previous ticket -> eligible
  assert.equal(computeTicketCooldown([], studentId, t0).isEligible, true);

  const tickets = [{ studentId, createdAt: t0.toISOString() }];

  // 2. 47 hours 59 minutes later -> blocked
  const at47h59m = new Date(t0.getTime() + (47 * 60 + 59) * 60_000);
  const blocked = computeTicketCooldown(tickets, studentId, at47h59m);
  assert.equal(blocked.isEligible, false);
  assert.equal(blocked.remainingHours, 0);
  assert.equal(blocked.remainingMinutes, 1);

  // 3. Exact 48 hours later -> eligible
  const at48h00m = new Date(t0.getTime() + 48 * 3_600_000);
  const exact = computeTicketCooldown(tickets, studentId, at48h00m);
  assert.equal(exact.isEligible, true);
  assert.equal(exact.remainingMs, 0);

  // 4. More than 48 hours later -> eligible
  const at49h = new Date(t0.getTime() + 49 * 3_600_000);
  assert.equal(computeTicketCooldown(tickets, studentId, at49h).isEligible, true);
});

test("Cooldown handles active vs expired windows, resolved tickets, and multi-student isolation", () => {
  const refNow = new Date("2026-12-13T10:00:00.000Z");
  const tickets = [
    {
      studentId: "student-a",
      status: "in_progress",
      createdAt: new Date(refNow.getTime() - 12 * 3_600_000).toISOString(),
    },
    {
      studentId: "student-b",
      status: "resolved",
      createdAt: new Date(refNow.getTime() - 72 * 3_600_000).toISOString(),
    },
    {
      studentId: "student-c",
      status: "resolved",
      createdAt: new Date(refNow.getTime() - 6 * 3_600_000).toISOString(),
    },
  ];

  const cooldownA = computeTicketCooldown(tickets, "student-a", refNow);
  assert.equal(cooldownA.isEligible, false);
  assert.equal(cooldownA.remainingHours, 36);

  const cooldownB = computeTicketCooldown(tickets, "student-b", refNow);
  assert.equal(cooldownB.isEligible, true);

  // Resolving a ticket within 48h must not reset the rolling 48-hour cooldown
  const cooldownC = computeTicketCooldown(tickets, "student-c", refNow);
  assert.equal(cooldownC.isEligible, false);
  assert.equal(cooldownC.remainingHours, 42);
});

test("Support ticket validation enforces phone, subject, description, project toggle, and max 2 attachments", () => {
  assert.equal(validateContactNumber("+91 9876543210"), null);
  assert.equal(validateContactNumber("9876543210"), null);
  assert.ok(validateContactNumber("12345"));

  const errors = validateTicketSubmissionInput(
    {
      type: "student_support",
      category: "technical_problem",
      priority: "normal",
      departmentCode: "CSE",
      contactNumber: "123",
      isProjectRelated: true,
      projectId: null,
      subject: "Hi",
      description: "Too short",
      attachments: [
        {
          id: "1",
          fileName: "1.png",
          mimeType: "image/png",
          sizeBytes: 100,
          previewUrl: "data:image/png;base64,AA==",
          uploadedAt: new Date().toISOString(),
        },
        {
          id: "2",
          fileName: "2.png",
          mimeType: "image/png",
          sizeBytes: 100,
          previewUrl: "data:image/png;base64,AA==",
          uploadedAt: new Date().toISOString(),
        },
        {
          id: "3",
          fileName: "3.png",
          mimeType: "image/png",
          sizeBytes: 100,
          previewUrl: "data:image/png;base64,AA==",
          uploadedAt: new Date().toISOString(),
        },
      ],
    },
    ["CSE", "CSM", "ECE"],
  );

  assert.ok(errors.contactNumber);
  assert.ok(errors.projectId);
  assert.ok(errors.subject);
  assert.ok(errors.description);
  assert.ok(errors.attachments);
});

test("Derived status maps unassigned vs verified vs resolved states cleanly", () => {
  assert.equal(
    deriveSupportTicketStatus({ status: "unassigned", assignedTo: null, isVerified: false }),
    "unassigned",
  );
  assert.equal(
    deriveSupportTicketStatus({ status: "in_progress", assignedTo: "staff-1", isVerified: true }),
    "in_progress",
  );
  assert.equal(
    deriveSupportTicketStatus({ status: "resolved", assignedTo: "staff-1", isVerified: true }),
    "resolved",
  );
});

test("Screenshot validation enforces PNG/JPEG/WebP magic bytes and 5MB limit", async () => {
  const validPngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const validFile = new File([validPngBytes], "error.png", { type: "image/png" });
  const okResult = await validateScreenshotFile(validFile);
  assert.equal(okResult.ok, true);

  const disguisedExe = new File([new Uint8Array([0x4d, 0x5a, 0x90, 0x00])], "malware.png", {
    type: "image/png",
  });
  const badSig = await validateScreenshotFile(disguisedExe);
  assert.equal(badSig.ok, false);

  const exeFile = new File([new Uint8Array([0x4d, 0x5a])], "script.exe", {
    type: "application/octet-stream",
  });
  const badExt = await validateScreenshotFile(exeFile);
  assert.equal(badExt.ok, false);
});
