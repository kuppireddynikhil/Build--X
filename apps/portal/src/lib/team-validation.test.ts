import { describe, expect, it } from "vitest";
import { validateTeamMembers } from "./team-validation";

const domains = ["svce.ac.in"];
const leadEmail = "nikhil@svce.ac.in";

describe("validateTeamMembers", () => {
  it("accepts a 2-member team (1 teammate + lead) and normalizes email/name", () => {
    const res = validateTeamMembers(
      [{ name: "  Hema Sri  ", roleLabel: "  Developer ", email: "  HEMA@SVCE.AC.IN " }],
      leadEmail,
      domains,
    );
    expect(res).toEqual({
      ok: true,
      members: [{ name: "Hema Sri", roleLabel: "Developer", email: "hema@svce.ac.in" }],
    });
  });

  it("accepts a 5-member team (4 teammates + lead)", () => {
    const res = validateTeamMembers(
      [
        { name: "Member Two", roleLabel: "Frontend", email: "m2@svce.ac.in" },
        { name: "Member Three", roleLabel: "Backend", email: "m3@svce.ac.in" },
        { name: "Member Four", roleLabel: "Designer", email: "m4@svce.ac.in" },
        { name: "Member Five", roleLabel: "ML Engineer", email: "m5@svce.ac.in" },
      ],
      leadEmail,
      domains,
    );
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.members).toHaveLength(4);
  });

  it("rejects fewer than 1 or more than 4 teammates", () => {
    expect(validateTeamMembers([], leadEmail, domains).ok).toBe(false);
    expect(
      validateTeamMembers(
        [
          { name: "A", roleLabel: "Dev", email: "a@svce.ac.in" },
          { name: "B", roleLabel: "Dev", email: "b@svce.ac.in" },
          { name: "C", roleLabel: "Dev", email: "c@svce.ac.in" },
          { name: "D", roleLabel: "Dev", email: "d@svce.ac.in" },
          { name: "E", roleLabel: "Dev", email: "e@svce.ac.in" },
        ],
        leadEmail,
        domains,
      ).ok,
    ).toBe(false);
  });

  it("rejects non-college email addresses and look-alike domains", () => {
    expect(
      validateTeamMembers(
        [{ name: "Hema", roleLabel: "Dev", email: "hema@gmail.com" }],
        leadEmail,
        domains,
      ).ok,
    ).toBe(false);
    expect(
      validateTeamMembers(
        [{ name: "Hema", roleLabel: "Dev", email: "hema@svce.ac.in.evil.com" }],
        leadEmail,
        domains,
      ).ok,
    ).toBe(false);
  });

  it("rejects duplicate teammate emails (case-insensitive)", () => {
    const res = validateTeamMembers(
      [
        { name: "Hema", roleLabel: "Dev", email: "hema@svce.ac.in" },
        { name: "Hema Clone", roleLabel: "Designer", email: "HEMA@svce.ac.in" },
      ],
      leadEmail,
      domains,
    );
    expect(res.ok).toBe(false);
  });

  it("rejects listing the team lead's own email as a teammate", () => {
    const res = validateTeamMembers(
      [{ name: "Nikhil", roleLabel: "Lead", email: "NIKHIL@svce.ac.in" }],
      leadEmail,
      domains,
    );
    expect(res.ok).toBe(false);
  });
});
