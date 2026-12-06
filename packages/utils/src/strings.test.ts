import { describe, expect, it } from "vitest";
import { formatStudentTag, isAllowedEmailDomain, normalizeRepoUrl, slugify } from "./strings";

describe("isAllowedEmailDomain", () => {
  const allowed = ["svce.ac.in"];
  it("accepts the college domain and its subdomains", () => {
    expect(isAllowedEmailDomain("a@svce.ac.in", allowed)).toBe(true);
    expect(isAllowedEmailDomain("A@Stu.SVCE.ac.in", allowed)).toBe(true);
  });
  it("rejects look-alike and external domains", () => {
    expect(isAllowedEmailDomain("a@gmail.com", allowed)).toBe(false);
    expect(isAllowedEmailDomain("a@evilsvce.ac.in", allowed)).toBe(false);
    expect(isAllowedEmailDomain("a@svce.ac.in.evil.com", allowed)).toBe(false);
  });
});

describe("slugify / normalizeRepoUrl / formatStudentTag", () => {
  it("slugifies titles", () => expect(slugify("  Smart Campus — IoT!  ")).toBe("smart-campus-iot"));
  it("normalizes repo URLs for duplicate checks", () =>
    expect(normalizeRepoUrl("https://GitHub.com/a/b.git/")).toBe("https://github.com/a/b"));
  it("formats student display tags as full_name_x_roll_number", () => {
    expect(formatStudentTag("nikhil", "24BFA33153")).toBe("nikhil_x_24BFA33153");
    expect(formatStudentTag("K. Nikhil", "22B81A6601")).toBe("K_Nikhil_x_22B81A6601");
    expect(formatStudentTag("Ananya Sharma", null)).toBe("Ananya Sharma");
  });
});
