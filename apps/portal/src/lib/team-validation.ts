import { isAllowedEmailDomain } from "@buildx/utils";
import type { TeamInviteMemberInput } from "@buildx/validators";

export type NormalizedTeamMember = {
  name: string;
  email: string;
  roleLabel: string;
  departmentId?: string;
};

export type TeamValidationResult =
  { ok: true; members: NormalizedTeamMember[] } | { ok: false; error: string };

/**
 * Normalizes and validates team member invites for a team project (2–5 members total including lead).
 * Enforces college email domain rules, rejects duplicate emails, and prevents self-invitations.
 */
export function validateTeamMembers(
  members: TeamInviteMemberInput[],
  leadEmail: string,
  allowedDomains: readonly string[],
): TeamValidationResult {
  if (members.length < 1 || members.length > 4) {
    return {
      ok: false,
      error: "Team projects require 2 to 5 members total (1 to 4 teammates plus the Team Lead).",
    };
  }

  const normalizedLead = leadEmail.trim().toLowerCase();
  const seen = new Set<string>([normalizedLead]);
  const out: NormalizedTeamMember[] = [];

  for (let i = 0; i < members.length; i += 1) {
    const m = members[i]!;
    const email = m.email.trim().toLowerCase();
    const name = m.name.trim();
    const roleLabel = m.roleLabel.trim();

    if (!name || name.length < 2) {
      return { ok: false, error: `Teammate ${i + 1}: enter a full name.` };
    }
    if (!roleLabel || roleLabel.length < 2) {
      return { ok: false, error: `Teammate ${i + 1}: enter a project role.` };
    }
    if (!isAllowedEmailDomain(email, allowedDomains)) {
      return {
        ok: false,
        error: `Teammate ${i + 1} (${email}): must use a registered college email (${allowedDomains.map((d) => `@${d}`).join(", ")}).`,
      };
    }
    if (email === normalizedLead) {
      return {
        ok: false,
        error: "You are already the Team Lead; do not list your own email as a teammate.",
      };
    }
    if (seen.has(email)) {
      return {
        ok: false,
        error: `Duplicate email address: ${email}. Each team member must be unique.`,
      };
    }
    seen.add(email);
    out.push({ name, email, roleLabel, departmentId: m.departmentId });
  }

  return { ok: true, members: out };
}
